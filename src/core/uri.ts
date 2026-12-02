import type { Issue, Proxy } from './types'
import { decodeBase64, encodeBase64, tryDecodeBase64 } from './base64'

/* ------------------------------------------------------------------ */
/* 通用工具                                                            */
/* ------------------------------------------------------------------ */

export function safeDecode(s: string | undefined): string {
  if (s == null) return ''
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

const enc = (s: string | number) => encodeURIComponent(String(s))

interface ParsedLink {
  scheme: string
  userinfo: string
  host: string
  port: string
  path: string
  query: Record<string, string>
  hash: string
}

/** 宽松的链接解析：兼容 base64 用户信息、端口范围、IPv6 等非标准写法 */
export function parseLink(link: string): ParsedLink {
  const m = /^([a-zA-Z][a-zA-Z0-9+.-]*):\/\/(.*)$/s.exec(link.trim())
  if (!m) throw new Error('not a link')
  const scheme = m[1].toLowerCase()
  let rest = m[2]
  let hash = ''
  const hi = rest.indexOf('#')
  if (hi >= 0) {
    hash = safeDecode(rest.slice(hi + 1))
    rest = rest.slice(0, hi)
  }
  const qi = rest.indexOf('?')
  let queryStr = ''
  if (qi >= 0) {
    queryStr = rest.slice(qi + 1)
    rest = rest.slice(0, qi)
  }
  const at = rest.lastIndexOf('@')
  let userinfo = ''
  if (at >= 0) {
    userinfo = rest.slice(0, at)
    rest = rest.slice(at + 1)
  }
  let path = ''
  const si = rest.indexOf('/')
  if (si >= 0) {
    path = rest.slice(si)
    rest = rest.slice(0, si)
  }
  let host = rest
  let port = ''
  if (rest.startsWith('[')) {
    const end = rest.indexOf(']')
    host = rest.slice(1, end)
    port = rest.slice(end + 1).replace(/^:/, '')
  } else {
    const ci = rest.lastIndexOf(':')
    if (ci >= 0) {
      host = rest.slice(0, ci)
      port = rest.slice(ci + 1)
    }
  }
  const query: Record<string, string> = {}
  for (const part of queryStr.split('&')) {
    if (!part) continue
    const ei = part.indexOf('=')
    const k = ei >= 0 ? part.slice(0, ei) : part
    const v = ei >= 0 ? part.slice(ei + 1) : ''
    query[safeDecode(k)] = safeDecode(v)
  }
  return { scheme, userinfo, host, port, path, query, hash }
}

function toPort(p: string | number | undefined): number {
  const n = Number(String(p ?? '').split(/[,-]/)[0])
  return Number.isFinite(n) ? n : 0
}

const truthy = (v: string | undefined) => v === '1' || v === 'true' || v === 'True'

function splitList(v: string | undefined): string[] | undefined {
  if (!v) return undefined
  const arr = v.split(',').map((s) => s.trim()).filter(Boolean)
  return arr.length ? arr : undefined
}

function hostForUri(h: string) {
  return h.includes(':') && !h.startsWith('[') ? `[${h}]` : h
}

/** 去掉 undefined / 空字符串 / 空对象 */
export function compact<T extends Record<string, any>>(obj: T): T {
  for (const k of Object.keys(obj)) {
    const v = obj[k]
    if (v === undefined || v === null || v === '') delete obj[k]
    else if (typeof v === 'object' && !Array.isArray(v)) {
      compact(v)
      if (!Object.keys(v).length) delete obj[k]
    } else if (Array.isArray(v) && !v.length) delete obj[k]
  }
  return obj
}

/* ------------------------------------------------------------------ */
/* 传输层 / TLS 参数（vless / trojan / vmess 共用）                     */
/* ------------------------------------------------------------------ */

interface TransportParams {
  network?: string
  host?: string
  path?: string
  serviceName?: string
  headerType?: string
  mode?: string
}

function applyTransport(p: Proxy, t: TransportParams) {
  let net = (t.network || 'tcp').toLowerCase()
  if (net === 'tcp' && t.headerType === 'http') net = 'http'
  if (net === 'tcp' || net === 'raw' || net === 'none') return
  if (net === 'ws' || net === 'httpupgrade') {
    p.network = 'ws'
    p['ws-opts'] = compact({
      path: t.path || '/',
      headers: t.host ? { Host: t.host } : undefined,
      'v2ray-http-upgrade': net === 'httpupgrade' ? true : undefined,
    })
  } else if (net === 'grpc') {
    p.network = 'grpc'
    p['grpc-opts'] = compact({ 'grpc-service-name': t.serviceName || t.path || '' })
  } else if (net === 'h2') {
    p.network = 'h2'
    p['h2-opts'] = compact({ host: splitList(t.host), path: t.path || '/' })
  } else if (net === 'http') {
    p.network = 'http'
    p['http-opts'] = compact({
      method: 'GET',
      path: [t.path || '/'],
      headers: t.host ? { Host: splitList(t.host) } : undefined,
    })
  } else if (net === 'xhttp' || net === 'splithttp') {
    p.network = 'xhttp'
    p['xhttp-opts'] = compact({ path: t.path || '/', host: t.host, mode: t.mode })
  } else {
    p.network = net
  }
}

function readTransport(p: Proxy): TransportParams {
  const net = p.network || 'tcp'
  if (net === 'ws') {
    const o = p['ws-opts'] || {}
    const h = o.headers?.Host ?? o.headers?.host
    return { network: o['v2ray-http-upgrade'] ? 'httpupgrade' : 'ws', path: o.path, host: h }
  }
  if (net === 'grpc') return { network: 'grpc', serviceName: p['grpc-opts']?.['grpc-service-name'] }
  if (net === 'h2') {
    const o = p['h2-opts'] || {}
    return { network: 'h2', path: o.path, host: Array.isArray(o.host) ? o.host.join(',') : o.host }
  }
  if (net === 'http') {
    const o = p['http-opts'] || {}
    const h = o.headers?.Host ?? o.headers?.host
    return {
      network: 'tcp',
      headerType: 'http',
      path: Array.isArray(o.path) ? o.path[0] : o.path,
      host: Array.isArray(h) ? h.join(',') : h,
    }
  }
  if (net === 'xhttp') {
    const o = p['xhttp-opts'] || {}
    return { network: 'xhttp', path: o.path, host: o.host, mode: o.mode }
  }
  return { network: net }
}

function transportToQuery(t: TransportParams, q: Record<string, string | undefined>) {
  q.type = t.network || 'tcp'
  if (t.headerType) q.headerType = t.headerType
  if (t.host) q.host = t.host
  if (t.network === 'grpc') q.serviceName = t.serviceName
  else if (t.path) q.path = t.path
  if (t.mode) q.mode = t.mode
}

function buildQuery(q: Record<string, string | number | boolean | undefined>) {
  const parts: string[] = []
  for (const [k, v] of Object.entries(q)) {
    if (v === undefined || v === '' || v === false) continue
    parts.push(`${k}=${enc(v === true ? 1 : v)}`)
  }
  return parts.length ? '?' + parts.join('&') : ''
}

/* ------------------------------------------------------------------ */
/* 解析：链接 -> Proxy                                                  */
/* ------------------------------------------------------------------ */

function parseSS(link: string): Proxy {
  // 先处理 SIP002：ss://userinfo@host:port/?plugin=...#name
  const body = link.slice(5)
  const hashIdx = body.indexOf('#')
  const name = hashIdx >= 0 ? safeDecode(body.slice(hashIdx + 1)) : ''
  let main = hashIdx >= 0 ? body.slice(0, hashIdx) : body
  if (!main.includes('@')) {
    // 旧格式：整段 base64(method:password@host:port)
    const qi = main.indexOf('?')
    const b = qi >= 0 ? main.slice(0, qi) : main
    const decoded = decodeBase64(safeDecode(b.replace(/\/$/, '')))
    main = decoded + (qi >= 0 ? main.slice(qi) : '')
    link = 'ss://' + main + (name ? '#' + enc(name) : '')
  }
  const u = parseLink(link)
  let info = safeDecode(u.userinfo)
  if (!info.includes(':')) {
    info = tryDecodeBase64(u.userinfo) ?? info
  }
  const ci = info.indexOf(':')
  const cipher = info.slice(0, ci)
  const password = info.slice(ci + 1)
  const p: Proxy = {
    name: u.hash || name,
    type: 'ss',
    server: u.host,
    port: toPort(u.port),
    cipher,
    password,
    udp: true,
  }
  const plugin = u.query.plugin
  if (plugin) {
    const [pname, ...opts] = plugin.split(';')
    const kv: Record<string, string> = {}
    for (const o of opts) {
      const ei = o.indexOf('=')
      if (ei >= 0) kv[o.slice(0, ei)] = o.slice(ei + 1)
      else kv[o] = 'true'
    }
    if (pname === 'obfs-local' || pname === 'simple-obfs') {
      p.plugin = 'obfs'
      p['plugin-opts'] = compact({ mode: kv.obfs, host: kv['obfs-host'] })
    } else if (pname === 'v2ray-plugin') {
      p.plugin = 'v2ray-plugin'
      p['plugin-opts'] = compact({
        mode: kv.mode || 'websocket',
        host: kv.host,
        path: kv.path,
        tls: kv.tls === 'true' ? true : undefined,
        mux: kv.mux === 'true' ? true : undefined,
      })
    } else if (pname === 'shadow-tls') {
      p.plugin = 'shadow-tls'
      p['plugin-opts'] = compact({ host: kv.host, password: kv.password, version: kv.version ? Number(kv.version) : undefined })
    } else {
      p.plugin = pname
    }
  }
  if (truthy(u.query['udp-over-tcp']) || truthy(u.query.uot)) p['udp-over-tcp'] = true
  return p
}

function parseSSR(link: string): Proxy {
  const decoded = decodeBase64(link.slice(6))
  const [main, qs = ''] = decoded.split('/?')
  const parts = main.split(':')
  const b64pass = parts.pop()!
  const obfs = parts.pop()!
  const cipher = parts.pop()!
  const protocol = parts.pop()!
  const port = parts.pop()!
  const server = parts.join(':')
  const q: Record<string, string> = {}
  for (const kv of qs.split('&')) {
    const [k, v = ''] = kv.split('=')
    if (k) q[k] = v
  }
  const d = (v?: string) => (v ? decodeBase64(v) : undefined)
  return compact({
    name: d(q.remarks) || `${server}:${port}`,
    type: 'ssr',
    server,
    port: toPort(port),
    cipher: cipher === 'none' ? 'dummy' : cipher,
    password: decodeBase64(b64pass),
    protocol,
    obfs,
    'protocol-param': d(q.protoparam),
    'obfs-param': d(q.obfsparam),
    udp: true,
  }) as Proxy
}

function parseVmess(link: string): Proxy {
  const body = link.slice(8).split('#')[0]
  const raw = tryDecodeBase64(body.split('?')[0])
  if (!raw) throw new Error('vmess body is not base64')
  const j = JSON.parse(raw)
  const tls = j.tls === 'tls' || j.tls === true || j.tls === 'reality'
  const p: Proxy = {
    name: String(j.ps ?? j.remarks ?? `${j.add}:${j.port}`),
    type: 'vmess',
    server: String(j.add),
    port: toPort(j.port),
    uuid: String(j.id),
    alterId: Number(j.aid ?? 0) || 0,
    cipher: j.scy || 'auto',
    udp: true,
  }
  if (tls) {
    p.tls = true
    if (j.sni || j.host) p.servername = j.sni || j.host
    if (j.alpn) p.alpn = splitList(j.alpn)
    if (j.fp) p['client-fingerprint'] = j.fp
    if (truthy(String(j.allowInsecure ?? j.insecure ?? ''))) p['skip-cert-verify'] = true
  }
  applyTransport(p, { network: j.net, host: j.host, path: j.path, serviceName: j.path, headerType: j.type })
  return compact(p)
}

function parseVlessLike(type: 'vless' | 'trojan', link: string): Proxy {
  const u = parseLink(link)
  const q = u.query
  const p: Proxy = {
    name: u.hash || `${u.host}:${u.port}`,
    type,
    server: u.host,
    port: toPort(u.port),
    udp: true,
  }
  if (type === 'vless') {
    p.uuid = safeDecode(u.userinfo)
    if (q.flow) p.flow = q.flow
    if (q.encryption && q.encryption !== 'none') p.encryption = q.encryption
  } else {
    p.password = safeDecode(u.userinfo)
  }
  const security = q.security || (type === 'trojan' ? 'tls' : 'none')
  if (security === 'tls' || security === 'reality' || security === 'xtls') {
    if (type === 'vless') p.tls = true
    const sni = q.sni || q.peer
    if (sni) p[type === 'vless' ? 'servername' : 'sni'] = sni
    if (q.alpn) p.alpn = splitList(q.alpn)
    if (q.fp) p['client-fingerprint'] = q.fp
    if (truthy(q.allowInsecure) || truthy(q.insecure)) p['skip-cert-verify'] = true
    if (security === 'reality') {
      p['reality-opts'] = compact({ 'public-key': q.pbk, 'short-id': q.sid })
      if (!p['client-fingerprint']) p['client-fingerprint'] = 'chrome'
    }
  }
  applyTransport(p, { network: q.type, host: q.host, path: q.path, serviceName: q.serviceName, headerType: q.headerType, mode: q.mode })
  return compact(p)
}

function parseHysteria2(link: string): Proxy {
  const u = parseLink(link)
  const q = u.query
  const ports = u.port.includes(',') || u.port.includes('-') ? u.port : q.mport
  return compact({
    name: u.hash || `${u.host}:${u.port}`,
    type: 'hysteria2',
    server: u.host,
    port: toPort(u.port) || 443,
    ports: ports || undefined,
    password: safeDecode(u.userinfo),
    sni: q.sni || q.peer,
    'skip-cert-verify': truthy(q.insecure) || undefined,
    obfs: q.obfs && q.obfs !== 'none' ? q.obfs : undefined,
    'obfs-password': q['obfs-password'],
    alpn: splitList(q.alpn),
    fingerprint: q.pinSHA256,
    up: q.up || q.upmbps,
    down: q.down || q.downmbps,
  }) as Proxy
}

function parseHysteria(link: string): Proxy {
  const u = parseLink(link)
  const q = u.query
  return compact({
    name: u.hash || `${u.host}:${u.port}`,
    type: 'hysteria',
    server: u.host,
    port: toPort(u.port),
    ports: q.mport,
    'auth-str': q.auth || safeDecode(u.userinfo) || undefined,
    protocol: q.protocol,
    sni: q.peer || q.sni,
    'skip-cert-verify': truthy(q.insecure) || undefined,
    up: q.upmbps || q.up,
    down: q.downmbps || q.down,
    alpn: splitList(q.alpn),
    obfs: q.obfsParam || q.obfs,
  }) as Proxy
}

function parseTuic(link: string): Proxy {
  const u = parseLink(link)
  const q = u.query
  const info = safeDecode(u.userinfo)
  const ci = info.indexOf(':')
  return compact({
    name: u.hash || `${u.host}:${u.port}`,
    type: 'tuic',
    server: u.host,
    port: toPort(u.port),
    uuid: ci >= 0 ? info.slice(0, ci) : info,
    password: ci >= 0 ? info.slice(ci + 1) : undefined,
    'congestion-controller': q.congestion_control || q.congestion,
    'udp-relay-mode': q.udp_relay_mode,
    alpn: splitList(q.alpn),
    sni: q.sni,
    'skip-cert-verify': truthy(q.allow_insecure) || truthy(q.insecure) || undefined,
    'disable-sni': truthy(q.disable_sni) || undefined,
    'reduce-rtt': truthy(q.reduce_rtt) || undefined,
    udp: true,
  }) as Proxy
}

function parseAnyTLS(link: string): Proxy {
  const u = parseLink(link)
  const q = u.query
  return compact({
    name: u.hash || `${u.host}:${u.port}`,
    type: 'anytls',
    server: u.host,
    port: toPort(u.port),
    password: safeDecode(u.userinfo),
    sni: q.sni || q.peer,
    'skip-cert-verify': truthy(q.insecure) || truthy(q.allowInsecure) || undefined,
    'client-fingerprint': q.fp,
    alpn: splitList(q.alpn),
    udp: true,
  }) as Proxy
}

function parseSocksHttp(link: string): Proxy {
  const u = parseLink(link)
  let info = safeDecode(u.userinfo)
  if (info && !info.includes(':')) info = tryDecodeBase64(u.userinfo) ?? info
  const ci = info.indexOf(':')
  const isHttp = u.scheme === 'http' || u.scheme === 'https'
  return compact({
    name: u.hash || `${u.host}:${u.port}`,
    type: isHttp ? 'http' : 'socks5',
    server: u.host,
    port: toPort(u.port) || (u.scheme === 'https' ? 443 : isHttp ? 80 : 1080),
    username: ci >= 0 ? info.slice(0, ci) : info || undefined,
    password: ci >= 0 ? info.slice(ci + 1) : undefined,
    tls: u.scheme === 'https' || truthy(u.query.tls) || undefined,
    sni: u.query.sni,
    'skip-cert-verify': truthy(u.query.insecure) || undefined,
    udp: isHttp ? undefined : true,
  }) as Proxy
}

function parseWireGuard(link: string): Proxy {
  const u = parseLink(link)
  const q = u.query
  const addrs = splitList(q.address || q.ip) || []
  const ip = addrs.find((a) => !a.includes(':'))
  const ipv6 = addrs.find((a) => a.includes(':'))
  return compact({
    name: u.hash || `${u.host}:${u.port}`,
    type: 'wireguard',
    server: u.host,
    port: toPort(u.port),
    'private-key': safeDecode(u.userinfo),
    'public-key': q.publickey || q.publicKey,
    'pre-shared-key': q.presharedkey || q.psk,
    ip: ip?.replace(/\/\d+$/, ''),
    ipv6: ipv6?.replace(/\/\d+$/, ''),
    mtu: q.mtu ? Number(q.mtu) : undefined,
    reserved: q.reserved ? q.reserved.split(',').map(Number) : undefined,
    udp: true,
  }) as Proxy
}

export const SUPPORTED_SCHEMES = [
  'ss', 'ssr', 'vmess', 'vless', 'trojan', 'hysteria2', 'hy2', 'hysteria', 'tuic', 'anytls',
  'socks', 'socks5', 'http', 'https', 'wireguard', 'wg',
]

export function isProxyLink(line: string) {
  const m = /^([a-z0-9]+):\/\//i.exec(line.trim())
  return !!m && SUPPORTED_SCHEMES.includes(m[1].toLowerCase())
}

export function parseProxyLink(link: string): Proxy {
  const scheme = link.slice(0, link.indexOf('://')).toLowerCase()
  let p: Proxy
  switch (scheme) {
    case 'ss': p = parseSS(link); break
    case 'ssr': p = parseSSR(link); break
    case 'vmess': p = parseVmess(link); break
    case 'vless': p = parseVlessLike('vless', link); break
    case 'trojan': p = parseVlessLike('trojan', link); break
    case 'hysteria2':
    case 'hy2': p = parseHysteria2(link); break
    case 'hysteria': p = parseHysteria(link); break
    case 'tuic': p = parseTuic(link); break
    case 'anytls': p = parseAnyTLS(link); break
    case 'socks':
    case 'socks5':
    case 'http':
    case 'https': p = parseSocksHttp(link); break
    case 'wireguard':
    case 'wg': p = parseWireGuard(link); break
    default: throw new Error('unsupported scheme')
  }
  if (!p.server || !p.port) throw new Error('missing server or port')
  if (!p.name) p.name = `${p.server}:${p.port}`
  return p
}

export function parseLinks(text: string, issues: Issue[]): Proxy[] {
  const out: Proxy[] = []
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim()
    if (!line || line.startsWith('#') || line.startsWith('//')) return
    if (!/^[a-z0-9]+:\/\//i.test(line)) {
      issues.push({ code: 'issue.unrecognizedLine', line: i + 1, detail: line.slice(0, 60) })
      return
    }
    if (!isProxyLink(line)) {
      issues.push({ code: 'issue.unsupportedScheme', line: i + 1, detail: line.split('://')[0] })
      return
    }
    try {
      out.push(parseProxyLink(line))
    } catch (e) {
      issues.push({ code: 'issue.badLink', line: i + 1, detail: (e as Error).message })
    }
  })
  return out
}

/* ------------------------------------------------------------------ */
/* 生成：Proxy -> 链接                                                  */
/* ------------------------------------------------------------------ */

const tag = (p: Proxy) => '#' + enc(p.name)

function emitSS(p: Proxy): string {
  const userinfo = encodeBase64(`${p.cipher}:${p.password}`, true)
  let query = ''
  if (p.plugin) {
    const o = p['plugin-opts'] || {}
    let plugin = ''
    if (p.plugin === 'obfs') plugin = ['obfs-local', o.mode && `obfs=${o.mode}`, o.host && `obfs-host=${o.host}`].filter(Boolean).join(';')
    else if (p.plugin === 'v2ray-plugin')
      plugin = ['v2ray-plugin', o.mode && `mode=${o.mode}`, o.host && `host=${o.host}`, o.path && `path=${o.path}`, o.tls && 'tls', o.mux && 'mux=true'].filter(Boolean).join(';')
    else if (p.plugin === 'shadow-tls')
      plugin = ['shadow-tls', o.host && `host=${o.host}`, o.password && `password=${o.password}`, o.version && `version=${o.version}`].filter(Boolean).join(';')
    else plugin = p.plugin
    query = buildQuery({ plugin })
  }
  if (p['udp-over-tcp']) query += (query ? '&' : '?') + 'uot=1'
  return `ss://${userinfo}@${hostForUri(p.server)}:${p.port}${query ? '/' + query : ''}${tag(p)}`
}

function emitSSR(p: Proxy): string {
  const b = (s: string) => encodeBase64(s, true)
  const main = [p.server, p.port, p.protocol || 'origin', p.cipher, p.obfs || 'plain', b(String(p.password))].join(':')
  const q = [
    p['obfs-param'] && `obfsparam=${b(p['obfs-param'])}`,
    p['protocol-param'] && `protoparam=${b(p['protocol-param'])}`,
    `remarks=${b(p.name)}`,
  ].filter(Boolean).join('&')
  return 'ssr://' + b(`${main}/?${q}`)
}

function emitVmess(p: Proxy): string {
  const t = readTransport(p)
  const j: Record<string, any> = {
    v: '2',
    ps: p.name,
    add: p.server,
    port: String(p.port),
    id: p.uuid,
    aid: String(p.alterId ?? 0),
    scy: p.cipher || 'auto',
    net: t.network === 'httpupgrade' ? 'httpupgrade' : t.network || 'tcp',
    type: t.headerType || 'none',
    host: t.host || '',
    path: t.network === 'grpc' ? t.serviceName || '' : t.path || '',
    tls: p.tls ? 'tls' : '',
    sni: p.servername || '',
    alpn: Array.isArray(p.alpn) ? p.alpn.join(',') : '',
    fp: p['client-fingerprint'] || '',
  }
  return 'vmess://' + encodeBase64(JSON.stringify(j))
}

function emitVlessLike(p: Proxy): string {
  const isVless = p.type === 'vless'
  const q: Record<string, any> = {}
  if (isVless) {
    q.encryption = p.encryption || 'none'
    if (p.flow) q.flow = p.flow
  }
  const reality = p['reality-opts']
  if (reality) {
    q.security = 'reality'
    q.pbk = reality['public-key']
    q.sid = reality['short-id']
  } else if (!isVless || p.tls) {
    q.security = 'tls'
  } else {
    q.security = 'none'
  }
  if (q.security !== 'none') {
    q.sni = isVless ? (p.servername || p.sni) : (p.sni || p.servername)
    if (p['client-fingerprint']) q.fp = p['client-fingerprint']
    if (Array.isArray(p.alpn)) q.alpn = p.alpn.join(',')
    if (p['skip-cert-verify']) q.allowInsecure = 1
  }
  transportToQuery(readTransport(p), q)
  const user = enc(isVless ? p.uuid : p.password)
  return `${p.type}://${user}@${hostForUri(p.server)}:${p.port}${buildQuery(q)}${tag(p)}`
}

function emitHysteria2(p: Proxy): string {
  const q = buildQuery({
    sni: p.sni,
    insecure: p['skip-cert-verify'] ? 1 : undefined,
    obfs: p.obfs,
    'obfs-password': p['obfs-password'],
    alpn: Array.isArray(p.alpn) ? p.alpn.join(',') : undefined,
    pinSHA256: p.fingerprint,
    mport: p.ports,
  })
  return `hysteria2://${enc(p.password ?? '')}@${hostForUri(p.server)}:${p.port}${q ? '/' + q : ''}${tag(p)}`
}

function emitHysteria(p: Proxy): string {
  const q = buildQuery({
    protocol: p.protocol,
    auth: p['auth-str'] ?? p.auth,
    peer: p.sni,
    insecure: p['skip-cert-verify'] ? 1 : undefined,
    upmbps: p.up,
    downmbps: p.down,
    alpn: Array.isArray(p.alpn) ? p.alpn.join(',') : undefined,
    obfsParam: p.obfs,
    mport: p.ports,
  })
  return `hysteria://${hostForUri(p.server)}:${p.port}${q}${tag(p)}`
}

function emitTuic(p: Proxy): string {
  const q = buildQuery({
    congestion_control: p['congestion-controller'],
    udp_relay_mode: p['udp-relay-mode'],
    alpn: Array.isArray(p.alpn) ? p.alpn.join(',') : undefined,
    sni: p.sni,
    allow_insecure: p['skip-cert-verify'] ? 1 : undefined,
    disable_sni: p['disable-sni'] ? 1 : undefined,
  })
  const user = p.password != null ? `${enc(p.uuid)}:${enc(p.password)}` : enc(p.uuid ?? p.token ?? '')
  return `tuic://${user}@${hostForUri(p.server)}:${p.port}${q}${tag(p)}`
}

function emitAnyTLS(p: Proxy): string {
  const q = buildQuery({
    sni: p.sni,
    insecure: p['skip-cert-verify'] ? 1 : undefined,
    fp: p['client-fingerprint'],
    alpn: Array.isArray(p.alpn) ? p.alpn.join(',') : undefined,
  })
  return `anytls://${enc(p.password ?? '')}@${hostForUri(p.server)}:${p.port}${q}${tag(p)}`
}

function emitSocksHttp(p: Proxy): string {
  const scheme = p.type === 'http' ? (p.tls ? 'https' : 'http') : 'socks5'
  const auth = p.username ? `${enc(p.username)}:${enc(p.password ?? '')}@` : ''
  return `${scheme}://${auth}${hostForUri(p.server)}:${p.port}${tag(p)}`
}

function emitWireGuard(p: Proxy): string {
  const address = [p.ip && `${p.ip}/32`, p.ipv6 && `${p.ipv6}/128`].filter(Boolean).join(',')
  const q = buildQuery({
    publickey: p['public-key'],
    presharedkey: p['pre-shared-key'],
    address: address || undefined,
    mtu: p.mtu,
    reserved: Array.isArray(p.reserved) ? p.reserved.join(',') : p.reserved,
  })
  return `wireguard://${enc(p['private-key'] ?? '')}@${hostForUri(p.server)}:${p.port}${q}${tag(p)}`
}

export function emitProxyLink(p: Proxy): string | null {
  switch (p.type) {
    case 'ss': return emitSS(p)
    case 'ssr': return emitSSR(p)
    case 'vmess': return emitVmess(p)
    case 'vless':
    case 'trojan': return emitVlessLike(p)
    case 'hysteria2': return emitHysteria2(p)
    case 'hysteria': return emitHysteria(p)
    case 'tuic': return emitTuic(p)
    case 'anytls': return emitAnyTLS(p)
    case 'socks5':
    case 'http': return emitSocksHttp(p)
    case 'wireguard': return p.server ? emitWireGuard(p) : null
    default: return null
  }
}

export function emitLinks(proxies: Proxy[], issues: Issue[]): string {
  const lines: string[] = []
  for (const p of proxies) {
    const l = emitProxyLink(p)
    if (l) lines.push(l)
    else issues.push({ code: 'issue.cannotEmit', detail: `${p.name} (${p.type})` })
  }
  return lines.join('\n')
}
