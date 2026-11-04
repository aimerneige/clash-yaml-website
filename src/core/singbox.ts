import type { Issue, Proxy } from './types'
import { compact } from './uri'

/* sing-box outbound <-> Clash proxy 的双向映射（覆盖常见协议） */

const TYPE_TO_SB: Record<string, string> = {
  ss: 'shadowsocks',
  vmess: 'vmess',
  vless: 'vless',
  trojan: 'trojan',
  hysteria2: 'hysteria2',
  hysteria: 'hysteria',
  tuic: 'tuic',
  anytls: 'anytls',
  socks5: 'socks',
  http: 'http',
  ssh: 'ssh',
}
const SB_TO_TYPE = Object.fromEntries(Object.entries(TYPE_TO_SB).map(([a, b]) => [b, a]))

function sbTls(p: Proxy, sniKey: 'servername' | 'sni') {
  const enabled = p.tls || ['trojan', 'hysteria2', 'hysteria', 'tuic', 'anytls'].includes(p.type) || !!p['reality-opts']
  if (!enabled) return undefined
  const reality = p['reality-opts']
  return compact({
    enabled: true,
    server_name: p[sniKey] || p.servername || p.sni,
    insecure: p['skip-cert-verify'] || undefined,
    alpn: p.alpn,
    utls: p['client-fingerprint'] ? { enabled: true, fingerprint: p['client-fingerprint'] } : undefined,
    reality: reality ? compact({ enabled: true, public_key: reality['public-key'], short_id: reality['short-id'] }) : undefined,
  })
}

function sbTransport(p: Proxy) {
  switch (p.network) {
    case 'ws': {
      const o = p['ws-opts'] || {}
      if (o['v2ray-http-upgrade']) return compact({ type: 'httpupgrade', path: o.path, host: o.headers?.Host })
      return compact({ type: 'ws', path: o.path, headers: o.headers, max_early_data: o['max-early-data'], early_data_header_name: o['early-data-header-name'] })
    }
    case 'grpc':
      return { type: 'grpc', service_name: p['grpc-opts']?.['grpc-service-name'] ?? '' }
    case 'h2':
      return compact({ type: 'http', host: p['h2-opts']?.host, path: p['h2-opts']?.path })
    case 'http': {
      const o = p['http-opts'] || {}
      return compact({ type: 'http', method: o.method, path: Array.isArray(o.path) ? o.path[0] : o.path, host: o.headers?.Host })
    }
    default:
      return undefined
  }
}

export function proxyToOutbound(p: Proxy): Record<string, any> | null {
  const type = TYPE_TO_SB[p.type]
  if (!type) return null
  const base: Record<string, any> = { type, tag: p.name, server: p.server, server_port: p.port }
  switch (p.type) {
    case 'ss':
      Object.assign(base, { method: p.cipher, password: p.password })
      if (p.plugin === 'obfs') {
        const o = p['plugin-opts'] || {}
        base.plugin = 'obfs-local'
        base.plugin_opts = [`obfs=${o.mode}`, o.host && `obfs-host=${o.host}`].filter(Boolean).join(';')
      } else if (p.plugin === 'v2ray-plugin') {
        const o = p['plugin-opts'] || {}
        base.plugin = 'v2ray-plugin'
        base.plugin_opts = [`mode=${o.mode || 'websocket'}`, o.host && `host=${o.host}`, o.path && `path=${o.path}`, o.tls && 'tls'].filter(Boolean).join(';')
      }
      if (p['udp-over-tcp']) base.udp_over_tcp = true
      break
    case 'vmess':
      Object.assign(base, { uuid: p.uuid, security: p.cipher || 'auto', alter_id: p.alterId || 0, tls: sbTls(p, 'servername'), transport: sbTransport(p) })
      break
    case 'vless':
      Object.assign(base, { uuid: p.uuid, flow: p.flow, tls: sbTls(p, 'servername'), transport: sbTransport(p) })
      break
    case 'trojan':
      Object.assign(base, { password: p.password, tls: sbTls(p, 'sni'), transport: sbTransport(p) })
      break
    case 'hysteria2':
      Object.assign(base, {
        password: p.password,
        obfs: p.obfs ? { type: p.obfs, password: p['obfs-password'] } : undefined,
        server_ports: p.ports ? String(p.ports).split(',').map((s) => s.replace('-', ':')) : undefined,
        up_mbps: p.up ? parseInt(p.up) : undefined,
        down_mbps: p.down ? parseInt(p.down) : undefined,
        tls: sbTls(p, 'sni'),
      })
      break
    case 'hysteria':
      Object.assign(base, {
        auth_str: p['auth-str'],
        obfs: p.obfs,
        up_mbps: p.up ? parseInt(p.up) : undefined,
        down_mbps: p.down ? parseInt(p.down) : undefined,
        tls: sbTls(p, 'sni'),
      })
      break
    case 'tuic':
      Object.assign(base, {
        uuid: p.uuid,
        password: p.password,
        congestion_control: p['congestion-controller'],
        udp_relay_mode: p['udp-relay-mode'],
        tls: sbTls(p, 'sni'),
      })
      break
    case 'anytls':
      Object.assign(base, { password: p.password, tls: sbTls(p, 'sni') })
      break
    case 'socks5':
      Object.assign(base, { version: '5', username: p.username, password: p.password })
      break
    case 'http':
      Object.assign(base, { username: p.username, password: p.password, tls: p.tls ? sbTls(p, 'sni') : undefined })
      break
    case 'ssh':
      Object.assign(base, { user: p.username, password: p.password, private_key: p['private-key'] })
      break
  }
  return compact(base)
}

function fromTls(p: Proxy, tls: any, sniKey: 'servername' | 'sni') {
  if (!tls?.enabled) return
  if (p.type === 'vmess' || p.type === 'vless') p.tls = true
  if (p.type === 'http') p.tls = true
  if (tls.server_name) p[sniKey] = tls.server_name
  if (tls.insecure) p['skip-cert-verify'] = true
  if (tls.alpn) p.alpn = Array.isArray(tls.alpn) ? tls.alpn : [tls.alpn]
  if (tls.utls?.fingerprint) p['client-fingerprint'] = tls.utls.fingerprint
  if (tls.reality?.enabled) {
    p['reality-opts'] = compact({ 'public-key': tls.reality.public_key, 'short-id': tls.reality.short_id })
  }
}

function fromTransport(p: Proxy, t: any) {
  if (!t?.type) return
  if (t.type === 'ws') {
    p.network = 'ws'
    p['ws-opts'] = compact({ path: t.path, headers: t.headers, 'max-early-data': t.max_early_data, 'early-data-header-name': t.early_data_header_name })
  } else if (t.type === 'httpupgrade') {
    p.network = 'ws'
    p['ws-opts'] = compact({ path: t.path, headers: t.host ? { Host: t.host } : undefined, 'v2ray-http-upgrade': true })
  } else if (t.type === 'grpc') {
    p.network = 'grpc'
    p['grpc-opts'] = { 'grpc-service-name': t.service_name ?? '' }
  } else if (t.type === 'http') {
    p.network = 'h2'
    p['h2-opts'] = compact({ host: t.host, path: t.path })
  }
}

export function outboundToProxy(o: any): Proxy | null {
  const type = SB_TO_TYPE[o?.type]
  if (!type || !o.server) return null
  const p: Proxy = { name: String(o.tag ?? `${o.server}:${o.server_port}`), type, server: o.server, port: Number(o.server_port) }
  switch (type) {
    case 'ss':
      Object.assign(p, { cipher: o.method, password: o.password, udp: true })
      if (o.plugin === 'obfs-local' && o.plugin_opts) {
        const kv = Object.fromEntries(String(o.plugin_opts).split(';').map((s: string) => s.split('=')))
        p.plugin = 'obfs'
        p['plugin-opts'] = compact({ mode: kv.obfs, host: kv['obfs-host'] })
      }
      break
    case 'vmess':
      Object.assign(p, { uuid: o.uuid, alterId: o.alter_id || 0, cipher: o.security || 'auto', udp: true })
      fromTls(p, o.tls, 'servername')
      fromTransport(p, o.transport)
      break
    case 'vless':
      Object.assign(p, { uuid: o.uuid, flow: o.flow, udp: true })
      fromTls(p, o.tls, 'servername')
      fromTransport(p, o.transport)
      break
    case 'trojan':
      Object.assign(p, { password: o.password, udp: true })
      fromTls(p, o.tls, 'sni')
      fromTransport(p, o.transport)
      break
    case 'hysteria2':
      Object.assign(p, {
        password: o.password,
        obfs: o.obfs?.type,
        'obfs-password': o.obfs?.password,
        ports: Array.isArray(o.server_ports) ? o.server_ports.map((s: string) => s.replace(':', '-')).join(',') : undefined,
        up: o.up_mbps ? `${o.up_mbps} Mbps` : undefined,
        down: o.down_mbps ? `${o.down_mbps} Mbps` : undefined,
      })
      fromTls(p, o.tls, 'sni')
      break
    case 'hysteria':
      Object.assign(p, { 'auth-str': o.auth_str, obfs: o.obfs, up: o.up_mbps ? `${o.up_mbps}` : undefined, down: o.down_mbps ? `${o.down_mbps}` : undefined })
      fromTls(p, o.tls, 'sni')
      break
    case 'tuic':
      Object.assign(p, { uuid: o.uuid, password: o.password, 'congestion-controller': o.congestion_control, 'udp-relay-mode': o.udp_relay_mode, udp: true })
      fromTls(p, o.tls, 'sni')
      break
    case 'anytls':
      Object.assign(p, { password: o.password, udp: true })
      fromTls(p, o.tls, 'sni')
      break
    case 'socks5':
      Object.assign(p, { username: o.username, password: o.password, udp: true })
      break
    case 'http':
      Object.assign(p, { username: o.username, password: o.password })
      fromTls(p, o.tls, 'sni')
      break
    case 'ssh':
      Object.assign(p, { username: o.user, password: o.password, 'private-key': o.private_key })
      break
  }
  return compact(p)
}

export function parseSingBox(json: any, issues: Issue[]): Proxy[] {
  const list: any[] = Array.isArray(json) ? json : json?.outbounds ?? []
  const out: Proxy[] = []
  for (const o of list) {
    if (['direct', 'block', 'dns', 'selector', 'urltest'].includes(o?.type)) continue
    const p = outboundToProxy(o)
    if (p) out.push(p)
    else issues.push({ code: 'issue.unsupportedOutbound', detail: `${o?.tag ?? '?'} (${o?.type})` })
  }
  return out
}

export interface SingBoxOptions {
  template: 'proxies' | 'basic' | 'full'
  groups: { proxy: string; auto: string }
  regionGroups: { name: string; proxies: string[] }[]
  mixedPort: number
  testUrl: string
  interval: number
}

export function buildSingBox(proxies: Proxy[], opts: SingBoxOptions, issues: Issue[]): string {
  const outbounds: any[] = []
  for (const p of proxies) {
    const o = proxyToOutbound(p)
    if (o) outbounds.push(o)
    else issues.push({ code: 'issue.cannotEmit', detail: `${p.name} (${p.type})` })
  }
  if (opts.template === 'proxies') return JSON.stringify({ outbounds }, null, 2)
  const tags = outbounds.map((o) => o.tag)
  const valid = new Set(tags)
  const regionOutbounds =
    opts.template === 'full'
      ? opts.regionGroups
          .map((g) => ({ ...g, proxies: g.proxies.filter((n) => valid.has(n)) }))
          .filter((g) => g.proxies.length)
          .map((g) => ({ type: 'urltest', tag: g.name, outbounds: g.proxies, url: opts.testUrl, interval: `${opts.interval}s` }))
      : []
  const config = {
    log: { level: 'info', timestamp: true },
    inbounds: [{ type: 'mixed', tag: 'mixed-in', listen: '127.0.0.1', listen_port: opts.mixedPort }],
    outbounds: [
      { type: 'selector', tag: opts.groups.proxy, outbounds: [opts.groups.auto, ...regionOutbounds.map((r) => r.tag), ...tags, 'direct'], default: opts.groups.auto },
      { type: 'urltest', tag: opts.groups.auto, outbounds: tags.length ? tags : ['direct'], url: opts.testUrl, interval: `${opts.interval}s` },
      ...regionOutbounds,
      ...outbounds,
      { type: 'direct', tag: 'direct' },
    ],
    route: {
      rules: [{ action: 'sniff' }, { protocol: 'dns', action: 'hijack-dns' }, { ip_is_private: true, outbound: 'direct' }],
      final: opts.groups.proxy,
      auto_detect_interface: true,
    },
  }
  return JSON.stringify(config, null, 2)
}
