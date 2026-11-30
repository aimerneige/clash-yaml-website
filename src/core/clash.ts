import { dump } from 'js-yaml'
import type { Proxy } from './types'
import { detectRegion } from './region'
import { buildCategoryRules, makeRule, normalizeRuleSettings, parseRuleLine, type RuleSetting } from './rules'

export type ClashTemplate = 'proxies' | 'basic' | 'full' | 'original'

export interface GroupLabels {
  proxy: string
  auto: string
  fallback: string
  final: string
  ai: string
  streaming: string
  bahamut: string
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
  /** 地区分组（name 为显示名，code 为 ISO 地区码） */
  regionGroups: { name: string; proxies: string[]; code?: string }[]
  /** 是否生成全局「自动选择 / 故障转移」策略组，默认开启 */
  autoGroups?: boolean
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
  /** 完整分流模板的规则分类顺序与开关（customRules 的位置由其中的 custom 项决定） */
  ruleSettings?: RuleSetting[]
  /** 保留原订阅的入口解析（hosts 映射与私有节点解析 DNS），默认开启 */
  preserveEntryDns?: boolean
  /** 多订阅合并时附加的原始配置列表，用于汇总各来源的 hosts 与入口 DNS */
  extraOriginals?: Record<string, any>[]
}

/** 解析自定义规则文本：一行一条，忽略空行和 # 注释，兼容 YAML 列表写法 `- RULE` */
export function parseCustomRules(text: string): { rules: string[]; invalid: string[] } {
  const rules: string[] = []
  const invalid: string[] = []
  for (const raw of text.split(/\r?\n/)) {
    const r = parseRuleLine(raw)
    if (!r) continue
    if ('rule' in r) rules.push(r.rule)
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

function patchOriginal(proxies: Proxy[], opts: ClashOptions, serverRules: Set<string>): Record<string, any> {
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
  if (serverRules.size || opts.customRules?.length) {
    const existing = [...(opts.customRules ?? []), ...(Array.isArray(orig.rules) ? orig.rules : [])]
    orig.rules = [...serverRules, ...existing.filter((rule) => !serverRules.has(rule))]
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

const GEO_BASE = 'https://testingcf.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@release'

/** 国内 DNS（用于直连域名、解析代理服务器地址）与境外 DNS（其余域名，经由代理查询，防止 DNS 泄露） */
const CN_DNS = ['https://223.5.5.5/dns-query', 'https://doh.pub/dns-query']
const INTL_DNS = ['https://1.1.1.1/dns-query', 'https://8.8.8.8/dns-query']

const FAKE_IP_FILTER = [
  '*.lan', '*.local', '*.arpa', 'localhost.ptlogin2.qq.com', '+.msftconnecttest.com', '+.msftncsi.com',
  'time.*.com', 'time.*.gov', 'ntp.*.com', '+.pool.ntp.org', '+.market.xiaomi.com', 'Mijia Cloud',
  '+.srv.nintendo.net', '+.stun.playstation.net', '+.xboxlive.com', 'xbox.*.microsoft.com', 'stun.*.*', 'stun.*.*.*',
]

const LOOPBACK_RE = /^(0\.0\.0\.[01]|127\.\d+\.\d+\.\d+|::1?|localhost)$/i
const IPV4_PLAIN_RE = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/
const IPV6_PLAIN_RE = /^[0-9a-f:]+:[0-9a-f:.]*$/i

// 公共国内/国际 DNS，不需要作为私有入口 DNS 重复保留（其中境外公共 DNS 直连在国内不可达，不能放入 proxy-server-nameserver）
const PUBLIC_DNS_EXACT = new Set([
  '223.5.5.5', '223.6.6.6', '119.29.29.29', '119.28.28.28', '114.114.114.114', '114.114.115.115', '180.76.76.76', '1.2.4.8',
  '1.1.1.1', '1.0.0.1', '8.8.8.8', '8.8.4.4', '9.9.9.9', '149.112.112.112', '208.67.222.222', '208.67.220.220',
  'dns.alidns.com', 'doh.pub', 'sm2.doh.pub', 'dns.pub', 'dot.pub', 'doh.360.cn', 'dot.360.cn',
  'dns.google', 'cloudflare-dns.com', 'one.one.one.one', 'dns.quad9.net', 'doh.opendns.com',
])

const FOREIGN_BLOCKED_DNS_IPS = new Set(['1.1.1.1', '1.0.0.1', '8.8.8.8', '8.8.4.4', '9.9.9.9', '149.112.112.112', '208.67.222.222', '208.67.220.220'])

function parseDnsHost(raw: string): { host: string; path: string } | null {
  const s = raw.trim()
  if (!s || s === 'system' || /^(dhcp|rcode):\/\//i.test(s)) return null
  const m = /^(?:[a-z0-9+.-]+:\/\/)?(\[[0-9a-f:.]+\]|[^/:#?]+)(?::\d+)?(\/[^#?]*)?/i.exec(s)
  if (!m) return null
  const host = m[1].replace(/^\[|\]$/g, '').toLowerCase()
  return host ? { host, path: m[2] ?? '' } : null
}

function isCustomEntryUpstream(raw: string): { host: string; isDomain: boolean } | null {
  const parsed = parseDnsHost(raw)
  if (!parsed || LOOPBACK_RE.test(parsed.host)) return null
  const isIp = IPV4_PLAIN_RE.test(parsed.host) || IPV6_PLAIN_RE.test(parsed.host)
  if (PUBLIC_DNS_EXACT.has(parsed.host)) {
    // 公共 DoH 若带私有路径（自定义账户 ID），仍视为自定义上游
    if (isIp || !parsed.path || /^\/(dns-query|resolve)?\/?$/.test(parsed.path)) return null
  }
  return { host: parsed.host, isDomain: !isIp }
}

export interface EntryDnsInfo {
  hosts: Record<string, string | string[]>
  hostDomains: string[]
  upstreams: string[]
  defaultNs: string[]
  upstreamHosts: string[]
}

/** 从原订阅提取入口域名映射（hosts）与私有节点解析 DNS（如奶昔的自定义 DoH） */
export function extractEntryDns(configs: (Record<string, any> | undefined)[]): EntryDnsInfo {
  const hosts: Record<string, string | string[]> = {}
  const hostDomains = new Set<string>()
  const upstreams = new Set<string>()
  const defaultNs = new Set<string>()
  const upstreamHosts = new Set<string>()

  const addDomain = (d: string) => {
    const t = d.trim()
    const clean = t.replace(/^\[|\]$/g, '')
    if (t && !LOOPBACK_RE.test(clean) && !IPV4_PLAIN_RE.test(clean) && !IPV6_PLAIN_RE.test(clean)) hostDomains.add(t)
  }

  for (const cfg of configs) {
    if (!cfg || typeof cfg !== 'object') continue
    if (cfg.hosts && typeof cfg.hosts === 'object' && !Array.isArray(cfg.hosts)) {
      for (const [k, v] of Object.entries(cfg.hosts as Record<string, unknown>)) {
        if (!k.trim() || LOOPBACK_RE.test(k.trim())) continue
        if (typeof v === 'string' && v.trim() && !LOOPBACK_RE.test(v.trim())) {
          hosts[k] = v.trim()
          addDomain(k)
          addDomain(v)
        } else if (Array.isArray(v)) {
          const arr = v.filter((x): x is string => typeof x === 'string' && !!x.trim() && !LOOPBACK_RE.test(x.trim())).map((x) => x.trim())
          if (arr.length) {
            hosts[k] = arr
            addDomain(k)
            arr.forEach(addDomain)
          }
        }
      }
    }
    const dns = cfg.dns
    if (dns && typeof dns === 'object') {
      const psn = Array.isArray(dns['proxy-server-nameserver']) ? dns['proxy-server-nameserver'] : []
      const ns = Array.isArray(dns.nameserver) ? dns.nameserver : []
      const nonLoopPsn = psn.filter((x: unknown) => typeof x === 'string' && !LOOPBACK_RE.test(parseDnsHost(x)?.host ?? 'localhost'))
      const candidates: unknown[] = nonLoopPsn.length ? nonLoopPsn : ns
      for (const raw of candidates) {
        if (typeof raw !== 'string') continue
        const info = isCustomEntryUpstream(raw)
        if (!info) continue
        upstreams.add(raw.trim())
        if (info.isDomain) upstreamHosts.add(info.host)
      }
      if (Array.isArray(dns['default-nameserver'])) {
        for (const d of dns['default-nameserver']) {
          const p = typeof d === 'string' ? parseDnsHost(d) : null
          if (p && IPV4_PLAIN_RE.test(p.host) && !LOOPBACK_RE.test(p.host) && !FOREIGN_BLOCKED_DNS_IPS.has(p.host)) {
            defaultNs.add(p.host)
          }
        }
      }
    }
  }
  return {
    hosts,
    hostDomains: [...hostDomains],
    upstreams: [...upstreams],
    defaultNs: [...defaultNs],
    upstreamHosts: [...upstreamHosts],
  }
}

export function hasCustomEntryDns(configs: (Record<string, any> | undefined)[]): boolean {
  const info = extractEntryDns(configs)
  return Object.keys(info.hosts).length > 0 || info.upstreams.length > 0
}

function generalSection(opts: ClashOptions, entry?: EntryDnsInfo) {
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
      'skip-domain': ['Mijia Cloud', 'dlg.io.mi.com', '+.push.apple.com'],
    }
  }
  if (opts.dns) {
    const hasHosts = !!entry && Object.keys(entry.hosts).length > 0
    const hasUpstreams = !!entry && entry.upstreams.length > 0
    const defaultNs = hasUpstreams ? [...new Set([...entry!.defaultNs, '223.5.5.5', '119.29.29.29'])] : ['223.5.5.5', '119.29.29.29']
    const policy: Record<string, string[]> = { 'geosite:cn,private': CN_DNS }
    if (hasUpstreams) {
      for (const h of entry!.upstreamHosts) policy[h] = defaultNs
    }
    base.dns = {
      enable: true,
      listen: opts.allowLan ? '0.0.0.0:1053' : '127.0.0.1:1053',
      ipv6: opts.ipv6,
      ...(hasHosts ? { 'use-hosts': true } : {}),
      'respect-rules': true,
      'enhanced-mode': 'fake-ip',
      'fake-ip-range': '198.18.0.1/16',
      'fake-ip-filter': hasHosts ? [...new Set([...entry!.hostDomains, ...FAKE_IP_FILTER])] : FAKE_IP_FILTER,
      'default-nameserver': defaultNs,
      nameserver: INTL_DNS,
      'proxy-server-nameserver': hasUpstreams ? [...new Set([...entry!.upstreams, ...CN_DNS])] : CN_DNS,
      'nameserver-policy': policy,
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

// 全局自动选择/故障转移仅纳入主力低延迟地区，避免把南美/东欧/中东等高延迟节点拉入并发测速；无匹配节点时自动回退全量
const CORE_AUTO_REGIONS = new Set(['HK', 'TW', 'MO', 'JP', 'SG', 'KR', 'US'])

export function buildClashConfig(proxies: Proxy[], opts: ClashOptions): Record<string, any> {
  if (opts.template === 'proxies') return { proxies }
  const serverRules = new Set<string>()
  for (const proxy of proxies) {
    const server = proxy.server.trim().toLowerCase()
    if (!/^[a-z0-9_.:\[\]-]+$/.test(server)) continue
    const result = makeRule('auto', server, 'DIRECT')
    if ('rule' in result) serverRules.add(result.rule.replace(/^DOMAIN-SUFFIX,/, 'DOMAIN,'))
  }
  if (opts.template === 'original' && opts.original) return patchOriginal(proxies, opts, serverRules)

  const entry = opts.preserveEntryDns !== false ? extractEntryDns([opts.original, ...(opts.extraOriginals ?? [])]) : undefined
  const L = opts.labels
  const names = proxies.map((p) => p.name)
  const all = names.length ? names : ['DIRECT']
  const test = { url: opts.testUrl, interval: opts.interval, tolerance: 50, lazy: true }
  const regions = opts.regionGroups.filter((g) => g.proxies.length)
  const extra = (opts.extraGroups ?? []).filter((g) => g.proxies.length)
  const useAuto = opts.autoGroups !== false
  const coreNames = proxies.filter((p) => {
    const code = detectRegion(p.name)
    return code ? CORE_AUTO_REGIONS.has(code) : false
  }).map((p) => p.name)
  const autoPool = coreNames.length ? coreNames : all
  const autoPair = useAuto ? [L.auto, L.fallback] : []

  // 开启地区分组时默认首选首个主力地区组（而非全局自动选择），使全局自动选择保持 lazy 按需休眠
  const proxyCandidates = regions.length
    ? [...regions.map((g) => g.name), ...autoPair, ...extra.map((g) => g.name), ...names, 'DIRECT']
    : [...autoPair, ...extra.map((g) => g.name), ...names, 'DIRECT']

  const groups: any[] = [{ name: L.proxy, type: 'select', proxies: proxyCandidates }]
  if (useAuto) {
    groups.push(
      { name: L.auto, type: 'url-test', proxies: autoPool, ...test },
      { name: L.fallback, type: 'fallback', proxies: autoPool, url: opts.testUrl, interval: opts.interval, lazy: true },
    )
  }

  const dohDirect = opts.dns && entry?.upstreamHosts.length ? entry.upstreamHosts.map((h) => `DOMAIN,${h},DIRECT`) : []
  const head = ['GEOSITE,private,DIRECT', 'GEOIP,private,DIRECT,no-resolve', ...dohDirect]
  let rules: string[]
  if (opts.template === 'basic') {
    rules = [...head, ...(opts.customRules ?? []), 'GEOSITE,cn,DIRECT', 'GEOIP,CN,DIRECT,no-resolve', `MATCH,${L.proxy}`]
  } else {
    const R = regions.map((g) => g.name)
    const autoOpt = useAuto ? [L.auto] : []
    const pick = [L.proxy, ...R, ...autoOpt, 'DIRECT']
    const settings = normalizeRuleSettings(opts.ruleSettings)
    const built = buildCategoryRules(settings, L, opts.customRules ?? [])
    const twGroup = regions.find((g) => (g.code ?? detectRegion(g.name)) === 'TW')
    const twNodes = twGroup ? twGroup.proxies : proxies.filter((p) => detectRegion(p.name) === 'TW').map((p) => p.name)
    const bahamutPick = [
      ...new Set([
        ...(twGroup ? [twGroup.name] : []),
        ...twNodes,
        ...(built.groups.has('streaming') ? [L.streaming] : []),
        L.proxy,
        ...autoOpt,
        'DIRECT',
      ]),
    ]
    const defs: Partial<Record<keyof GroupLabels, any>> = {
      ads: { name: L.ads, type: 'select', proxies: ['REJECT', 'REJECT-DROP', 'DIRECT'] },
      ai: { name: L.ai, type: 'select', proxies: [L.proxy, ...R, ...autoOpt] },
      streaming: { name: L.streaming, type: 'select', proxies: pick },
      bahamut: { name: L.bahamut, type: 'select', proxies: bahamutPick },
      telegram: { name: L.telegram, type: 'select', proxies: pick },
      google: { name: L.google, type: 'select', proxies: pick },
      microsoft: { name: L.microsoft, type: 'select', proxies: ['DIRECT', L.proxy, ...R] },
      apple: { name: L.apple, type: 'select', proxies: ['DIRECT', L.proxy, ...R] },
      games: { name: L.games, type: 'select', proxies: ['DIRECT', L.proxy, ...R] },
    }
    // 服务分组按规则优先级排列，广告拦截放在最后，不打扰日常选择
    const order = settings.map((x) => x.id).filter((id) => id !== 'ads')
    for (const id of order) {
      const key = id as keyof GroupLabels
      if (defs[key] && built.groups.has(key)) groups.push(defs[key])
    }
    if (built.groups.has('ads')) groups.push(defs.ads)
    groups.push({ name: L.final, type: 'select', proxies: [L.proxy, 'DIRECT', ...R] })
    // 先匹配域名规则，再匹配 IP 规则，避免过早触发 DNS 解析
    rules = [...head, ...built.rules, `MATCH,${L.final}`]
  }
  for (const g of extra) groups.push({ name: g.name, type: 'select', proxies: g.proxies })
  for (const g of regions) groups.push(regionGroup(g, opts))

  const hasHosts = opts.dns && !!entry && Object.keys(entry.hosts).length > 0
  rules = [...serverRules, ...rules.filter((rule) => !serverRules.has(rule))]
  return { ...generalSection(opts, entry), proxies, 'proxy-groups': groups, rules, ...(hasHosts ? { hosts: entry!.hosts } : {}) }
}
