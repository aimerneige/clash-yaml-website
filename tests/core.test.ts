import { describe, expect, it } from 'vitest'
import { load } from 'js-yaml'
import { parseInput } from '../src/core/parse'
import { emitProxyLink, parseProxyLink } from '../src/core/uri'
import { encodeBase64 } from '../src/core/base64'
import { detectRegion } from '../src/core/region'
import { processProxies, DEFAULT_EXCLUDE, applyNameTemplate, isInsecure } from '../src/core/process'
import { render } from '../src/core/output'
import { sanitizeConfig, restoreText } from '../src/core/sanitize'
import { dumpClashConfig } from '../src/core/clash'

const links = [
  'ss://' + encodeBase64('aes-256-gcm:pass@word', true) + '@1.2.3.4:8388#%F0%9F%87%AD%F0%9F%87%B0%20HK%2001',
  'vmess://' + encodeBase64(JSON.stringify({ v: '2', ps: '日本 东京', add: 'jp.example.com', port: '443', id: '11111111-2222-3333-4444-555555555555', aid: '0', net: 'ws', host: 'cdn.example.com', path: '/ray', tls: 'tls', sni: 'cdn.example.com' })),
  'vless://11111111-2222-3333-4444-555555555555@sg.example.com:443?encryption=none&security=reality&sni=www.apple.com&fp=chrome&pbk=PUBKEY&sid=abcd&type=grpc&serviceName=gun&flow=xtls-rprx-vision#Singapore%2001',
  'trojan://secret%40x@us.example.com:443?sni=us.example.com&type=ws&path=%2Fws&host=us.example.com#US-LA',
  'hysteria2://authpw@[2001:db8::1]:443/?sni=hy.example.com&insecure=1&obfs=salamander&obfs-password=op#Taiwan',
  'tuic://uuid-1:pw@tu.example.com:443?congestion_control=bbr&alpn=h3&sni=tu.example.com#KR%20Seoul',
  'anytls://pw@any.example.com:443?sni=any.example.com#Germany',
  'socks5://user:pass@5.6.7.8:1080#socks',
]

describe('uri', () => {
  it('parses all common links', () => {
    const r = parseInput(links.join('\n'))
    expect(r.format).toBe('uri')
    expect(r.issues).toEqual([])
    expect(r.proxies).toHaveLength(links.length)
    const [ss, vm, vl, tr, hy] = r.proxies
    expect(ss).toMatchObject({ type: 'ss', cipher: 'aes-256-gcm', password: 'pass@word', server: '1.2.3.4', port: 8388 })
    expect(vm).toMatchObject({ type: 'vmess', network: 'ws', tls: true, servername: 'cdn.example.com' })
    expect(vm['ws-opts']).toEqual({ path: '/ray', headers: { Host: 'cdn.example.com' } })
    expect(vl['reality-opts']).toEqual({ 'public-key': 'PUBKEY', 'short-id': 'abcd' })
    expect(vl['grpc-opts']).toEqual({ 'grpc-service-name': 'gun' })
    expect(tr.password).toBe('secret@x')
    expect(hy).toMatchObject({ server: '2001:db8::1', 'obfs-password': 'op', 'skip-cert-verify': true })
  })

  it('round-trips through emit', () => {
    for (const l of links) {
      const p = parseProxyLink(l)
      const again = parseProxyLink(emitProxyLink(p)!)
      expect(again).toEqual(p)
    }
  })

  it('detects base64 subscriptions', () => {
    const r = parseInput(encodeBase64(links.join('\n')))
    expect(r.format).toBe('base64')
    expect(r.proxies).toHaveLength(links.length)
  })
})

describe('region', () => {
  it.each([
    ['🇭🇰 HK 01', 'HK'],
    ['香港 IEPL', 'HK'],
    ['Japan Tokyo', 'JP'],
    ['US-LA', 'US'],
    ['美国 洛杉矶', 'US'],
    ['新加坡', 'SG'],
    ['Singapore 01', 'SG'],
    ['UK London', 'GB'],
    ['随便', null],
  ])('%s -> %s', (name, code) => expect(detectRegion(name)).toBe(code))
})

describe('process + render', () => {
  const base = { include: '', exclude: DEFAULT_EXCLUDE, types: [], renames: [], emoji: 'add' as const, dedupe: true, sort: 'region' as const, udp: 'keep' as const, insecure: 'keep' as const, tfo: false }
  const labels = { proxy: 'Proxy', auto: 'Auto', fallback: 'Fallback', final: 'Final', ai: 'AI', streaming: 'Streaming', telegram: 'Telegram', google: 'Google', microsoft: 'Microsoft', apple: 'Apple', ads: 'Ads', direct: 'Direct' }

  it('filters, dedupes, adds flags and renders clash', () => {
    const r = parseInput([...links, links[0], 'ss://' + encodeBase64('aes-128-gcm:x', true) + '@9.9.9.9:1#剩余流量 10G'].join('\n'))
    const list = processProxies(r.proxies.map((p) => ({ proxy: p, originalName: p.name, region: null })), base)
    expect(list).toHaveLength(links.length)
    expect(list.find((x) => x.region === 'JP')!.proxy.name).toBe('🇯🇵 日本 东京')
    const out = render(list.map((x) => x.proxy), 'clash', {
      template: 'full', labels, regionGroups: [{ name: 'JP', proxies: ['🇯🇵 日本 东京'] }], mixedPort: 7890, allowLan: false, ipv6: false, dns: true, testUrl: 'https://www.gstatic.com/generate_204', interval: 300,
    })
    const cfg: any = load(out.text)
    expect(cfg.proxies).toHaveLength(links.length)
    expect(cfg['proxy-groups'].map((g: any) => g.name)).toContain('JP')
    expect(cfg.rules.at(-1)).toBe('MATCH,Final')
    // 节点使用 flow 风格单行
    expect(out.text).toMatch(/^ {2}- \{name: /m)
  })

  it('name template', () => {
    const r = parseInput(links.join('\n'))
    const list = processProxies(r.proxies.map((p) => ({ proxy: p, originalName: p.name, region: null, source: 'A' })), { ...base, emoji: 'keep' })
    const named = applyNameTemplate(list, '{flag} {region} {index} [{source}]', { lang: 'zh-CN' })
    expect(named.map((x) => x.proxy.name)).toContain('🇭🇰 香港 01 [A]')
  })

  it('dumps tricky names safely', () => {
    const txt = dumpClashConfig({ proxies: [{ name: 'a, {b}: c #d', type: 'ss', server: 'x', port: 1, password: '0123' }] })
    expect((load(txt) as any).proxies[0]).toMatchObject({ name: 'a, {b}: c #d', password: '0123' })
  })

  it('renders sing-box and parses it back', () => {
    const r = parseInput(links.join('\n'))
    const out = render(r.proxies, 'singbox', {
      template: 'basic', labels, regionGroups: [], mixedPort: 7890, allowLan: false, ipv6: false, dns: false, testUrl: 'x', interval: 300,
    })
    const back = parseInput(out.text)
    expect(back.format).toBe('singbox')
    expect(back.proxies).toHaveLength(links.length)
  })
})

describe('sanitize', () => {
  const cfg = {
    secret: 'mysecret',
    dns: { nameserver: ['https://dns.nextdns.io/abc123', 'https://dns.alidns.com/dns-query'] },
    proxies: [
      { name: '香港 01', type: 'vless', server: 'hk.real.com', port: 443, uuid: '11111111-2222-3333-4444-555555555555', servername: 'hk.real.com', 'reality-opts': { 'public-key': 'PK', 'short-id': 'S' } },
      { name: 'JP', type: 'ss', server: '1.2.3.4', port: 8388, cipher: 'aes-256-gcm', password: 'p@ss' },
    ],
    'proxy-groups': [{ name: 'Proxy', type: 'select', proxies: ['香港 01', 'JP'] }],
    'proxy-providers': { a: { type: 'http', url: 'https://sub.real.com/api?token=xyz', path: './a.yaml' } },
    rules: ['DOMAIN,google.com,香港 01', 'MATCH,Proxy'],
  }
  const opts = { credentials: true, servers: true, hostnames: true, ports: false, publicKeys: true, names: 'region' as const, urls: true, secrets: true, dns: true }

  it('masks everything sensitive and keeps relations', () => {
    const r = sanitizeConfig(cfg, opts, 'en')
    const txt = JSON.stringify(r.config)
    for (const s of ['hk.real.com', '1.2.3.4', 'p@ss', '11111111-2222', 'mysecret', 'token=xyz', 'abc123', 'PK']) expect(txt).not.toContain(s)
    const hk = r.config.proxies[0]
    expect(hk.server).toBe(hk.servername)
    expect(r.config['proxy-groups'][0].proxies[0]).toBe(hk.name)
    expect(r.config.rules[0]).toBe(`DOMAIN,google.com,${hk.name}`)
    expect(r.config.dns.nameserver[1]).toBe('https://dns.alidns.com/dns-query')
    expect(r.config.proxies[1].port).toBe(8388)
  })

  it('restores masked text', () => {
    const r = sanitizeConfig(cfg, { ...opts, ports: true }, 'en')
    const yaml = dumpClashConfig(r.config)
    const back = restoreText(yaml, r.entries)
    const parsed: any = load(back.text)
    expect(parsed.proxies[1]).toMatchObject({ server: '1.2.3.4', password: 'p@ss', port: 8388 })
    expect(parsed['proxy-providers'].a.url).toBe('https://sub.real.com/api?token=xyz')
    expect(parsed.proxies[0].name).toBe('香港 01')
  })
})

describe('insecure nodes', () => {
  const base = { include: '', exclude: '', types: [], renames: [], emoji: 'keep' as const, dedupe: false, sort: 'none' as const, udp: 'keep' as const, tfo: false }
  const mk = () =>
    [
      { name: 'a', type: 'trojan', server: 'a.com', port: 443, password: 'x', 'skip-cert-verify': true },
      { name: 'b', type: 'ss', server: 'b.com', port: 1, cipher: 'aes-128-gcm', password: 'x', plugin: 'v2ray-plugin', 'plugin-opts': { mode: 'websocket', tls: true, 'skip-cert-verify': true } },
      { name: 'c', type: 'vless', server: 'c.com', port: 443, uuid: 'u', tls: true },
    ].map((p) => ({ proxy: p, originalName: p.name, region: null }))

  it('detects', () => {
    expect(mk().filter((x) => isInsecure(x.proxy)).map((x) => x.proxy.name)).toEqual(['a', 'b'])
  })
  it('removes', () => {
    expect(processProxies(mk(), { ...base, insecure: 'remove' }).map((x) => x.proxy.name)).toEqual(['c'])
  })
  it('enforces verification without mutating input', () => {
    const input = mk()
    const out = processProxies(input, { ...base, insecure: 'verify' })
    expect(out).toHaveLength(3)
    expect(out.some((x) => isInsecure(x.proxy))).toBe(false)
    expect(input[0].proxy['skip-cert-verify']).toBe(true)
  })
})
