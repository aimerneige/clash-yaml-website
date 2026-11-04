import { messages, locale } from '@/i18n'
import type { ClashTemplate, OutputFormat, ProcessedProxy, RenderOptions } from '@/core'
import { flagOf, groupByRegion, regionName } from '@/core'

export interface OutputSettings {
  format: OutputFormat
  template: ClashTemplate
  regionGroups: boolean
  mixedPort: number
  allowLan: boolean
  ipv6: boolean
  dns: boolean
  testUrl: string
  interval: number
}

export const DEFAULT_OUTPUT: OutputSettings = {
  format: 'clash',
  template: 'full',
  regionGroups: true,
  mixedPort: 7890,
  allowLan: false,
  ipv6: false,
  dns: true,
  testUrl: 'https://www.gstatic.com/generate_204',
  interval: 300,
}

export function regionGroupsOf(list: ProcessedProxy[]) {
  const groups: { name: string; proxies: string[] }[] = []
  for (const [code, names] of groupByRegion(list)) {
    if (code === 'ZZ') continue
    groups.push({ name: `${flagOf(code)} ${regionName(code, locale.value)}`, proxies: names })
  }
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
    mixedPort: Number(s.mixedPort) || 7890,
    allowLan: s.allowLan,
    ipv6: s.ipv6,
    dns: s.dns,
    testUrl: s.testUrl || DEFAULT_OUTPUT.testUrl,
    interval: Number(s.interval) || 300,
    ...extra,
  }
}
