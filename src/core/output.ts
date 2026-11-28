import type { Issue, OutputFormat, Proxy } from './types'
import { buildClashConfig, dumpClashConfig, parseCustomRules, ruleTarget, type ClashOptions } from './clash'
import { emitLinks } from './uri'
import { encodeBase64 } from './base64'
import { buildSingBox } from './singbox'

export interface RenderOptions extends Omit<ClashOptions, 'customRules'> {
  supportX25519Mlkem768?: boolean
  /** 自定义规则原文，一行一条 */
  customRulesText?: string
}

const BUILTIN_POLICIES = new Set(['DIRECT', 'REJECT', 'REJECT-DROP', 'PASS', 'COMPATIBLE', 'GLOBAL'])

export interface RenderResult {
  text: string
  issues: Issue[]
  /** 推荐的下载文件名后缀 */
  ext: string
  mime: string
  /** Clash 输出中可供规则引用的策略组名称 */
  policies?: string[]
}

export function render(proxies: Proxy[], format: OutputFormat, opts: RenderOptions): RenderResult {
  const issues: Issue[] = []
  switch (format) {
    case 'clash': {
      const { customRulesText, supportX25519Mlkem768, ...rest } = opts
      const custom = opts.template === 'proxies' ? { rules: [], invalid: [] } : parseCustomRules(customRulesText ?? '')
      for (const line of custom.invalid) issues.push({ code: 'issue.badRule', detail: line })
      const clashProxies = supportX25519Mlkem768 ? proxies.map((proxy) => {
        const reality = proxy['reality-opts']
        if (!reality || typeof reality !== 'object' || Array.isArray(reality) || reality['support-x25519mlkem768'] !== undefined) return proxy
        return { ...proxy, 'reality-opts': { ...reality, 'support-x25519mlkem768': true } }
      }) : proxies
      const cfg = buildClashConfig(clashProxies, { ...rest, customRules: custom.rules })
      if (custom.rules.length) {
        const known = new Set<string>([...BUILTIN_POLICIES, ...(cfg.proxies ?? []).map((p: Proxy) => p.name), ...(cfg['proxy-groups'] ?? []).map((g: any) => g.name)])
        for (const r of custom.rules) {
          const target = ruleTarget(r)
          if (target && !known.has(target)) issues.push({ code: 'issue.unknownPolicy', detail: r })
        }
      }
      const policies = (cfg['proxy-groups'] ?? []).map((g: any) => g?.name).filter((n: unknown) => typeof n === 'string')
      return { text: dumpClashConfig(cfg), issues, ext: 'yaml', mime: 'text/yaml', policies }
    }
    case 'uri':
      return { text: emitLinks(proxies, issues), issues, ext: 'txt', mime: 'text/plain' }
    case 'base64':
      return { text: encodeBase64(emitLinks(proxies, issues)), issues, ext: 'txt', mime: 'text/plain' }
    case 'singbox': {
      const tpl = opts.template === 'original' ? 'full' : opts.template
      const text = buildSingBox(
        proxies,
        {
          template: tpl,
          groups: { proxy: opts.labels.proxy, auto: opts.labels.auto },
          regionGroups: opts.regionGroups,
          mixedPort: opts.mixedPort,
          testUrl: opts.testUrl,
          interval: opts.interval,
        },
        issues,
      )
      return { text, issues, ext: 'json', mime: 'application/json' }
    }
  }
}
