<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import InputPanel from '@/panels/InputPanel.vue'
import OutputPanel from '@/panels/OutputPanel.vue'
import OutputOptions from '@/panels/OutputOptions.vue'
import ProcessOptions from '@/panels/ProcessOptions.vue'
import PageHeader from '@/panels/PageHeader.vue'
import { t, locale } from '@/i18n'
import { parseInput, processProxies, isInsecure, render, DEFAULT_EXCLUDE, type ProcessOptions as PO } from '@/core'
import { usePersisted } from '@/composables/persist'
import { DEFAULT_OUTPUT, renderOptions, type OutputSettings } from '@/composables/output'
import { SAMPLE } from '@/composables/sample'
import { mdiSwapHorizontal } from '@mdi/js'

const input = ref('')
const debounced = ref('')
let timer = 0
watch(input, (v) => {
  clearTimeout(timer)
  timer = window.setTimeout(() => (debounced.value = v), v.length > 200000 ? 400 : 120)
})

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
})
const out = usePersisted<OutputSettings>('convert.output', { ...DEFAULT_OUTPUT })

const parsed = computed(() => parseInput(debounced.value))
const types = computed(() => [...new Set(parsed.value.proxies.map((p) => p.type))])
const insecureNames = computed(() => parsed.value.proxies.filter(isInsecure).map((p) => p.name))

const processed = computed(() =>
  processProxies(
    parsed.value.proxies.map((p) => ({ proxy: p, originalName: p.name, region: null })),
    proc.value,
  ),
)

const result = computed(() => {
  const list = processed.value
  if (parsed.value.format === 'empty' || (!list.length && parsed.value.format !== 'clash')) return { text: '', issues: [], ext: 'yaml', mime: 'text/yaml' }
  const renameMap = new Map(list.map((x) => [x.originalName, x.proxy.name]))
  void locale.value
  return render(
    list.map((x) => x.proxy),
    out.value.format,
    renderOptions(list, out.value, { original: parsed.value.config, renameMap }),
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
        <InputPanel v-model="input" :result="parsed" :placeholder="t('convert.inputPlaceholder')" :sample="SAMPLE" />
        <section class="card">
          <h2 class="title-large card-title">{{ t('common.options') }}</h2>
          <div class="stack">
            <OutputOptions v-model="out" :policies="result.policies" :allow-original="parsed.format === 'clash' && !!parsed.config?.['proxy-groups']" />
            <ProcessOptions v-model="proc" :types="types" :insecure-names="insecureNames" />
          </div>
        </section>
      </div>
      <div class="col sticky">
        <OutputPanel :text="result.text" :issues="result.issues" :list="processed" :filename="filename" :mime="result.mime" />
      </div>
    </div>
  </div>
</template>
