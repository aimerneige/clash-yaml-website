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
  ads: string
  direct: string
}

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

function generalSection(opts: ClashOptions) {
  const base: Record<string, any> = {
    'mixed-port': opts.mixedPort,
    'allow-lan': opts.allowLan,
    mode: 'rule',
    'log-level': 'info',
    ipv6: opts.ipv6,
    'unified-delay': true,
    'tcp-concurrent': true,
    'external-controller': '127.0.0.1:9090',
    profile: { 'store-selected': true, 'store-fake-ip': true },
  }
  if (opts.dns) {
    base.dns = {
      enable: true,
      ipv6: opts.ipv6,
      'enhanced-mode': 'fake-ip',
      'fake-ip-range': '198.18.0.1/16',
      'fake-ip-filter': ['*.lan', '*.local', '+.msftconnecttest.com', '+.msftncsi.com', 'localhost.ptlogin2.qq.com', 'time.*.com', 'ntp.*.com'],
      'default-nameserver': ['223.5.5.5', '119.29.29.29'],
      nameserver: ['https://dns.alidns.com/dns-query', 'https://doh.pub/dns-query'],
      'proxy-server-nameserver': ['https://dns.alidns.com/dns-query', 'https://doh.pub/dns-query'],
    }
  }
  return base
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

  let rules: string[]
  if (opts.template === 'basic') {
    rules = ['GEOIP,private,DIRECT,no-resolve', 'GEOSITE,cn,DIRECT', 'GEOIP,CN,DIRECT', `MATCH,${L.proxy}`]
  } else {
    const pick = [L.proxy, L.auto, ...regions.map((g) => g.name), 'DIRECT']
    groups.push(
      { name: L.ai, type: 'select', proxies: [L.proxy, ...regions.map((g) => g.name), L.auto] },
      { name: L.streaming, type: 'select', proxies: pick },
      { name: L.telegram, type: 'select', proxies: pick },
      { name: L.google, type: 'select', proxies: pick },
      { name: L.microsoft, type: 'select', proxies: ['DIRECT', L.proxy] },
      { name: L.apple, type: 'select', proxies: ['DIRECT', L.proxy] },
      { name: L.ads, type: 'select', proxies: ['REJECT', 'DIRECT'] },
      { name: L.final, type: 'select', proxies: [L.proxy, 'DIRECT'] },
    )
    rules = [
      'GEOSITE,private,DIRECT',
      'GEOIP,private,DIRECT,no-resolve',
      `GEOSITE,category-ads-all,${L.ads}`,
      `GEOSITE,category-ai-!cn,${L.ai}`,
      `GEOSITE,youtube,${L.streaming}`,
      `GEOSITE,netflix,${L.streaming}`,
      `GEOSITE,disney,${L.streaming}`,
      `GEOSITE,spotify,${L.streaming}`,
      `GEOSITE,telegram,${L.telegram}`,
      `GEOIP,telegram,${L.telegram},no-resolve`,
      `GEOSITE,google,${L.google}`,
      `GEOSITE,github,${L.proxy}`,
      `GEOSITE,microsoft@cn,DIRECT`,
      `GEOSITE,microsoft,${L.microsoft}`,
      `GEOSITE,apple-cn,DIRECT`,
      `GEOSITE,apple,${L.apple}`,
      `GEOSITE,geolocation-!cn,${L.proxy}`,
      'GEOSITE,cn,DIRECT',
      'GEOIP,CN,DIRECT,no-resolve',
      `MATCH,${L.final}`,
    ]
  }
  for (const g of extra) groups.push({ name: g.name, type: 'select', proxies: g.proxies })
  for (const g of regions) groups.push({ name: g.name, type: 'url-test', proxies: g.proxies, ...test })

  return { ...generalSection(opts), proxies, 'proxy-groups': groups, rules }
}
