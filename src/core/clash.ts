import { dump } from 'js-yaml'
import type { Proxy } from './types'

export type ClashTemplate = 'proxies' | 'basic' | 'full' | 'original'

export interface GroupLabels {
  proxy: string
  auto: string
  fallback: string
  final: string
  ai: string
  streaming: string
  telegram: string
  google: string
  microsoft: string
  apple: string
  games: string
  ads: string
  direct: string
  others: string
}

/** 地区分组的策略：自动测速 / 负载均衡（一致性哈希）/ 故障转移 / 手动选择 */
export type RegionGroupType = 'url-test' | 'load-balance' | 'fallback' | 'select'

export interface ClashOptions {
  template: ClashTemplate
  labels: GroupLabels
  /** 地区分组（name 为显示名） */
  regionGroups: { name: string; proxies: string[] }[]
  /** 来源分组（标准化页面按订阅来源分组） */
  extraGroups?: { name: string; proxies: string[] }[]
  mixedPort: number
  allowLan: boolean
  ipv6: boolean
  dns: boolean
  testUrl: string
  interval: number
  original?: Record<string, any>
  /** 原名 -> 新名，用于在保留原配置时修正策略组引用 */
  renameMap?: Map<string, string>
  /** 地区分组类型，默认 url-test */
  regionGroupType?: RegionGroupType
  /** 流量嗅探（sniffer），默认开启 */
  sniffer?: boolean
  /** 自定义规则，插在内置规则之前（保留原配置时插在原规则之前） */
  customRules?: string[]
}

const RULE_RE = /^[A-Z][A-Z0-9-]*(?:,|$)/

/** 解析自定义规则文本：一行一条，忽略空行和 # 注释，兼容 YAML 列表写法 `- RULE` */
export function parseCustomRules(text: string): { rules: string[]; invalid: string[] } {
  const rules: string[] = []
  const invalid: string[] = []
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.trim()
    if (!line || line.startsWith('#') || line.startsWith('//')) continue
    line = line.replace(/^-\s*/, '').replace(/^(['"])(.*)\1$/, '$2').trim()
    if (!line) continue
    const parts = line.split(',').map((x) => x.trim())
    const ok = RULE_RE.test(line) && (parts[0] === 'MATCH' ? parts.length >= 2 : parts.length >= 3)
    if (ok) rules.push(parts.join(','))
    else invalid.push(raw.trim())
  }
  return { rules, invalid }
}

/** 规则里引用的策略（MATCH 在第 2 段，其余在第 3 段；逻辑规则 AND/OR/NOT 取最后一段） */
export function ruleTarget(rule: string): string | undefined {
  const parts = rule.split(',')
  if (parts[0] === 'MATCH') return parts[1]
  if (parts[0] === 'SUB-RULE') return undefined
  if (/^(AND|OR|NOT)$/.test(parts[0])) {
    const m = /\)\s*,\s*([^,()]+)(?:,[^()]*)?$/.exec(rule)
    return m?.[1].trim()
  }
  return parts[2]
}

export function dumpYaml(obj: unknown): string {
  return dump(obj, { lineWidth: -1, noRefs: true, flowLevel: -1 })
}

/** 节点列表使用单行 flow 风格，更紧凑，也更接近大多数订阅的写法 */
export function dumpClashConfig(config: Record<string, any>): string {
  const { proxies, ...rest } = config
  const keys = Object.keys(config)
  const parts: string[] = []
  for (const k of keys) {
    if (k === 'proxies') {
      if (!proxies?.length) parts.push('proxies: []')
      else parts.push('proxies:\n' + proxies.map((p: Proxy) => '  - ' + dump(p, { flowLevel: 0, lineWidth: -1 }).trim()).join('\n'))
    } else {
      parts.push(dumpYaml({ [k]: rest[k] }).trimEnd())
    }
  }
  return parts.join('\n') + '\n'
}

const BUILTIN = new Set(['DIRECT', 'REJECT', 'REJECT-DROP', 'PASS', 'COMPATIBLE', 'GLOBAL'])

function patchOriginal(proxies: Proxy[], opts: ClashOptions): Record<string, any> {
  const orig = structuredClone(opts.original ?? {})
  const names = new Set(proxies.map((p) => p.name))
  const groups: any[] = Array.isArray(orig['proxy-groups']) ? orig['proxy-groups'] : []
  const groupNames = new Set(groups.map((g) => g.name))
  const map = opts.renameMap ?? new Map()
  for (const g of groups) {
    if (!Array.isArray(g.proxies)) continue
    const next: string[] = []
    for (const n of g.proxies) {
      const m = map.get(n) ?? n
      if (names.has(m) || groupNames.has(m) || BUILTIN.has(m)) {
        if (!next.includes(m)) next.push(m)
      }
    }
    g.proxies = next
    if (!next.length && !g.use && !g['include-all'] && !g['include-all-proxies'] && !g.filter) g.proxies = ['DIRECT']
  }
  if (Array.isArray(orig.rules)) {
    orig.rules = orig.rules.map((r: string) => {
      if (typeof r !== 'string') return r
      const parts = r.split(',')
      const isMatch = parts[0] === 'MATCH'
      const idx = isMatch ? 1 : 2
      if (parts[idx] && map.has(parts[idx])) parts[idx] = map.get(parts[idx])!
      return parts.join(',')
    })
  }
  if (opts.customRules?.length) orig.rules = [...opts.customRules, ...(Array.isArray(orig.rules) ? orig.rules : [])]
  const out: Record<string, any> = {}
  let placed = false
  for (const [k, v] of Object.entries(orig)) {
    if (k === 'proxies') {
      out.proxies = proxies
      placed = true
    } else out[k] = v
  }
  if (!placed) {
    const { 'proxy-groups': pg, rules, ...head } = out
    return { ...head, proxies, ...(pg ? { 'proxy-groups': pg } : {}), ...(rules ? { rules } : {}) }
  }
  return out
}

const GEO_BASE = 'https://testingcf.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@release'

/** 国内 DNS（用于直连域名、解析代理服务器地址）与境外 DNS（其余域名，经由代理查询，防止 DNS 泄露） */
const CN_DNS = ['https://223.5.5.5/dns-query', 'https://doh.pub/dns-query']
const INTL_DNS = ['https://1.1.1.1/dns-query', 'https://8.8.8.8/dns-query']

const FAKE_IP_FILTER = [
  '*.lan', '*.local', '*.arpa', 'localhost.ptlogin2.qq.com', '+.msftconnecttest.com', '+.msftncsi.com',
  'time.*.com', 'time.*.gov', 'ntp.*.com', '+.pool.ntp.org', '+.market.xiaomi.com', 'Mijia Cloud',
  '+.srv.nintendo.net', '+.stun.playstation.net', '+.xboxlive.com', 'xbox.*.microsoft.com', 'stun.*.*', 'stun.*.*.*',
]

function generalSection(opts: ClashOptions) {
  const base: Record<string, any> = {
    'mixed-port': opts.mixedPort,
    'allow-lan': opts.allowLan,
    ...(opts.allowLan ? { 'bind-address': '*' } : {}),
    mode: 'rule',
    'log-level': 'info',
    ipv6: opts.ipv6,
    'unified-delay': true,
    'tcp-concurrent': true,
    'find-process-mode': 'strict',
    'external-controller': '127.0.0.1:9090',
    profile: { 'store-selected': true, 'store-fake-ip': true },
    'geodata-mode': true,
    'geo-auto-update': true,
    'geo-update-interval': 24,
    'geox-url': {
      geoip: `${GEO_BASE}/geoip.dat`,
      geosite: `${GEO_BASE}/geosite.dat`,
      mmdb: `${GEO_BASE}/country.mmdb`,
      asn: `${GEO_BASE}/GeoLite2-ASN.mmdb`,
    },
  }
  if (opts.sniffer !== false) {
    base.sniffer = {
      enable: true,
      'parse-pure-ip': true,
      sniff: {
        HTTP: { ports: [80, '8080-8880'], 'override-destination': true },
        TLS: { ports: [443, 8443] },
        QUIC: { ports: [443, 8443] },
      },
      'skip-domain': ['Mijia Cloud', '+.push.apple.com'],
    }
  }
  if (opts.dns) {
    base.dns = {
      enable: true,
      listen: opts.allowLan ? '0.0.0.0:1053' : '127.0.0.1:1053',
      ipv6: opts.ipv6,
      'respect-rules': true,
      'enhanced-mode': 'fake-ip',
      'fake-ip-range': '198.18.0.1/16',
      'fake-ip-filter': FAKE_IP_FILTER,
      'default-nameserver': ['223.5.5.5', '119.29.29.29'],
      nameserver: INTL_DNS,
      'proxy-server-nameserver': CN_DNS,
      'nameserver-policy': { 'geosite:cn,private': CN_DNS },
    }
  }
  return base
}

function regionGroup(g: { name: string; proxies: string[] }, opts: ClashOptions) {
  const type = opts.regionGroupType ?? 'url-test'
  if (type === 'select') return { name: g.name, type, proxies: g.proxies }
  const health = { url: opts.testUrl, interval: opts.interval, lazy: true }
  if (type === 'load-balance') return { name: g.name, type, proxies: g.proxies, strategy: 'consistent-hashing', ...health }
  if (type === 'fallback') return { name: g.name, type, proxies: g.proxies, ...health }
  return { name: g.name, type, proxies: g.proxies, ...health, tolerance: 50 }
}

export function buildClashConfig(proxies: Proxy[], opts: ClashOptions): Record<string, any> {
  if (opts.template === 'proxies') return { proxies }
  if (opts.template === 'original' && opts.original) return patchOriginal(proxies, opts)

  const L = opts.labels
  const names = proxies.map((p) => p.name)
  const all = names.length ? names : ['DIRECT']
  const test = { url: opts.testUrl, interval: opts.interval, tolerance: 50, lazy: true }
  const regions = opts.regionGroups.filter((g) => g.proxies.length)
  const extra = (opts.extraGroups ?? []).filter((g) => g.proxies.length)

  const groups: any[] = [
    { name: L.proxy, type: 'select', proxies: [L.auto, L.fallback, ...extra.map((g) => g.name), ...regions.map((g) => g.name), ...names, 'DIRECT'] },
    { name: L.auto, type: 'url-test', proxies: all, ...test },
    { name: L.fallback, type: 'fallback', proxies: all, url: opts.testUrl, interval: opts.interval, lazy: true },
  ]

  const head = ['GEOSITE,private,DIRECT', 'GEOIP,private,DIRECT,no-resolve', ...(opts.customRules ?? [])]
  let rules: string[]
  if (opts.template === 'basic') {
    rules = [...head, 'GEOSITE,cn,DIRECT', 'GEOIP,CN,DIRECT,no-resolve', `MATCH,${L.proxy}`]
  } else {
    const R = regions.map((g) => g.name)
    const pick = [L.proxy, L.auto, ...R, 'DIRECT']
    groups.push(
      { name: L.ai, type: 'select', proxies: [L.proxy, ...R, L.auto] },
      { name: L.streaming, type: 'select', proxies: pick },
      { name: L.telegram, type: 'select', proxies: pick },
      { name: L.google, type: 'select', proxies: pick },
      { name: L.microsoft, type: 'select', proxies: ['DIRECT', L.proxy, ...R] },
      { name: L.apple, type: 'select', proxies: ['DIRECT', L.proxy, ...R] },
      { name: L.games, type: 'select', proxies: ['DIRECT', L.proxy, ...R] },
      { name: L.ads, type: 'select', proxies: ['REJECT', 'REJECT-DROP', 'DIRECT'] },
      { name: L.final, type: 'select', proxies: [L.proxy, 'DIRECT', ...R] },
    )
    // 先匹配域名规则，再匹配 IP 规则，避免过早触发 DNS 解析
    rules = [
      ...head,
      `GEOSITE,category-ads-all,${L.ads}`,
      `GEOSITE,category-ai-!cn,${L.ai}`,
      ...['youtube', 'netflix', 'disney', 'hbo', 'primevideo', 'spotify', 'tiktok', 'bahamut'].map((x) => `GEOSITE,${x},${L.streaming}`),
      `GEOSITE,telegram,${L.telegram}`,
      `GEOSITE,google,${L.google}`,
      `GEOSITE,github,${L.proxy}`,
      'GEOSITE,microsoft@cn,DIRECT',
      `GEOSITE,microsoft,${L.microsoft}`,
      'GEOSITE,apple-cn,DIRECT',
      `GEOSITE,apple,${L.apple}`,
      'GEOSITE,steam@cn,DIRECT',
      'GEOSITE,category-games@cn,DIRECT',
      `GEOSITE,category-games,${L.games}`,
      `GEOSITE,geolocation-!cn,${L.proxy}`,
      'GEOSITE,cn,DIRECT',
      `GEOIP,telegram,${L.telegram},no-resolve`,
      `GEOIP,netflix,${L.streaming},no-resolve`,
      `GEOIP,google,${L.google},no-resolve`,
      'GEOIP,CN,DIRECT,no-resolve',
      `MATCH,${L.final}`,
    ]
  }
  for (const g of extra) groups.push({ name: g.name, type: 'select', proxies: g.proxies })
  for (const g of regions) groups.push(regionGroup(g, opts))

  return { ...generalSection(opts), proxies, 'proxy-groups': groups, rules }
}
