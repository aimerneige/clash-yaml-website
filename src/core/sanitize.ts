/**
 * 脱敏：把配置中的连接凭证、服务器地址等替换为占位符，
 * 同一个原始值始终映射为同一个占位符，保留配置结构与对应关系，方便交给 AI 分析。
 * 生成的映射表仅保存在内存中，可用于把 AI 修改后的配置还原。
 */
import { detectRegion, flagOf, regionName } from './region'

export interface SanitizeOptions {
  credentials: boolean
  servers: boolean
  hostnames: boolean
  ports: boolean
  publicKeys: boolean
  names: 'keep' | 'region' | 'anon'
  urls: boolean
  secrets: boolean
  dns: boolean
}

export type MaskKind = 'credential' | 'server' | 'hostname' | 'port' | 'publicKey' | 'name' | 'url' | 'secret' | 'dns'

export interface MaskEntry {
  kind: MaskKind
  original: string
  masked: string
}

export interface SanitizeResult {
  config: any
  entries: MaskEntry[]
  stats: Record<MaskKind, number>
}

const CREDENTIAL_KEYS = new Set([
  'password', 'passwd', 'uuid', 'private-key', 'pre-shared-key', 'auth', 'auth-str', 'auth_str', 'obfs-password',
  'psk', 'token', 'username', 'user', 'private_key', 'pre_shared_key', 'protocol-param', 'obfs-param',
  'private-key-passphrase', 'ech-config',
])
const PUBLIC_KEY_KEYS = new Set(['public-key', 'public_key', 'short-id', 'short_id', 'pbk', 'sid', 'fingerprint'])
const HOST_KEYS = new Set(['servername', 'sni', 'server_name', 'host', 'Host', 'peer', 'obfs-host'])
const SERVER_KEYS = new Set(['server', 'address'])
const PORT_KEYS = new Set(['port', 'server_port', 'ports'])

const IPV4_RE = /^\d{1,3}(\.\d{1,3}){3}$/
const IPV6_RE = /^[0-9a-f:]+:[0-9a-f:.]*$/i
const LOOPBACK_RE = /^(0\.0\.0\.[01]|127\.\d+\.\d+\.\d+|::1?|localhost)$/i
const UUID_PREFIX_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\./i

const PUBLIC_DNS_DOMAINS = [
  'alidns.com', 'doh.pub', 'dns.pub', 'dot.pub', '360.cn', 'nextdns.io', 'adguard-dns.com', 'adguard.com',
  'cloudflare-dns.com', 'one.one.one.one', 'dns.google', 'google.com', 'quad9.net', 'opendns.com',
  'cleanbrowsing.org', 'controld.com', 'mullvad.net',
]

class Masker {
  entries: MaskEntry[] = []
  stats = { credential: 0, server: 0, hostname: 0, port: 0, publicKey: 0, name: 0, url: 0, secret: 0, dns: 0 } as Record<MaskKind, number>
  private maps = new Map<string, Map<string, string>>()
  private counters = new Map<string, number>()

  next(ns: string) {
    const n = (this.counters.get(ns) ?? 0) + 1
    this.counters.set(ns, n)
    return n
  }

  /** ns 为占位符命名空间，同一空间内相同原始值复用同一占位符 */
  mask(kind: MaskKind, ns: string, original: string, make: (n: number) => string): string {
    if (!this.maps.has(ns)) this.maps.set(ns, new Map())
    const m = this.maps.get(ns)!
    this.stats[kind]++
    const hit = m.get(original)
    if (hit) return hit
    const masked = make(this.next(ns))
    m.set(original, masked)
    this.entries.push({ kind, original, masked })
    return masked
  }

  lookup(ns: string, original: string) {
    return this.maps.get(ns)?.get(original)
  }
}

function fakeIPv4(n: number) {
  const blocks = ['192.0.2', '198.51.100', '203.0.113']
  const b = blocks[Math.floor((n - 1) / 254) % 3]
  return `${b}.${((n - 1) % 254) + 1}`
}

function maskHost(m: Masker, kind: MaskKind, value: string): string {
  if (!value || LOOPBACK_RE.test(value.trim())) return value
  if (IPV4_RE.test(value)) return m.mask(kind, 'ipv4', value, fakeIPv4)
  if (IPV6_RE.test(value)) return m.mask(kind, 'ipv6', value, (n) => `2001:db8::${n.toString(16)}`)
  return m.mask(kind, 'host', value.toLowerCase(), (n) => `host-${n}.redacted.invalid`)
}

/** 保留前导 *. 或 +. 通配符并脱敏主机名或 IP */
function maskHostPattern(m: Masker, kind: MaskKind, raw: string): string {
  const trimmed = raw.trim()
  const mp = /^([*+]\.)(.*)$/.exec(trimmed)
  const prefix = mp ? mp[1] : ''
  const core = mp ? mp[2] : trimmed
  if (!core || core.includes('*') || LOOPBACK_RE.test(core)) return raw
  return prefix + maskHost(m, kind, core)
}

function maskCredential(m: Masker, key: string, value: string): string {
  const uuidLike = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  if (uuidLike) return m.mask('credential', 'uuid', value, (n) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`)
  const label = key.replace(/[^a-z0-9]+/gi, '_').toUpperCase()
  return m.mask('credential', 'cred', value, (n) => `REDACTED_${label}_${n}`)
}

function maskUrl(m: Masker, value: string): string {
  return m.mask('url', 'url', value, (n) => `https://subscription.redacted.invalid/${n}`)
}

/** DoH / DoT 等地址里常带账户 ID（如 NextDNS）或机场自建私有域名，脱敏路径与私有主机名 */
function maskDns(m: Masker, value: string, maskPrivateHost = true): string {
  const mm = /^(https|tls|quic|h3):\/\/([^/:#?]+)(:\d+)?(\/[^#]*)?(#.*)?$/.exec(value)
  if (!mm) return value
  const [, scheme, host, port = '', path = '', hash = ''] = mm
  const lowerHost = host.toLowerCase()
  const isPublicProvider = PUBLIC_DNS_DOMAINS.some((d) => lowerHost === d || lowerHost.endsWith('.' + d))
  const isIp = IPV4_RE.test(lowerHost) || IPV6_RE.test(lowerHost.replace(/^\[|\]$/g, ''))
  let newHost = host
  if (!isPublicProvider && !isIp && !LOOPBACK_RE.test(lowerHost) && maskPrivateHost) {
    newHost = maskHost(m, 'dns', lowerHost)
  } else {
    const first = host.split('.')[0]
    if (host.split('.').length > 2 && /^(?=.*\d)[a-z0-9]{6,}$/i.test(first)) {
      newHost = host.replace(first, m.mask('dns', 'dnsid', first, (n) => `redacted${n}`))
    }
  }
  let newPath = path
  if (path && !/^\/(dns-query|resolve)?\/?$/.test(path)) {
    newPath = '/' + m.mask('dns', 'dnspath', path.slice(1), (n) => `redacted-${n}`)
  }
  if (newHost === host && newPath === path) return value
  return `${scheme}://${newHost}${port}${newPath}${hash}`
}

function maskFakeIpFilterItem(m: Masker, item: string): string {
  const core = item.trim().replace(/^[*+]\./, '').toLowerCase()
  if (!core || core.includes('*')) return item
  // 仅脱敏已识别的节点/hosts/私有 DNS 域名，或明显的 UUID 专属入口子域，保留公共白名单规则
  if (m.lookup('host', core) || UUID_PREFIX_RE.test(core)) {
    return maskHostPattern(m, 'hostname', item)
  }
  return item
}

function isPlainObject(v: any): v is Record<string, any> {
  return v && typeof v === 'object' && !Array.isArray(v)
}

export function sanitizeConfig(input: any, opts: SanitizeOptions, lang = 'en'): SanitizeResult {
  const m = new Masker()
  const config = structuredClone(input)

  // 1. 节点名称处理（需要先建立映射，再替换策略组和规则中的引用）
  const nameMap = new Map<string, string>()
  if (opts.names !== 'keep' && Array.isArray(config?.proxies)) {
    const counters = new Map<string, number>()
    for (const p of config.proxies) {
      if (!isPlainObject(p) || typeof p.name !== 'string') continue
      let masked: string
      if (opts.names === 'region') {
        const r = detectRegion(p.name)
        const key = r ?? 'ZZ'
        const n = (counters.get(key) ?? 0) + 1
        counters.set(key, n)
        masked = r ? `${flagOf(r)} ${regionName(r, lang)} ${String(n).padStart(2, '0')}` : `Node ${String(n).padStart(2, '0')}`
      } else {
        masked = `Node-${String(nameMap.size + 1).padStart(3, '0')}`
      }
      nameMap.set(p.name, masked)
      m.stats.name++
      m.entries.push({ kind: 'name', original: p.name, masked })
      p.name = masked
    }
  }
  const rn = (s: any) => (typeof s === 'string' && nameMap.has(s) ? nameMap.get(s)! : s)
  if (nameMap.size) {
    for (const g of config['proxy-groups'] ?? []) {
      if (Array.isArray(g?.proxies)) g.proxies = g.proxies.map(rn)
    }
    for (const p of config.proxies ?? []) if (p?.['dialer-proxy']) p['dialer-proxy'] = rn(p['dialer-proxy'])
    if (Array.isArray(config.rules)) {
      config.rules = config.rules.map((r: any) => {
        if (typeof r !== 'string') return r
        const parts = r.split(',')
        return parts.map((x, i) => (i > 0 ? rn(x) : x)).join(',')
      })
    }
  }

  // 2. 先脱敏顶层 hosts 映射与节点列表，使后续 dns.fake-ip-filter 和 rules 能关联同一占位符
  if ((opts.servers || opts.hostnames) && isPlainObject(config?.hosts)) {
    const nextHosts: Record<string, any> = {}
    for (const [k, v] of Object.entries(config.hosts)) {
      const mk = maskHostPattern(m, 'server', k)
      nextHosts[mk] = Array.isArray(v)
        ? v.map((x) => (typeof x === 'string' ? maskHostPattern(m, 'server', x) : x))
        : typeof v === 'string'
          ? maskHostPattern(m, 'server', v)
          : v
    }
    config.hosts = nextHosts
  }

  // 3. 递归遍历
  const walk = (node: any, path: string[]): any => {
    if (Array.isArray(node)) return node.map((x) => walk(x, path))
    if (!isPlainObject(node)) return node
    const parentKey = path[path.length - 1]
    // 保证 proxies 先于 dns 处理，使 fake-ip-filter 能命中已记录的节点域名
    const keys = Object.keys(node).sort((a, b) => (a === 'proxies' ? -1 : b === 'proxies' ? 1 : 0))
    for (const key of keys) {
      const v = node[key]
      const here = [...path, key]
      if (key === 'hosts' && path.length === 0) {
        continue
      } else if (opts.urls && key === 'url' && typeof v === 'string' && path.includes('proxy-providers')) {
        node[key] = maskUrl(m, v)
      } else if (opts.urls && key === 'url' && typeof v === 'string' && path.includes('rule-providers') && v.includes('?')) {
        node[key] = m.mask('url', 'rurl', v, () => v.slice(0, v.indexOf('?')))
      } else if (opts.secrets && (key === 'secret' || key === 'authentication') && path.length <= 1) {
        node[key] = Array.isArray(v)
          ? v.map((x: string) => m.mask('secret', 'auth', String(x), (n) => `user${n}:REDACTED_${n}`))
          : m.mask('secret', 'secret', String(v), (n) => `REDACTED_SECRET_${n}`)
      } else if (path[0] === 'dns' && key === 'fake-ip-filter' && Array.isArray(v)) {
        if (opts.servers || opts.hostnames || opts.dns) {
          node[key] = v.map((x: any) => (typeof x === 'string' ? maskFakeIpFilterItem(m, x) : x))
        }
      } else if (opts.dns && path[0] === 'dns' && Array.isArray(v) && v.every((x) => typeof x === 'string')) {
        node[key] = v.map((x: string) => maskDns(m, x, opts.servers || opts.hostnames || opts.dns))
      } else if (opts.dns && path[0] === 'dns' && isPlainObject(v) && key === 'nameserver-policy') {
        const nextPolicy: Record<string, any> = {}
        for (const k of Object.keys(v)) {
          const val = v[k]
          const mk = (opts.servers || opts.hostnames) && m.lookup('host', k.toLowerCase()) ? maskHost(m, 'hostname', k) : k
          nextPolicy[mk] = Array.isArray(val)
            ? val.map((x: any) => (typeof x === 'string' ? maskDns(m, x, opts.servers || opts.hostnames || opts.dns) : x))
            : typeof val === 'string'
              ? maskDns(m, val, opts.servers || opts.hostnames || opts.dns)
              : val
        }
        node[key] = nextPolicy
      } else if (opts.credentials && CREDENTIAL_KEYS.has(key) && (typeof v === 'string' || typeof v === 'number') && path[0] !== 'dns') {
        node[key] = maskCredential(m, key, String(v))
      } else if (opts.credentials && (key === 'ip' || key === 'ipv6') && typeof v === 'string' && node.type === 'wireguard') {
        node[key] = maskHost(m, 'credential', v)
      } else if (opts.credentials && key === 'reserved' && node.type === 'wireguard') {
        node[key] = [0, 0, 0]
        m.stats.credential++
      } else if (opts.publicKeys && PUBLIC_KEY_KEYS.has(key) && typeof v === 'string') {
        node[key] = m.mask('publicKey', 'pk', v, (n) => `REDACTED_${key.replace(/[^a-z]/gi, '_').toUpperCase()}_${n}`)
      } else if (opts.servers && SERVER_KEYS.has(key) && typeof v === 'string' && path[0] !== 'dns') {
        node[key] = maskHost(m, 'server', v)
      } else if (opts.hostnames && HOST_KEYS.has(key) && path[0] !== 'dns' && parentKey !== 'hosts') {
        if (typeof v === 'string') node[key] = maskHost(m, 'hostname', v)
        else if (Array.isArray(v)) node[key] = v.map((x) => (typeof x === 'string' ? maskHost(m, 'hostname', x) : x))
      } else if (opts.ports && PORT_KEYS.has(key) && (typeof v === 'number' || typeof v === 'string') && (path.includes('proxies') || path.includes('outbounds') || path.includes('peers'))) {
        node[key] = m.mask('port', 'port', String(v), (n) => String(10000 + n))
        if (typeof v === 'number') node[key] = Number(node[key])
      } else if (key === 'plugin-opts' && isPlainObject(v)) {
        node[key] = walk(v, here)
        if (opts.credentials && typeof v.password === 'string' && !v.password.startsWith('REDACTED')) v.password = maskCredential(m, 'password', v.password)
      } else if (typeof v === 'object' && v !== null) {
        node[key] = walk(v, here)
      }
    }
    return node
  }
  walk(config, [])

  // 4. 若 rules 中直接引用了已识别的私有服务器/私有 DoH 域名或 IP，同步替换为对应占位符
  if ((opts.servers || opts.hostnames || opts.dns) && Array.isArray(config?.rules)) {
    config.rules = config.rules.map((r: any) => {
      if (typeof r !== 'string') return r
      const parts = r.split(',')
      if ((parts[0] === 'DOMAIN' || parts[0] === 'DOMAIN-SUFFIX') && parts[1]) {
        const clean = parts[1].trim().toLowerCase()
        if (m.lookup('host', clean)) {
          parts[1] = maskHost(m, 'hostname', clean)
          return parts.join(',')
        }
      } else if ((parts[0] === 'IP-CIDR' || parts[0] === 'IP-CIDR6') && parts[1]) {
        const [ip, mask] = parts[1].trim().split('/')
        const ns = parts[0] === 'IP-CIDR6' ? 'ipv6' : 'ipv4'
        if (ip && m.lookup(ns, ip)) {
          const maskedIp = maskHost(m, 'server', ip)
          parts[1] = mask !== undefined ? `${maskedIp}/${mask}` : maskedIp
          return parts.join(',')
        }
      }
      return r
    })
  }

  return { config, entries: m.entries, stats: m.stats }
}

/** 把占位符还原为真实值（用于 AI 修改后的配置） */
export function restoreText(text: string, entries: MaskEntry[]): { text: string; count: number } {
  const sorted = [...entries].sort((a, b) => b.masked.length - a.masked.length)
  let count = 0
  let out = text
  for (const e of sorted) {
    if (e.kind === 'port') {
      // 端口是纯数字，只替换 port 字段的值，避免误伤其他数字
      const re = new RegExp(`((?:^|[\\s{,"])(?:server_)?ports?"?\\s*:\\s*["']?)${e.masked}(?!\\d)`, 'gm')
      out = out.replace(re, (_, pre) => {
        count++
        return pre + e.original
      })
      continue
    }
    const re = new RegExp(`(?<![\\w.-])${e.masked.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-]|\\.\\w)`, 'g')
    out = out.replace(re, () => {
      count++
      return e.original
    })
  }
  return { text: out, count }
}
