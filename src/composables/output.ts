import { messages, locale } from '@/i18n'
import type { ClashTemplate, OutputFormat, ProcessedProxy, RegionGroupType, RenderOptions } from '@/core'
import { REGIONS, defaultRuleSettings, flagOf, groupByRegion, mergeRuleSets, regionName, type RuleSetting } from '@/core'
import { BUILTIN_LABEL_MAP, ruleSets } from './ruleStore'

export interface OutputSettings {
  format: OutputFormat
  template: ClashTemplate
  regionGroups: boolean
  regionGroupType: RegionGroupType
  autoGroups: boolean
  supportX25519Mlkem768: boolean
  mixedPort: number
  allowLan: boolean
  ipv6: boolean
  dns: boolean
  preserveEntryDns: boolean
  sniffer: boolean
  testUrl: string
  interval: number
  /** 自定义规则，一行一条 */
  customRules: string
  /** 完整分流的规则优先级与开关 */
  ruleSettings: RuleSetting[]
  /** 自定义规则编辑方式 */
  rulesEditor: 'visual' | 'text'
}

export const DEFAULT_OUTPUT: OutputSettings = {
  format: 'clash',
  template: 'full',
  regionGroups: true,
  regionGroupType: 'url-test',
  autoGroups: true,
  supportX25519Mlkem768: false,
  mixedPort: 7890,
  allowLan: false,
  ipv6: false,
  dns: true,
  preserveEntryDns: true,
  sniffer: true,
  testUrl: 'https://www.gstatic.com/generate_204',
  interval: 300,
  customRules: '',
  ruleSettings: defaultRuleSettings(),
  rulesEditor: 'visual',
}

const REGION_ORDER = new Map(REGIONS.map((r, i) => [r.code, i]))

/** 每个地区一个分组（按主力地区优先级排列）；识别不出地区的节点归入“其他地区”（只有存在其他地区分组时才生成） */
export function regionGroupsOf(list: ProcessedProxy[]) {
  const groups: { code: string; name: string; proxies: string[] }[] = []
  let others: string[] = []
  const entries = [...groupByRegion(list).entries()].sort((a, b) => (REGION_ORDER.get(a[0]) ?? 999) - (REGION_ORDER.get(b[0]) ?? 999))
  for (const [code, names] of entries) {
    if (code === 'ZZ') others = names
    else groups.push({ code, name: `${flagOf(code)} ${regionName(code, locale.value)}`, proxies: names })
  }
  if (groups.length && others.length) groups.push({ code: 'ZZ', name: messages.value.groups.others, proxies: others })
  return groups
}

export function renderOptions(
  list: ProcessedProxy[],
  s: OutputSettings,
  extra: Partial<RenderOptions> = {},
): RenderOptions {
  const labels = { ...messages.value.groups }
  const origGroups = Array.isArray(extra.original?.['proxy-groups'])
    ? extra.original!['proxy-groups'].map((g: any) => g?.name).filter((n: unknown): n is string => typeof n === 'string')
    : undefined
  const customRulesText = mergeRuleSets(ruleSets.value, s.customRules, {
    template: s.template,
    labels,
    builtinLabelMap: BUILTIN_LABEL_MAP,
    ruleSettings: s.ruleSettings,
    autoGroups: s.autoGroups !== false,
    originalPolicies: origGroups,
  })
  return {
    template: s.template,
    labels,
    regionGroups: s.regionGroups ? regionGroupsOf(list) : [],
    regionGroupType: s.regionGroupType,
    autoGroups: s.autoGroups !== false,
    sniffer: s.sniffer,
    supportX25519Mlkem768: s.supportX25519Mlkem768,
    customRulesText,
    ruleSettings: s.ruleSettings,
    mixedPort: Number(s.mixedPort) || 7890,
    allowLan: s.allowLan,
    ipv6: s.ipv6,
    dns: s.dns,
    preserveEntryDns: s.preserveEntryDns,
    testUrl: s.testUrl || DEFAULT_OUTPUT.testUrl,
    interval: Number(s.interval) || 300,
    ...extra,
  }
}
