<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import MultiInputPanel, { type InputItem, type ParsedInputItem } from '@/panels/MultiInputPanel.vue'
import OutputPanel from '@/panels/OutputPanel.vue'
import OutputOptions from '@/panels/OutputOptions.vue'
import ProcessOptions from '@/panels/ProcessOptions.vue'
import PageHeader from '@/panels/PageHeader.vue'
import { t, locale } from '@/i18n'
import {
  REGIONS, hasCustomEntryDns, isInsecure, isPlaceholderProxy, parseInput, processProxies, render, resolveHostsMap,
  DEFAULT_EXCLUDE, type ParseResult, type ProcessOptions as PO,
} from '@/core'
import { usePersisted } from '@/composables/persist'
import { DEFAULT_OUTPUT, renderOptions, type OutputSettings } from '@/composables/output'
import { SAMPLE } from '@/composables/sample'
import { mdiSwapHorizontal } from '@mdi/js'

const inputs = ref<InputItem[]>([{ id: 1, name: '', text: '' }])
const activeInputId = ref(1)
const debouncedInputs = ref<InputItem[]>([{ id: 1, name: '', text: '' }])

let timer = 0
watch(
  inputs,
  (list) => {
    clearTimeout(timer)
    const totalLen = list.reduce((n, x) => n + x.text.length, 0)
    const snapshot = list.map((x) => ({ ...x }))
    timer = window.setTimeout(() => (debouncedInputs.value = snapshot), totalLen > 200000 ? 400 : 120)
  },
  { deep: true },
)

const proc = usePersisted<PO>('convert.process', {
  include: '',
  exclude: DEFAULT_EXCLUDE,
  types: [],
  renames: [],
  emoji: 'keep',
  dedupe: true,
  sort: 'none',
  udp: 'keep',
  insecure: 'keep',
  tfo: false,
  maxRatio: 0,
  dropPlaceholders: true,
  resolveHosts: true,
  excludedRegions: [],
})
const out = usePersisted<OutputSettings>('convert.output', { ...DEFAULT_OUTPUT })

// 按输入 ID 缓存解析结果，修改第二个文件时无需重复解析上万行的大体积 YAML
const parseCache = new Map<number, { text: string; result: ParseResult; hostsMap: Map<string, string> }>()

const parsedSources = computed(() => {
  void locale.value
  const aliveIds = new Set(debouncedInputs.value.map((x) => x.id))
  for (const k of parseCache.keys()) if (!aliveIds.has(k)) parseCache.delete(k)

  return debouncedInputs.value.map((item, i) => {
    let hit = parseCache.get(item.id)
    if (!hit || hit.text !== item.text) {
      const result = parseInput(item.text)
      hit = { text: item.text, result, hostsMap: resolveHostsMap(result.config?.hosts) }
      parseCache.set(item.id, hit)
    }
    const label = item.name.trim() || t('convert.inputTab', { n: i + 1 })
    return { item, label, result: hit.result, hostsMap: hit.hostsMap }
  })
})

const parsedListForPanel = computed<ParsedInputItem[]>(() =>
  parsedSources.value.map(({ item, label, result }) => ({ item, label, result })),
)

const allRawProxies = computed(() =>
  parsedSources.value.flatMap((s) =>
    s.result.proxies.map((proxy) => ({
      proxy,
      originalName: proxy.name,
      region: null,
      source: s.label,
      hostsMap: s.hostsMap,
    })),
  ),
)

const configs = computed(() => parsedSources.value.map((s) => s.result.config).filter((c): c is Record<string, any> => !!c))
const primaryConfig = computed(() => configs.value.find((c) => Array.isArray(c['proxy-groups'])) ?? configs.value[0])
const extraOriginals = computed(() => configs.value.filter((c) => c !== primaryConfig.value))
const nonEmptySourceCount = computed(() => parsedSources.value.filter((s) => s.result.proxies.length > 0).length)

const types = computed(() => [...new Set(allRawProxies.value.map((x) => x.proxy.type))])
const insecureNames = computed(() =>
  allRawProxies.value
    .filter((x) => isInsecure(x.proxy))
    .map((x) => (nonEmptySourceCount.value > 1 ? `${x.proxy.name} (${x.source})` : x.proxy.name)),
)
const placeholderCount = computed(() => allRawProxies.value.filter((x) => isPlaceholderProxy(x.proxy)).length)
const hasEntryDns = computed(() => hasCustomEntryDns(configs.value))
const sourceRules = computed(() => configs.value.flatMap((c) => (Array.isArray(c.rules) ? c.rules : [])))

const regionOrder = new Map(REGIONS.map((r, i) => [r.code, i]))

const afterFilter = computed(() =>
  processProxies(allRawProxies.value, {
    ...proc.value,
    dropPlaceholders: proc.value.dropPlaceholders !== false,
    resolveHosts: proc.value.resolveHosts !== false,
  }),
)

const regionStats = computed(() => {
  const m = new Map<string, number>()
  for (const x of afterFilter.value) m.set(x.region ?? 'ZZ', (m.get(x.region ?? 'ZZ') ?? 0) + 1)
  return [...m.entries()].sort((a, b) => (regionOrder.get(a[0]) ?? 999) - (regionOrder.get(b[0]) ?? 999))
})

const processed = computed(() => {
  const excluded = new Set(proc.value.excludedRegions ?? [])
  return excluded.size ? afterFilter.value.filter((x) => !excluded.has(x.region ?? 'ZZ')) : afterFilter.value
})

const result = computed(() => {
  const list = processed.value
  const allEmpty = parsedSources.value.every((s) => s.result.format === 'empty')
  const hasClash = parsedSources.value.some((s) => s.result.format === 'clash')
  if (allEmpty || (!list.length && !hasClash)) return { text: '', issues: [], ext: 'yaml', mime: 'text/yaml' }
  const renameMap = new Map(list.map((x) => [x.originalName, x.proxy.name]))
  void locale.value
  return render(
    list.map((x) => x.proxy),
    out.value.format,
    renderOptions(list, out.value, { original: primaryConfig.value, extraOriginals: extraOriginals.value, renameMap }),
  )
})

const filename = computed(() => {
  const base = { clash: 'config', singbox: 'sing-box', uri: 'links', base64: 'subscription' }[out.value.format]
  return `${base}.${result.value.ext}`
})
</script>

<template>
  <div class="page">
    <PageHeader :icon="mdiSwapHorizontal" :title="t('convert.title')" :desc="t('convert.desc')" />
    <div class="layout">
      <div class="col">
        <MultiInputPanel
          v-model="inputs"
          v-model:active-id="activeInputId"
          :parsed-list="parsedListForPanel"
          :placeholder="t('convert.inputPlaceholder')"
          :sample="SAMPLE"
        />
        <section class="card">
          <h2 class="title-large card-title">{{ t('common.options') }}</h2>
          <div class="stack">
            <OutputOptions
              v-model="out"
              :policies="result.policies"
              :source-rules="sourceRules"
              :has-entry-dns="hasEntryDns"
              :allow-original="nonEmptySourceCount <= 1 && !!primaryConfig?.['proxy-groups']"
            />
            <ProcessOptions
              v-model="proc"
              :types="types"
              :insecure-names="insecureNames"
              :placeholder-count="placeholderCount"
              :region-stats="regionStats"
            />
          </div>
        </section>
      </div>
      <div class="col sticky">
        <OutputPanel
          :text="result.text"
          :issues="result.issues"
          :list="processed"
          :filename="filename"
          :mime="result.mime"
          :show-source="nonEmptySourceCount > 1"
        />
      </div>
    </div>
  </div>
</template>
