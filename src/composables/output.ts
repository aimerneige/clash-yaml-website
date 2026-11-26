import { messages, locale } from '@/i18n'
import type { ClashTemplate, OutputFormat, ProcessedProxy, RegionGroupType, RenderOptions } from '@/core'
import { defaultRuleSettings, flagOf, groupByRegion, regionName, type RuleSetting } from '@/core'

export interface OutputSettings {
  format: OutputFormat
  template: ClashTemplate
  regionGroups: boolean
  regionGroupType: RegionGroupType
  mixedPort: number
  allowLan: boolean
  ipv6: boolean
  dns: boolean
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
  mixedPort: 7890,
  allowLan: false,
  ipv6: false,
  dns: true,
  sniffer: true,
  testUrl: 'https://www.gstatic.com/generate_204',
  interval: 300,
  customRules: '',
  ruleSettings: defaultRuleSettings(),
  rulesEditor: 'visual',
}

/** 每个地区一个分组；识别不出地区的节点归入“其他地区”（只有存在其他地区分组时才生成） */
export function regionGroupsOf(list: ProcessedProxy[]) {
  const groups: { name: string; proxies: string[] }[] = []
  let others: string[] = []
  for (const [code, names] of groupByRegion(list)) {
    if (code === 'ZZ') others = names
    else groups.push({ name: `${flagOf(code)} ${regionName(code, locale.value)}`, proxies: names })
  }
  if (groups.length && others.length) groups.push({ name: messages.value.groups.others, proxies: others })
  return groups
}

export function renderOptions(
  list: ProcessedProxy[],
  s: OutputSettings,
  extra: Partial<RenderOptions> = {},
): RenderOptions {
  return {
    template: s.template,
    labels: { ...messages.value.groups },
    regionGroups: s.regionGroups ? regionGroupsOf(list) : [],
    regionGroupType: s.regionGroupType,
    sniffer: s.sniffer,
    customRulesText: s.customRules,
    ruleSettings: s.ruleSettings,
    mixedPort: Number(s.mixedPort) || 7890,
    allowLan: s.allowLan,
    ipv6: s.ipv6,
    dns: s.dns,
    testUrl: s.testUrl || DEFAULT_OUTPUT.testUrl,
    interval: Number(s.interval) || 300,
    ...extra,
  }
}
