import { load } from 'js-yaml'
import type { Issue, ParseResult, Proxy } from './types'
import { tryDecodeBase64 } from './base64'
import { isProxyLink, parseLinks } from './uri'
import { parseSingBox } from './singbox'

const LOOPBACK_HOST_RE = /^(0\.0\.0\.[01]|127\.\d+\.\d+\.\d+|::1?|localhost)$/i

/** 提取 Clash hosts 中的精确域名映射（忽略本地回环与广告屏蔽 0.0.0.0，支持多跳别名链） */
export function resolveHostsMap(hosts: unknown): Map<string, string> {
  const raw = new Map<string, string>()
  if (!hosts || typeof hosts !== 'object' || Array.isArray(hosts)) return raw
  for (const [k, v] of Object.entries(hosts as Record<string, unknown>)) {
    const key = k.trim().toLowerCase()
    if (!key || key.startsWith('*') || key.startsWith('+') || LOOPBACK_HOST_RE.test(key)) continue
    const target = Array.isArray(v) ? v.find((x) => typeof x === 'string' && x.trim()) : typeof v === 'string' ? v : ''
    const clean = String(target ?? '').trim()
    if (clean && !LOOPBACK_HOST_RE.test(clean)) raw.set(key, clean)
  }
  const out = new Map<string, string>()
  for (const [k, v] of raw) {
    let cur = v
    for (let depth = 0; depth < 5; depth++) {
      const next = raw.get(cur.toLowerCase())
      if (!next || next.toLowerCase() === k) break
      cur = next
    }
    out.set(k, cur)
  }
  return out
}

function isProxyObject(o: any): o is Proxy {
  return o && typeof o === 'object' && typeof o.type === 'string' && 'server' in o
}

function normalizeProxyList(list: any[], issues: Issue[]): Proxy[] {
  const out: Proxy[] = []
  list.forEach((p, i) => {
    if (!isProxyObject(p)) {
      issues.push({ code: 'issue.invalidProxy', detail: `#${i + 1}` })
      return
    }
    const port = Number(p.port)
    out.push({ ...p, name: String(p.name ?? `${p.server}:${port}`), server: String(p.server), port })
  })
  return out
}

function parseYamlLike(text: string): ParseResult | null {
  let doc: any
  try {
    doc = load(text)
  } catch (e) {
    if (/^\s*(proxies|proxy-groups|rules|mixed-port|port)\s*:/m.test(text)) {
      return { format: 'clash', proxies: [], issues: [{ code: 'issue.yamlError', detail: (e as Error).message.split('\n')[0] }] }
    }
    return null
  }
  if (!doc || typeof doc !== 'object') return null
  const issues: Issue[] = []
  if (Array.isArray(doc)) {
    if (doc.length && doc.every(isProxyObject)) return { format: 'clash', proxies: normalizeProxyList(doc, issues), issues }
    return null
  }
  if (Array.isArray(doc.outbounds) || (Array.isArray(doc.endpoints) && !doc.proxies)) {
    return { format: 'singbox', proxies: parseSingBox(doc, issues), config: doc, issues }
  }
  if ('proxies' in doc || 'proxy-groups' in doc || 'proxy-providers' in doc) {
    const proxies = Array.isArray(doc.proxies) ? normalizeProxyList(doc.proxies, issues) : []
    if (!proxies.length && doc['proxy-providers']) issues.push({ code: 'issue.providersOnly' })
    return { format: 'clash', proxies, config: doc, issues }
  }
  return null
}

/** 自动识别输入格式：Clash YAML / sing-box JSON / 链接列表 / Base64 订阅 */
export function parseInput(input: string, depth = 0): ParseResult {
  const text = input.replace(/^﻿/, '').trim()
  if (!text) return { format: 'empty', proxies: [], issues: [] }

  const lines = text.split(/\r?\n/).filter((l) => l.trim())
  const linkLines = lines.filter((l) => /^[a-z0-9]+:\/\//i.test(l.trim()))
  if (linkLines.length && linkLines.length >= lines.length / 2) {
    const issues: Issue[] = []
    const proxies = parseLinks(text, issues)
    return { format: 'uri', proxies, issues }
  }

  const yaml = parseYamlLike(text)
  if (yaml) return yaml

  if (depth < 2) {
    const decoded = tryDecodeBase64(text)
    if (decoded && (/:\/\//.test(decoded) || /proxies\s*:/.test(decoded))) {
      const inner = parseInput(decoded, depth + 1)
      if (inner.proxies.length) return { ...inner, format: inner.format === 'uri' ? 'base64' : inner.format }
    }
  }

  if (isProxyLink(text)) {
    const issues: Issue[] = []
    return { format: 'uri', proxies: parseLinks(text, issues), issues }
  }
  return { format: 'unknown', proxies: [], issues: [{ code: 'issue.unknownFormat' }] }
}
