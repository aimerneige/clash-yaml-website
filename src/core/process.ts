import type { Proxy } from './types'
import { LEADING_FLAG_RE, detectRegion, flagOf, regionName } from './region'

export interface RenameRule {
  pattern: string
  replace: string
}

export interface ProcessOptions {
  include: string
  exclude: string
  types: string[] // 空数组表示不过滤
  renames: RenameRule[]
  emoji: 'keep' | 'add' | 'remove'
  dedupe: boolean
  sort: 'none' | 'name' | 'region' | 'type'
  udp: 'keep' | 'on' | 'off'
  /** 关闭了 TLS 证书验证的节点：保持 / 强制开启验证 / 直接移除 */
  insecure: InsecurePolicy
  tfo: boolean
  /** 排除倍率高于该值的节点，0 表示不限制 */
  maxRatio: number
  /** 排除端口异常（<=1）、回环地址或纯流量配额等无效占位节点 */
  dropPlaceholders?: boolean
  /** 将节点 server 中命中的 Clash hosts 别名替换为真实目标地址 */
  resolveHosts?: boolean
  /** 供 resolveHosts 使用的域名映射（小写域名 -> 目标地址） */
  hostsMap?: Map<string, string>
  /** 按地区排除的地区代码列表（在视图层二次过滤以保留地区统计标签） */
  excludedRegions?: string[]
}

const DUMMY_SERVER_RE = /^(0\.0\.0\.[01]|127\.\d+\.\d+\.\d+|::1?|localhost)$/i
// 如 “122.52 G | 500.00 G”、“📊 10.5 GB / 200 GB” 这类纯流量配额信息假节点
const QUOTA_BANNER_RE = /^\s*(?:[^\w\u4e00-\u9fa5]+\s*)?\d+(?:\.\d+)?\s*[KMGTPE]i?B?\s*[|/｜]\s*\d+(?:\.\d+)?\s*[KMGTPE]i?B?\s*$/i

/** 判断是否为机场下发的无效占坑/套餐信息假节点（如未解锁套餐的 port: 1 节点、纯配额行） */
export function isPlaceholderProxy(p: Proxy): boolean {
  const port = Number(p.port)
  if (!Number.isFinite(port) || port <= 1 || port > 65535) return true
  if (DUMMY_SERVER_RE.test(String(p.server ?? '').trim())) return true
  if (QUOTA_BANNER_RE.test(String(p.name ?? ''))) return true
  return false
}

export type InsecurePolicy = 'keep' | 'verify' | 'remove'

/** 节点是否关闭了 TLS 证书验证（包括插件里的 skip-cert-verify） */
export function isInsecure(p: Proxy): boolean {
  return p['skip-cert-verify'] === true || p['plugin-opts']?.['skip-cert-verify'] === true
}

/** 去掉 skip-cert-verify，恢复默认的证书验证 */
export function enforceCertVerify(p: Proxy) {
  delete p['skip-cert-verify']
  if (p['plugin-opts'] && typeof p['plugin-opts'] === 'object') delete p['plugin-opts']['skip-cert-verify']
}

export const DEFAULT_EXCLUDE = '剩余|到期|流量|官网|过期|重置|套餐|有效期|公告|返利|邀请|失联|更新订阅|Expire|Traffic|Remaining|Reset|Website|官方|网址|客服|群组|频道'

const NUM = String.raw`(\d+(?:\.\d+)?)`
const RATIO_RES = [
  // 倍率:1.5 / 倍率 2
  new RegExp(String.raw`倍率\s*[:：]?\s*${NUM}`),
  // 0.5x / 2X / 1.5× / 3倍
  new RegExp(String.raw`(?:^|[^A-Za-z0-9.])${NUM}\s*(?:[xX×]|倍)(?![A-Za-z0-9])`),
  // x2 / ×0.8
  new RegExp(String.raw`(?:^|[^A-Za-z0-9.])[xX×]\s*${NUM}(?![A-Za-z0-9.])`),
]

/** 从节点名识别流量倍率（如 “香港 01 | 0.5x”、“x2”、“3倍”、“倍率:1.5”），识别不到返回 1 */
export function parseRatio(name: string): number {
  for (const re of RATIO_RES) {
    const m = re.exec(name)
    if (m) {
      const n = Number(m[1])
      if (Number.isFinite(n) && n > 0 && n <= 100) return n
    }
  }
  return 1
}

export interface ProcessedProxy {
  proxy: Proxy
  originalName: string
  region: string | null
  source?: string
  /** 该节点所属订阅附带的 hosts 映射（多订阅合并时按各自来源展开） */
  hostsMap?: Map<string, string>
}

export function compileRegex(src: string): RegExp | null {
  if (!src.trim()) return null
  try {
    return new RegExp(src, 'i')
  } catch {
    return null
  }
}

export function isValidRegex(src: string): boolean {
  if (!src.trim()) return true
  try {
    new RegExp(src)
    return true
  } catch {
    return false
  }
}

/** 节点指纹：类型 + 地址 + 端口 + 主要凭证，用于去重 */
export function fingerprint(p: Proxy): string {
  const cred = p.uuid ?? p.password ?? p['auth-str'] ?? p['private-key'] ?? p.username ?? ''
  const extra = p.network ? `${p.network}:${p['ws-opts']?.path ?? p['grpc-opts']?.['grpc-service-name'] ?? ''}` : ''
  return [p.type, String(p.server).toLowerCase(), p.port, cred, extra].join('|')
}

export function stripFlag(name: string): string {
  return name.replace(LEADING_FLAG_RE, '').trim()
}

/** 保证名字唯一（Clash 要求节点名不重复） */
export function uniqueNames(list: ProcessedProxy[]) {
  const used = new Set<string>()
  for (const item of list) {
    const base = item.proxy.name.trim() || `${item.proxy.server}:${item.proxy.port}`
    let name = base
    for (let i = 2; used.has(name); i++) name = `${base} ${i}`
    used.add(name)
    item.proxy.name = name
  }
}

function tristate(p: Proxy, key: string, v: 'keep' | 'on' | 'off') {
  if (v === 'on') p[key] = true
  else if (v === 'off') delete p[key]
}

export function processProxies(input: ProcessedProxy[], opts: ProcessOptions): ProcessedProxy[] {
  const inc = compileRegex(opts.include)
  const exc = compileRegex(opts.exclude)
  const renames = opts.renames
    .filter((r) => r.pattern.trim())
    .map((r) => {
      try {
        return { re: new RegExp(r.pattern, 'g'), to: r.replace }
      } catch {
        return null
      }
    })
    .filter(Boolean) as { re: RegExp; to: string }[]

  const maxRatio = Number(opts.maxRatio) || 0
  let list = input.filter(({ proxy }) => {
    if (opts.dropPlaceholders && isPlaceholderProxy(proxy)) return false
    if (inc && !inc.test(proxy.name)) return false
    if (exc && exc.test(proxy.name)) return false
    if (opts.types.length && !opts.types.includes(proxy.type)) return false
    if (opts.insecure === 'remove' && isInsecure(proxy)) return false
    if (maxRatio > 0 && parseRatio(proxy.name) > maxRatio) return false
    return true
  })

  if (opts.resolveHosts) {
    list = list.map((item) => {
      const map = item.hostsMap ?? opts.hostsMap
      const mapped = map?.get(String(item.proxy.server).trim().toLowerCase())
      if (!mapped) return item
      return { ...item, proxy: { ...item.proxy, server: mapped } }
    })
  }

  if (opts.dedupe) {
    const seen = new Set<string>()
    list = list.filter(({ proxy }) => {
      const fp = fingerprint(proxy)
      if (seen.has(fp)) return false
      seen.add(fp)
      return true
    })
  }

  list = list.map((item) => {
    const p: Proxy = structuredClone(item.proxy)
    let name = p.name
    for (const r of renames) name = name.replace(r.re, r.to)
    const region = item.region ?? detectRegion(item.originalName) ?? detectRegion(name)
    if (opts.emoji === 'remove') name = stripFlag(name)
    else if (opts.emoji === 'add' && !LEADING_FLAG_RE.test(name) && region) name = `${flagOf(region)} ${name}`
    p.name = name.trim()
    tristate(p, 'udp', opts.udp)
    if (opts.insecure === 'verify') enforceCertVerify(p)
    if (opts.tfo) p.tfo = true
    return { ...item, proxy: p, region }
  })

  if (opts.sort === 'name') list.sort((a, b) => a.proxy.name.localeCompare(b.proxy.name, undefined, { numeric: true }))
  else if (opts.sort === 'type') list.sort((a, b) => a.proxy.type.localeCompare(b.proxy.type))
  else if (opts.sort === 'region') {
    const order = new Map<string, number>()
    list.forEach((x) => {
      const k = x.region ?? '~'
      if (!order.has(k)) order.set(k, order.size)
    })
    list.sort((a, b) => order.get(a.region ?? '~')! - order.get(b.region ?? '~')!)
  }

  uniqueNames(list)
  return list
}

/* ------------------------------------------------------------------ */
/* 标准化命名模板：{flag} {region} {index} 等                           */
/* ------------------------------------------------------------------ */

export interface TemplateContext {
  lang: string
}

export function applyNameTemplate(list: ProcessedProxy[], template: string, ctx: TemplateContext, pad = 2): ProcessedProxy[] {
  const counters = new Map<string, number>()
  let global = 0
  return list.map((item) => {
    const code = item.region ?? 'ZZ'
    const idx = (counters.get(code) ?? 0) + 1
    counters.set(code, idx)
    global += 1
    const p = item.proxy
    const name = template
      .replace(/\{flag\}/g, item.region ? flagOf(item.region) : '🌐')
      .replace(/\{region\}/g, item.region ? regionName(item.region, ctx.lang) : ctx.lang.startsWith('zh') ? '其他' : ctx.lang.startsWith('ja') ? 'その他' : 'Other')
      .replace(/\{regionEn\}/g, item.region ? regionName(item.region, 'en') : 'Other')
      .replace(/\{code\}/g, item.region ?? 'ZZ')
      .replace(/\{index\}/g, String(idx).padStart(pad, '0'))
      .replace(/\{n\}/g, String(global).padStart(pad, '0'))
      .replace(/\{source\}/g, item.source ?? '')
      .replace(/\{type\}/g, p.type.toUpperCase())
      .replace(/\{name\}/g, stripFlag(item.originalName))
      .replace(/\s{2,}/g, ' ')
      .trim()
    return { ...item, proxy: { ...p, name } }
  })
}

export function groupByRegion(list: ProcessedProxy[]) {
  const map = new Map<string, string[]>()
  for (const x of list) {
    const k = x.region ?? 'ZZ'
    if (!map.has(k)) map.set(k, [])
    map.get(k)!.push(x.proxy.name)
  }
  return map
}
