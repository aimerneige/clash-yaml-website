import { encodeBase64 } from '@/core/base64'

// 示例数据：全部使用文档保留地址与 example.com，不含任何真实服务器
const vmess = encodeBase64(
  JSON.stringify({ v: '2', ps: '🇯🇵 日本 东京 01', add: 'jp1.example.com', port: '443', id: '3f1c8a2e-6b7d-4e9a-9c1b-2d5e7f8a9b0c', aid: '0', scy: 'auto', net: 'ws', host: 'jp1.example.com', path: '/ray', tls: 'tls', sni: 'jp1.example.com' }),
)

export const SAMPLE = [
  'ss://' + encodeBase64('2022-blake3-aes-128-gcm:c2FtcGxlLXBhc3N3b3JkLTE2', true) + '@203.0.113.10:8388#%E9%A6%99%E6%B8%AF%2001',
  'ss://' + encodeBase64('aes-256-gcm:sample-password', true) + '@203.0.113.11:8388#Hong%20Kong%2002',
  'vmess://' + vmess,
  'vless://5a6b7c8d-1e2f-4a3b-9c4d-5e6f7a8b9c0d@sg1.example.com:443?encryption=none&flow=xtls-rprx-vision&security=reality&sni=www.example.org&fp=chrome&pbk=SamplePublicKey_0123456789abcdefghijk&sid=6ba85179&type=tcp#Singapore%2001',
  'trojan://sample-trojan-password@us1.example.com:443?sni=us1.example.com&type=ws&host=us1.example.com&path=%2Ftrojan#%E7%BE%8E%E5%9B%BD%20%E6%B4%9B%E6%9D%89%E7%9F%B6',
  'hysteria2://sample-hy2-auth@tw1.example.com:443/?sni=tw1.example.com&insecure=1&obfs=salamander&obfs-password=sample-obfs#%E5%8F%B0%E6%B9%BE%2001',
  'tuic://8c9d0e1f-2a3b-4c5d-8e6f-7a8b9c0d1e2f:sample-tuic@kr1.example.com:443?congestion_control=bbr&alpn=h3&sni=kr1.example.com#Korea%20Seoul',
  'anytls://sample-anytls@de1.example.com:443?sni=de1.example.com#Germany%20Frankfurt',
  'ss://' + encodeBase64('aes-128-gcm:x', true) + '@198.51.100.1:1#%E5%89%A9%E4%BD%99%E6%B5%81%E9%87%8F%EF%BC%9A100GB',
].join('\n')

export const SAMPLE_CONFIG = `mixed-port: 7890
allow-lan: false
mode: rule
secret: my-controller-secret
dns:
  enable: true
  enhanced-mode: fake-ip
  nameserver:
    - https://dns.nextdns.io/a1b2c3
    - https://dns.alidns.com/dns-query
proxies:
  - {name: 🇭🇰 香港 01, type: vless, server: hk1.example.com, port: 443, uuid: 5a6b7c8d-1e2f-4a3b-9c4d-5e6f7a8b9c0d, network: tcp, tls: true, udp: true, flow: xtls-rprx-vision, servername: www.example.org, reality-opts: {public-key: SamplePublicKey_0123456789abcdefghijk, short-id: 6ba85179}, client-fingerprint: chrome}
  - {name: 🇯🇵 日本 01, type: ss, server: 203.0.113.20, port: 8388, cipher: aes-256-gcm, password: my-ss-password, udp: true}
  - {name: 🇺🇸 美国 01, type: trojan, server: us1.example.com, port: 443, password: my-trojan-password, sni: us1.example.com, network: ws, ws-opts: {path: /trojan, headers: {Host: us1.example.com}}}
proxy-groups:
  - {name: 🚀 节点选择, type: select, proxies: [♻️ 自动选择, 🇭🇰 香港 01, 🇯🇵 日本 01, 🇺🇸 美国 01]}
  - {name: ♻️ 自动选择, type: url-test, proxies: [🇭🇰 香港 01, 🇯🇵 日本 01, 🇺🇸 美国 01], url: https://www.gstatic.com/generate_204, interval: 300}
proxy-providers:
  airport:
    type: http
    url: https://sub.example.com/api/v1/client/subscribe?token=0123456789abcdef
    path: ./providers/airport.yaml
    interval: 86400
rules:
  - DOMAIN-SUFFIX,openai.com,🇺🇸 美国 01
  - GEOIP,CN,DIRECT
  - MATCH,🚀 节点选择
`
