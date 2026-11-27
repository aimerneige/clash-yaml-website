/* 完整分流模板的规则分类（可排序 / 开关），以及自定义规则的可视化编辑辅助函数 */

import { load } from 'js-yaml'
import type { ClashTemplate, GroupLabels } from './clash'

export type RuleCategoryId =
  | 'custom'
  | 'ads'
  | 'ai'
  | 'streaming'
  | 'bahamut'
  | 'telegram'
  | 'google'
  | 'github'
  | 'microsoft'
  | 'apple'
  | 'games'
  | 'global'
  | 'cn'

export interface RuleSetting {
  id: RuleCategoryId
  enabled: boolean
}

interface CategoryDef {
  /** 域名类规则（先于所有 IP 规则匹配，避免过早触发 DNS 解析） */
  domain: (L: GroupLabels) => string[]
  /** IP 类规则（统一放在域名规则之后，按同样的顺序排列） */
  ip?: (L: GroupLabels) => string[]
  /** 该分类专属的策略组（关闭分类时一并移除） */
  group?: keyof GroupLabels
}

const STREAMING = ['youtube', 'netflix', 'disney', 'hbo', 'primevideo', 'spotify', 'tiktok']

export const RULE_CATEGORIES: Record<Exclude<RuleCategoryId, 'custom'>, CategoryDef> = {
  ads: { domain: (L) => [`GEOSITE,category-ads-all,${L.ads}`], group: 'ads' },
  ai: { domain: (L) => [`GEOSITE,category-ai-!cn,${L.ai}`], group: 'ai' },
  streaming: {
    domain: (L) => STREAMING.map((x) => `GEOSITE,${x},${L.streaming}`),
    ip: (L) => [`GEOIP,netflix,${L.streaming},no-resolve`],
    group: 'streaming',
  },
  bahamut: { domain: (L) => [`GEOSITE,bahamut,${L.bahamut}`], group: 'bahamut' },
  telegram: { domain: (L) => [`GEOSITE,telegram,${L.telegram}`], ip: (L) => [`GEOIP,telegram,${L.telegram},no-resolve`], group: 'telegram' },
  google: { domain: (L) => [`GEOSITE,google,${L.google}`], ip: (L) => [`GEOIP,google,${L.google},no-resolve`], group: 'google' },
  github: { domain: (L) => [`GEOSITE,github,${L.proxy}`] },
  microsoft: { domain: (L) => ['GEOSITE,microsoft@cn,DIRECT', `GEOSITE,microsoft,${L.microsoft}`], group: 'microsoft' },
  apple: { domain: (L) => ['GEOSITE,apple-cn,DIRECT', `GEOSITE,apple,${L.apple}`], group: 'apple' },
  games: {
    domain: (L) => ['GEOSITE,steam@cn,DIRECT', 'GEOSITE,category-games@cn,DIRECT', `GEOSITE,category-games,${L.games}`],
    group: 'games',
  },
  global: { domain: (L) => [`GEOSITE,geolocation-!cn,${L.proxy}`] },
  cn: { domain: () => ['GEOSITE,cn,DIRECT'], ip: () => ['GEOIP,CN,DIRECT,no-resolve'] },
}

export const DEFAULT_RULE_ORDER: RuleCategoryId[] = [
  'custom', 'ads', 'ai', 'streaming', 'bahamut', 'telegram', 'google', 'github', 'microsoft', 'apple', 'games', 'global', 'cn',
]

export function defaultRuleSettings(): RuleSetting[] {
  return DEFAULT_RULE_ORDER.map((id) => ({ id, enabled: true }))
}

/** 清理保存的设置：丢弃未知 / 重复项，补上新增的分类（插到默认顺序里它前一项的后面） */
export function normalizeRuleSettings(list: RuleSetting[] | undefined): RuleSetting[] {
  if (!Array.isArray(list) || !list.length) return defaultRuleSettings()
  const out: RuleSetting[] = []
  const seen = new Set<string>()
  for (const x of list) {
    if (!x || !DEFAULT_RULE_ORDER.includes(x.id) || seen.has(x.id)) continue
    seen.add(x.id)
    out.push({ id: x.id, enabled: x.id === 'custom' ? true : x.enabled !== false })
  }
  DEFAULT_RULE_ORDER.forEach((id, i) => {
    if (seen.has(id)) return
    const prev = DEFAULT_RULE_ORDER.slice(0, i).reverse().find((p) => seen.has(p))
    const at = prev ? out.findIndex((x) => x.id === prev) + 1 : 0
    out.splice(at, 0, { id, enabled: true })
    seen.add(id)
  })
  return out
}

/** 按顺序生成完整分流的规则：先全部域名规则，再全部 IP 规则 */
export function buildCategoryRules(settings: RuleSetting[], L: GroupLabels, custom: string[]): { rules: string[]; groups: Set<keyof GroupLabels> } {
  const domain: string[] = []
  const ip: string[] = []
  const groups = new Set<keyof GroupLabels>()
  for (const s of normalizeRuleSettings(settings)) {
    if (s.id === 'custom') {
      domain.push(...custom)
      continue
    }
    if (!s.enabled) continue
    const def = RULE_CATEGORIES[s.id]
    domain.push(...def.domain(L))
    if (def.ip) ip.push(...def.ip(L))
    if (def.group) groups.add(def.group)
  }
  return { rules: [...domain, ...ip], groups }
}

/* ---------------- 自定义规则：可视化编辑 ---------------- */

/** 可视化编辑器支持的匹配方式；auto 会根据输入自动判断域名 / IP */
export type RuleKind =
  | 'auto'
  | 'DOMAIN-SUFFIX'
  | 'DOMAIN'
  | 'DOMAIN-KEYWORD'
  | 'IP-CIDR'
  | 'DST-PORT'
  | 'PROCESS-NAME'
  | 'GEOSITE'
  | 'GEOIP'

export const RULE_KINDS: RuleKind[] = ['auto', 'DOMAIN-SUFFIX', 'DOMAIN', 'DOMAIN-KEYWORD', 'IP-CIDR', 'DST-PORT', 'PROCESS-NAME', 'GEOSITE', 'GEOIP']

const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/
const DOMAIN_RE = /^(\*\.|\+\.)?([a-z0-9_]([a-z0-9_-]*[a-z0-9_])?\.)*[a-z0-9_]([a-z0-9_-]*[a-z0-9_])?$/

function isIPv6(s: string) {
  if (!s.includes(':') || !/^[0-9a-f:.]+$/i.test(s)) return false
  const dbl = s.split('::').length - 1
  if (dbl > 1) return false
  const parts = s.split(':').filter((x) => x !== '')
  return parts.length <= 8 && parts.every((p) => /^[0-9a-f]{1,4}$/i.test(p) || IPV4.test(p))
}

/** 把用户输入的网址 / 域名整理成纯域名：去掉协议、路径、端口、www 以外的前缀点 */
export function cleanDomain(input: string): string {
  let s = input.trim().toLowerCase()
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
  s = s.replace(/^[^@/]*@/, '')
  s = s.replace(/[/?#].*$/, '')
  s = s.replace(/:\d+$/, '')
  s = s.replace(/^\.+/, '').replace(/\.+$/, '')
  return s
}

export type BuildError = 'empty' | 'badDomain' | 'badIp' | 'badPort' | 'badValue'

/** 根据匹配方式和值生成一条规则，失败时返回错误码 */
export function makeRule(kind: RuleKind, raw: string, target: string): { rule: string } | { error: BuildError } {
  const value = raw.trim()
  if (!value) return { error: 'empty' }
  if (value.includes(',')) return { error: 'badValue' }
  let type: string = kind
  let v = value
  let extra = ''
  if (kind === 'auto') {
    const ipPart = value.split('/')[0]
    if (IPV4.test(ipPart) || isIPv6(ipPart.replace(/^\[|\]$/g, ''))) type = 'IP-CIDR'
    else type = 'DOMAIN-SUFFIX'
  }
  switch (type) {
    case 'DOMAIN-SUFFIX':
    case 'DOMAIN': {
      v = cleanDomain(value)
      // *.example.com / +.example.com 写法等同于后缀匹配
      if (/^[*+]\./.test(v)) {
        v = v.slice(2)
        type = 'DOMAIN-SUFFIX'
      }
      if (!v || !DOMAIN_RE.test(v)) return { error: 'badDomain' }
      break
    }
    case 'DOMAIN-KEYWORD':
      v = value.toLowerCase()
      if (/\s/.test(v)) return { error: 'badValue' }
      break
    case 'IP-CIDR': {
      const [addr0, mask, ...rest] = value.split('/')
      const addr = addr0.replace(/^\[|\]$/g, '')
      if (rest.length) return { error: 'badIp' }
      const v6 = !IPV4.test(addr)
      if (v6 && !isIPv6(addr)) return { error: 'badIp' }
      const max = v6 ? 128 : 32
      const m = mask === undefined ? max : Number(mask)
      if (!/^\d+$/.test(String(m)) || m < 0 || m > max) return { error: 'badIp' }
      type = v6 ? 'IP-CIDR6' : 'IP-CIDR'
      v = `${addr}/${m}`
      // 只匹配直接以 IP 访问的连接，不为了匹配规则去解析域名（更快，也不会泄露 DNS）
      extra = ',no-resolve'
      break
    }
    case 'DST-PORT': {
      const ok = value.split('-').length <= 2 && value.split('-').every((p) => /^\d+$/.test(p) && +p > 0 && +p < 65536)
      if (!ok) return { error: 'badPort' }
      break
    }
    case 'GEOSITE':
      v = value.toLowerCase()
      if (!/^[a-z0-9!@_-]+$/.test(v)) return { error: 'badValue' }
      break
    case 'GEOIP':
      v = value.toUpperCase()
      if (!/^[A-Z0-9_-]+$/.test(v)) return { error: 'badValue' }
      if (v !== 'LAN' && v !== 'PRIVATE') extra = ',no-resolve'
      break
    case 'PROCESS-NAME':
      break
  }
  return { rule: `${type},${v},${target}${extra}` }
}

/** 一次输入多个值：按换行、空格、中英文逗号、分号分隔 */
export function splitValues(text: string): string[] {
  return text.split(/[\s,，;；、]+/).map((x) => x.trim()).filter(Boolean)
}

/** 自定义规则文本中的一行 */
export interface RuleLine {
  /** 在原文本中的行号（从 0 开始） */
  index: number
  raw: string
  /** 规范化后的规则；注释、空行为 undefined */
  rule?: string
  invalid?: boolean
}

const RULE_RE = /^[A-Z][A-Z0-9-]*(?:,|$)/

/** 解析一行；返回 null 表示空行或注释 */
export function parseRuleLine(raw: string): { rule: string } | { invalid: true } | null {
  let line = raw.trim()
  if (!line || line.startsWith('#') || line.startsWith('//')) return null
  line = line.replace(/^-\s*/, '').replace(/^(['"])(.*)\1$/, '$2').trim()
  if (!line) return null
  const parts = line.split(',').map((x) => x.trim())
  const ok = RULE_RE.test(line) && (parts[0] === 'MATCH' ? parts.length >= 2 : parts.length >= 3)
  return ok ? { rule: parts.join(',') } : { invalid: true }
}

export function ruleLines(text: string): RuleLine[] {
  return (text ?? '').split(/\r?\n/).map((raw, index) => {
    const r = parseRuleLine(raw)
    if (!r) return { index, raw }
    if ('invalid' in r) return { index, raw, invalid: true }
    return { index, raw, rule: r.rule }
  })
}

function joinLines(lines: string[]) {
  return lines.join('\n')
}

/** 在末尾追加规则（跳过已存在的），返回新文本和实际新增数量 */
export function appendRules(text: string, rules: string[]): { text: string; added: number } {
  const existing = new Set(ruleLines(text).map((l) => l.rule).filter(Boolean))
  const fresh = rules.filter((r, i) => !existing.has(r) && rules.indexOf(r) === i)
  if (!fresh.length) return { text, added: 0 }
  const base = (text ?? '').replace(/\s+$/, '')
  return { text: (base ? base + '\n' : '') + fresh.join('\n'), added: fresh.length }
}

export function removeLine(text: string, index: number): string {
  const lines = (text ?? '').split(/\r?\n/)
  lines.splice(index, 1)
  return joinLines(lines)
}

export function replaceLine(text: string, index: number, value: string): string {
  const lines = (text ?? '').split(/\r?\n/)
  lines[index] = value
  return joinLines(lines)
}

/** 把第 from 行移动到第 to 行所在的位置（两者都是规则行的原始行号） */
export function moveLine(text: string, from: number, to: number): string {
  if (from === to) return text
  const lines = (text ?? '').split(/\r?\n/)
  const [item] = lines.splice(from, 1)
  lines.splice(to, 0, item)
  return joinLines(lines)
}

/** 拆分规则，供界面展示；逻辑规则（AND/OR/NOT）只给出类型和目标 */
export function splitRule(rule: string): { type: string; value: string; target: string; options: string[] } {
  const parts = rule.split(',')
  const type = parts[0]
  if (type === 'MATCH') return { type, value: '', target: parts[1] ?? '', options: parts.slice(2) }
  if (/^(AND|OR|NOT)$/.test(type)) {
    const m = /^[A-Z]+,(\(.*\))\s*,\s*([^,()]+)((?:,[^()]*)?)$/.exec(rule)
    if (m) return { type, value: m[1], target: m[2].trim(), options: m[3] ? m[3].slice(1).split(',') : [] }
    return { type, value: parts.slice(1).join(','), target: '', options: [] }
  }
  return { type, value: parts[1] ?? '', target: parts[2] ?? '', options: parts.slice(3) }
}

/* ---------------- 从原订阅提取特殊规则 ---------------- */

export interface ExtractedRule {
  raw: string
  rule: string
  category: 'top' | 'process'
  originalTarget: string
  mappedTarget: string
}

const SPECIAL_RULE_TYPES = new Set([
  'PROCESS-NAME', 'PROCESS-PATH', 'PROCESS-NAME-REGEX', 'PROCESS-PATH-REGEX',
  'DST-PORT', 'SRC-PORT', 'SRC-IP-CIDR', 'IN-PORT', 'IN-TYPE', 'NETWORK', 'UID', 'AND', 'OR', 'NOT',
])
const BULK_SKIP_TYPES = new Set(['MATCH', 'GEOSITE', 'GEOIP', 'RULE-SET', 'SUB-RULE'])
const PRIVATE_LAN_VALUES = new Set([
  '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16', '172.16.0.0/12', '192.168.0.0/16',
  '198.18.0.0/15', '198.18.0.0/16', '224.0.0.0/4', '240.0.0.0/4', '255.255.255.255/32', '::1/128', 'fc00::/7', 'fe80::/10', 'fd00::/8',
  'localhost', 'ip6-localhost', 'ip6-loopback', 'local', 'lan', 'internal', 'home.arpa', 'acl4.ssr',
])
const BUILTIN_TARGETS = new Set(['DIRECT', 'REJECT', 'REJECT-DROP', 'PASS', 'COMPATIBLE', 'GLOBAL'])
const BULK_RUN_THRESHOLD = 20

/** 把原订阅中的策略组名称映射为当前模板可用的策略组 */
export function mapRuleTarget(origTarget: string, labels: GroupLabels, knownPolicies?: string[]): string {
  const t = origTarget.trim()
  const known = knownPolicies?.length ? new Set([...BUILTIN_TARGETS, ...knownPolicies]) : null
  if (BUILTIN_TARGETS.has(t) || (known && known.has(t))) return t
  const fallback = !known || known.has(labels.proxy) ? labels.proxy : (knownPolicies!.find((p) => !BUILTIN_TARGETS.has(p)) ?? labels.proxy)
  const pick = (g: string) => (!known || known.has(g) ? g : fallback)

  if (/direct|直连|国内/i.test(t)) return 'DIRECT'
  if (/reject|adblock|hijack|ban|广告|拦截|屏蔽/i.test(t)) return 'REJECT'
  if (/\bai\b|openai|chatgpt|claude|gemini|copilot/i.test(t)) return pick(labels.ai)
  if (/bahamut|动画疯|巴哈/i.test(t)) return pick(labels.bahamut)
  if (/telegram|\btg\b|电报/i.test(t)) return pick(labels.telegram)
  if (/google|谷歌/i.test(t)) return pick(labels.google)
  if (/youtube|netflix|disney|hbo|prime\s*video|spotify|tiktok|bahamut|bilibili|mytv|emby|stream|media|video|流媒体|影视|番剧/i.test(t)) return pick(labels.streaming)
  if (/microsoft|微软|onedrive|bing/i.test(t)) return pick(labels.microsoft)
  if (/apple|苹果|icloud/i.test(t)) return pick(labels.apple)
  if (/steam|epic|xbox|playstation|nintendo|blizzard|riot|game|游戏/i.test(t)) return pick(labels.games)
  if (/final|match|漏网|兜底/i.test(t)) return pick(labels.final)
  return fallback
}

function rewriteRuleTarget(parsed: ReturnType<typeof splitRule>, rawRule: string, mappedTarget: string): string {
  if (/^(AND|OR|NOT)$/.test(parsed.type)) {
    return rawRule.replace(/\)\s*,\s*[^,()]+((?:,[^()]*)?)$/, `),${mappedTarget}$1`)
  }
  const opts = [...parsed.options]
  if ((parsed.type === 'IP-CIDR' || parsed.type === 'IP-CIDR6') && !opts.includes('no-resolve')) opts.push('no-resolve')
  return [parsed.type, parsed.value, mappedTarget, ...opts].join(',')
}

/**
 * 从原订阅庞大的内联规则中筛出值得保留的特殊规则：
 * 1. top：在大段分类域名库之前的置顶特殊规则（如机场自建 DoH/API 直连、入口 IP 免回环、特定域名优先覆盖）
 * 2. process：GEOSITE/GEOIP 无法替代的客户端进程、端口与复合逻辑规则
 */
export function extractSpecialRules(rawRules: unknown[], labels: GroupLabels, knownPolicies?: string[]): ExtractedRule[] {
  if (!Array.isArray(rawRules) || !rawRules.length) return []
  const items = rawRules
    .filter((r): r is string => typeof r === 'string')
    .map((raw) => {
      const p = parseRuleLine(raw)
      if (!p || 'invalid' in p) return null
      return { raw: p.rule, parsed: splitRule(p.rule) }
    })
    .filter((x): x is NonNullable<typeof x> => !!x && !!x.parsed.target)

  const out: ExtractedRule[] = []
  const seen = new Set<string>()
  const push = (raw: string, parsed: ReturnType<typeof splitRule>, category: 'top' | 'process') => {
    if (PRIVATE_LAN_VALUES.has(parsed.value.toLowerCase())) return
    const mappedTarget = mapRuleTarget(parsed.target, labels, knownPolicies)
    const rule = rewriteRuleTarget(parsed, raw, mappedTarget)
    if (seen.has(rule)) return
    seen.add(rule)
    out.push({ raw, rule, category, originalTarget: parsed.target, mappedTarget })
  }

  // 1. 扫描开头的短规则段（遇到 >=20 条同目标的大段分类列表或 GEOSITE/GEOIP 即停止）
  let i = 0
  while (i < items.length) {
    const cur = items[i]
    if (BULK_SKIP_TYPES.has(cur.parsed.type)) break
    if (SPECIAL_RULE_TYPES.has(cur.parsed.type)) {
      i++
      continue
    }
    const target = cur.parsed.target
    const run: typeof items = []
    let j = i
    while (j < items.length) {
      const it = items[j]
      if (BULK_SKIP_TYPES.has(it.parsed.type)) break
      if (SPECIAL_RULE_TYPES.has(it.parsed.type)) {
        j++
        continue
      }
      if (it.parsed.target !== target) break
      run.push(it)
      j++
    }
    if (run.length >= BULK_RUN_THRESHOLD || run.some((x) => x.parsed.value.toLowerCase() === 'acl4.ssr')) break
    for (const r of run) push(r.raw, r.parsed, 'top')
    i = j
  }

  // 2. 提取全量进程、端口与逻辑规则
  for (const it of items) {
    if (SPECIAL_RULE_TYPES.has(it.parsed.type)) push(it.raw, it.parsed, 'process')
  }

  return out
}

/* ---------------- 本地自定义规则库（多规则集） ---------------- */

export interface RuleSet {
  id: string
  name: string
  text: string
  enabled: boolean
}

export interface MergeRuleSetsOptions {
  template: ClashTemplate
  labels: GroupLabels
  /** 所有语言包内置分组显示名 -> GroupLabels 键名的反查表，保证切换界面语言或模板后已存规则集仍生效 */
  builtinLabelMap?: Map<string, keyof GroupLabels>
  ruleSettings?: RuleSetting[]
  autoGroups?: boolean
  /** 保留原配置模式下的原始策略组名称列表 */
  originalPolicies?: string[]
}

/** 合并已启用的本地规则集与当前页面临时自定义规则（去重，并自适应当前模板与界面语言的内置策略组名） */
export function mergeRuleSets(sets: RuleSet[], inlineText: string, opts: MergeRuleSetsOptions): string {
  if (opts.template === 'proxies') return ''
  const activeGroups = new Set<keyof GroupLabels>(['proxy'])
  if (opts.autoGroups !== false) {
    activeGroups.add('auto')
    activeGroups.add('fallback')
  }
  if (opts.template === 'full') {
    activeGroups.add('final')
    const built = buildCategoryRules(normalizeRuleSettings(opts.ruleSettings), opts.labels, [])
    for (const g of built.groups) activeGroups.add(g)
  }

  const adaptTarget = (target: string): string => {
    const key = opts.builtinLabelMap?.get(target)
    if (!key) {
      if (opts.template === 'original' && opts.originalPolicies?.length) {
        return mapRuleTarget(target, opts.labels, opts.originalPolicies)
      }
      return target
    }
    if (opts.template === 'original') {
      return mapRuleTarget(opts.labels[key], opts.labels, opts.originalPolicies)
    }
    if (key === 'direct') return 'DIRECT'
    return activeGroups.has(key) ? opts.labels[key] : opts.labels.proxy
  }

  const out: string[] = []
  const seen = new Set<string>()

  for (const set of sets) {
    if (!set.enabled || !set.text.trim()) continue
    for (const l of ruleLines(set.text)) {
      if (!l.rule) continue
      const parsed = splitRule(l.rule)
      const nextTarget = parsed.target ? adaptTarget(parsed.target) : ''
      const finalRule = nextTarget && nextTarget !== parsed.target ? rewriteRuleTarget(parsed, l.rule, nextTarget) : l.rule
      if (!seen.has(finalRule)) {
        seen.add(finalRule)
        out.push(finalRule)
      }
    }
  }

  // 页面内手写的临时规则保留原始策略名以便未知策略校验正常提示，同时跳过与已启用规则集完全重复的项
  for (const raw of (inlineText ?? '').split(/\r?\n/)) {
    const p = parseRuleLine(raw)
    if (!p) continue
    if ('invalid' in p) {
      out.push(raw.trim())
      continue
    }
    if (!seen.has(p.rule)) {
      seen.add(p.rule)
      out.push(p.rule)
    }
  }

  return out.join('\n')
}

/** 支持从导出的 JSON 备份、Clash rule-provider（payload:）、完整 Clash（rules:）或纯文本导入规则集 */
export function parseImportedRuleSets(content: string, fallbackName: string): Omit<RuleSet, 'id'>[] {
  const trimmed = content.trim()
  if (!trimmed) return []

  // 1. JSON 备份格式：{ sets: [...] } 或直接数组
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const json = JSON.parse(trimmed)
      const arr = Array.isArray(json) ? json : Array.isArray(json?.sets) ? json.sets : null
      if (arr) {
        const parsed = arr
          .filter((x: any) => x && typeof x === 'object' && typeof x.text === 'string')
          .map((x: any, idx: number) => ({
            name: String(x.name ?? '').trim() || `${fallbackName} ${idx + 1}`,
            text: x.text.trim(),
            enabled: x.enabled !== false,
          }))
        if (parsed.length) return parsed
      }
    } catch {
      /* 继续尝试按 YAML / 文本解析 */
    }
  }

  // 2. Clash YAML（rules 列表或 classical rule-provider 的 payload 列表）
  try {
    const doc = load(trimmed) as any
    if (doc && typeof doc === 'object') {
      const list: unknown[] | null = Array.isArray(doc.payload) ? doc.payload : Array.isArray(doc.rules) ? doc.rules : null
      if (list) {
        const valid = list
          .filter((x): x is string => typeof x === 'string')
          .map((x) => parseRuleLine(x))
          .filter((x): x is { rule: string } => !!x && 'rule' in x)
          .map((x) => x.rule)
        if (valid.length) return [{ name: fallbackName, text: valid.join('\n'), enabled: true }]
      }
    }
  } catch {
    /* 按纯文本解析 */
  }

  // 3. 纯文本每行一条
  if (ruleLines(trimmed).some((l) => !!l.rule)) return [{ name: fallbackName, text: trimmed, enabled: true }]
  return []
}
