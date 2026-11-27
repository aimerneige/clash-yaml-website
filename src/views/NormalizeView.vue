<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import PageHeader from '@/panels/PageHeader.vue'
import OutputPanel from '@/panels/OutputPanel.vue'
import OutputOptions from '@/panels/OutputOptions.vue'
import IssueList from '@/panels/IssueList.vue'
import InsecureOption from '@/panels/InsecureOption.vue'
import CodeEditor from '@/components/CodeEditor.vue'
import MTextField from '@/components/MTextField.vue'
import MIconButton from '@/components/MIconButton.vue'
import MButton from '@/components/MButton.vue'
import MChip from '@/components/MChip.vue'
import MSwitch from '@/components/MSwitch.vue'
import MExpansion from '@/components/MExpansion.vue'
import { t, locale } from '@/i18n'
import {
  REGIONS, applyNameTemplate, detectRegion, flagOf, hasCustomEntryDns, isInsecure, isPlaceholderProxy, isValidRegex, parseInput,
  processProxies, regionName, render, resolveHostsMap, uniqueNames, DEFAULT_EXCLUDE, type InsecurePolicy, type ProcessedProxy,
} from '@/core'
import { usePersisted } from '@/composables/persist'
import { DEFAULT_OUTPUT, renderOptions, type OutputSettings } from '@/composables/output'
import { pickFiles, readClipboard, readFiles } from '@/composables/io'
import { toast } from '@/composables/snackbar'
import {
  mdiCallMerge, mdiPlus, mdiFolderOpenOutline, mdiDeleteOutline, mdiContentPaste, mdiFormTextbox, mdiEarth, mdiFilterVariant,
  mdiTextBoxCheckOutline, mdiHelpCircleOutline, mdiShieldLockOutline,
} from '@mdi/js'

interface Source {
  id: number
  name: string
  text: string
}

let seq = 0
const sources = ref<Source[]>([{ id: ++seq, name: '', text: '' }])

const opts = usePersisted('normalize.options', {
  template: '{flag} {region} {index}',
  exclude: DEFAULT_EXCLUDE,
  dedupe: true,
  dropPlaceholders: true,
  resolveHosts: true,
  excludedRegions: [] as string[],
  groupBySource: false,
  types: [] as string[],
  insecure: 'keep' as InsecurePolicy,
  maxRatio: 0,
})
const out = usePersisted<OutputSettings>('normalize.output', { ...DEFAULT_OUTPUT })

const displayName = (s: Source, i: number) => s.name.trim() || t('normalize.sourceDefault', { n: i + 1 })

const parsed = computed(() =>
  sources.value.map((s, i) => {
    const res = parseInput(s.text)
    return { src: s, name: displayName(s, i), result: res, hostsMap: resolveHostsMap(res.config?.hosts) }
  }),
)

const pool = computed<ProcessedProxy[]>(() =>
  parsed.value.flatMap((p) =>
    p.result.proxies.map((proxy) => ({ proxy, originalName: proxy.name, region: detectRegion(proxy.name), source: p.name, hostsMap: p.hostsMap })),
  ),
)

const placeholderCount = computed(() => pool.value.filter((x) => isPlaceholderProxy(x.proxy)).length)
const extraOriginals = computed(() => parsed.value.map((p) => p.result.config).filter((c): c is Record<string, any> => !!c))
const hasEntryDns = computed(() => hasCustomEntryDns(extraOriginals.value))
const sourceRules = computed(() => extraOriginals.value.flatMap((c) => (Array.isArray(c.rules) ? c.rules : [])))

const order = new Map(REGIONS.map((r, i) => [r.code, i]))

const afterFilter = computed(() =>
  processProxies(pool.value, {
    include: '',
    exclude: opts.value.exclude,
    types: opts.value.types,
    renames: [],
    emoji: 'keep',
    dedupe: opts.value.dedupe,
    dropPlaceholders: opts.value.dropPlaceholders !== false,
    resolveHosts: opts.value.resolveHosts !== false,
    sort: 'none',
    udp: 'keep',
    insecure: opts.value.insecure,
    tfo: false,
    maxRatio: opts.value.maxRatio,
  }),
)

const regionStats = computed(() => {
  const m = new Map<string, number>()
  for (const x of afterFilter.value) m.set(x.region ?? 'ZZ', (m.get(x.region ?? 'ZZ') ?? 0) + 1)
  return [...m.entries()].sort((a, b) => (order.get(a[0]) ?? 999) - (order.get(b[0]) ?? 999))
})

const finalList = computed(() => {
  void locale.value
  const excluded = new Set(opts.value.excludedRegions)
  const kept = afterFilter.value
    .filter((x) => !excluded.has(x.region ?? 'ZZ'))
    .map((x, i) => ({ x, i }))
    .sort((a, b) => (order.get(a.x.region ?? 'ZZ') ?? 999) - (order.get(b.x.region ?? 'ZZ') ?? 999) || a.i - b.i)
    .map(({ x }) => x)
  const named = applyNameTemplate(kept, opts.value.template.trim() || '{name}', { lang: locale.value })
  uniqueNames(named)
  return named
})

const result = computed(() => {
  const list = finalList.value
  if (!list.length) return { text: '', issues: [], ext: 'yaml', mime: 'text/yaml' }
  const extraGroups = opts.value.groupBySource
    ? parsed.value
        .map((p) => ({ name: `📦 ${p.name}`, proxies: list.filter((x) => x.source === p.name).map((x) => x.proxy.name) }))
        .filter((g) => g.proxies.length)
    : []
  return render(list.map((x) => x.proxy), out.value.format, renderOptions(list, out.value, { extraGroups, extraOriginals: extraOriginals.value }))
})

const filename = computed(() => {
  const base = { clash: 'my-config', singbox: 'my-sing-box', uri: 'my-links', base64: 'my-subscription' }[out.value.format]
  return `${base}.${result.value.ext}`
})

const insecureNames = computed(() => pool.value.filter((x) => isInsecure(x.proxy)).map((x) => `${x.proxy.name} (${x.source})`))

const allTypes = computed(() => [...new Set([...pool.value.map((x) => x.proxy.type), ...opts.value.types])].sort())

/* ---------------- 订阅来源操作 ---------------- */
async function addSource(focus = true) {
  sources.value.push({ id: ++seq, name: '', text: '' })
  if (focus) {
    await nextTick()
    const el = document.querySelectorAll<HTMLTextAreaElement>('.source-card textarea')
    el[el.length - 1]?.focus()
  }
}

function removeSource(i: number) {
  const [removed] = sources.value.splice(i, 1)
  const name = displayName(removed, i)
  if (!sources.value.length) sources.value.push({ id: ++seq, name: '', text: '' })
  if (removed.text)
    toast(t('normalize.removed', { name }), {
      action: { label: t('common.undo'), run: () => sources.value.splice(i, 0, removed) },
    })
}

async function importFiles(files?: File[]) {
  const list = await readFiles(files ?? (await pickFiles(true)))
  if (!list.length) return
  // 先填充空白来源
  for (const f of list) {
    const empty = sources.value.find((s) => !s.text.trim())
    const name = f.name.replace(/\.(ya?ml|txt|json|conf)$/i, '')
    if (empty) Object.assign(empty, { name: empty.name || name, text: f.text })
    else sources.value.push({ id: ++seq, name, text: f.text })
  }
  toast(t('common.fileLoaded', { name: list.map((f) => f.name).join(', ') }))
}

async function pasteInto(s: Source) {
  const v = await readClipboard()
  if (v != null) s.text = v
}

async function dropInto(s: Source, files: File[]) {
  const list = await readFiles(files)
  if (!list.length) return
  s.text = list[0].text
  if (!s.name) s.name = list[0].name.replace(/\.(ya?ml|txt|json|conf)$/i, '')
  if (list.length > 1) await importFiles(files.slice(1))
}

/* ---------------- 命名模板 ---------------- */
const tplField = ref<InstanceType<typeof MTextField>>()
const tokens = ['flag', 'region', 'regionEn', 'code', 'index', 'n', 'name', 'source', 'type'] as const
const presets = ['{flag} {region} {index}', '{flag} {code} {index}', '{flag} {regionEn} {index}', '{flag} {region} {index} | {source}', '{name}']

function insertToken(tok: string) {
  const el = tplField.value?.input
  const v = opts.value.template
  const s = el?.selectionStart ?? v.length
  const e = el?.selectionEnd ?? v.length
  const ins = `{${tok}}`
  const pad = s > 0 && v[s - 1] !== ' ' ? ' ' : ''
  opts.value.template = v.slice(0, s) + pad + ins + v.slice(e)
  nextTick(() => {
    el?.focus()
    const pos = s + pad.length + ins.length
    el?.setSelectionRange(pos, pos)
  })
}

const preview = computed(() => finalList.value.slice(0, 3).map((x) => x.proxy.name))

function toggleRegion(code: string) {
  const set = new Set(opts.value.excludedRegions)
  set.has(code) ? set.delete(code) : set.add(code)
  opts.value.excludedRegions = [...set]
}

function toggleType(tp: string) {
  const set = new Set(opts.value.types)
  set.has(tp) ? set.delete(tp) : set.add(tp)
  opts.value.types = [...set]
}

const regionLabel = (code: string) => (code === 'ZZ' ? `🌐 ${t('nodes.unknownRegion')}` : `${flagOf(code)} ${regionName(code, locale.value)}`)
</script>

<template>
  <div class="page">
    <PageHeader :icon="mdiCallMerge" :title="t('normalize.title')" :desc="t('normalize.desc')" />
    <div class="layout">
      <div class="col">
        <section class="card">
          <header class="card-title">
            <h2 class="title-large">{{ t('normalize.sources') }}</h2>
            <span class="spacer" />
            <span class="label-large muted">{{ t('normalize.stats', { sources: sources.length, raw: pool.length, kept: finalList.length }) }}</span>
          </header>
          <TransitionGroup name="src" tag="div" class="sources">
            <div v-for="(p, i) in parsed" :key="p.src.id" class="source-card">
              <div class="src-head">
                <span class="idx label-large">{{ i + 1 }}</span>
                <MTextField v-model="p.src.name" dense :label="t('normalize.sourceName')" :placeholder="t('normalize.sourceDefault', { n: i + 1 })" class="name" />
                <MIconButton :icon="mdiContentPaste" :label="t('common.paste')" @click="pasteInto(p.src)" />
                <MIconButton :icon="mdiDeleteOutline" :label="t('normalize.removeSource')" @click="removeSource(i)" />
              </div>
              <CodeEditor v-model="p.src.text" :placeholder="t('normalize.sourcePlaceholder')" min-height="140px" class="src-editor" @files="dropInto(p.src, $event)" />
              <div v-if="p.result.format !== 'empty'" class="row">
                <MChip
                  :icon="p.result.format === 'unknown' ? mdiHelpCircleOutline : mdiTextBoxCheckOutline"
                  :selected="p.result.format !== 'unknown'"
                >
                  {{ p.result.format === 'unknown' ? t('format.unknown') : t('format.' + p.result.format) }}
                </MChip>
                <span class="label-large muted">{{ t('common.nodes', { n: p.result.proxies.length }) }}</span>
              </div>
              <IssueList :issues="p.result.issues" />
            </div>
          </TransitionGroup>
          <div class="row add-row">
            <MButton variant="tonal" :icon="mdiPlus" @click="addSource()">{{ t('normalize.addSource') }}</MButton>
            <MButton variant="text" :icon="mdiFolderOpenOutline" @click="importFiles()">{{ t('normalize.importFiles') }}</MButton>
          </div>
        </section>

        <section class="card">
          <h2 class="title-large card-title">{{ t('common.options') }}</h2>
          <div class="stack">
            <MExpansion :title="t('normalize.naming')" :icon="mdiFormTextbox" :summary="opts.template" default-open>
              <MTextField ref="tplField" v-model="opts.template" mono :label="t('normalize.template')" />
              <div>
                <div class="label-medium muted sub">{{ t('normalize.templateHint') }}</div>
                <div class="row">
                  <MChip v-for="tok in tokens" :key="tok" @click="insertToken(tok)">
                    <code>{{ '{' + tok + '}' }}</code>&nbsp;<span class="muted">{{ t('normalize.token.' + tok) }}</span>
                  </MChip>
                </div>
              </div>
              <div>
                <div class="label-medium muted sub">{{ t('normalize.presets') }}</div>
                <div class="row">
                  <MChip v-for="p in presets" :key="p" filter :selected="opts.template === p" @click="opts.template = p">
                    <code>{{ p }}</code>
                  </MChip>
                </div>
              </div>
              <TransitionGroup v-if="preview.length" name="pv" tag="div" class="preview">
                <div v-for="(n, i) in preview" :key="n + i" class="pv-item body-medium">{{ n }}</div>
              </TransitionGroup>
            </MExpansion>

            <MExpansion :title="t('normalize.regions')" :icon="mdiEarth" :summary="String(regionStats.length)" default-open>
              <div v-if="regionStats.length">
                <div class="label-medium muted sub">{{ t('normalize.regionsHint') }}</div>
                <TransitionGroup name="chips" tag="div" class="row">
                  <MChip
                    v-for="[code, n] in regionStats"
                    :key="code"
                    filter
                    :selected="!opts.excludedRegions.includes(code)"
                    @click="toggleRegion(code)"
                  >
                    {{ regionLabel(code) }} <span class="count">{{ n }}</span>
                  </MChip>
                </TransitionGroup>
              </div>
              <div v-else class="body-medium muted">{{ t('common.empty') }}</div>
              <MSwitch v-model="opts.groupBySource" :label="t('normalize.groupBySource')" :description="t('normalize.groupBySourceDesc')" />
            </MExpansion>

            <MExpansion :title="t('options.filter')" :icon="mdiFilterVariant" :summary="opts.dedupe ? t('options.dedupe') : ''">
              <MTextField v-model="opts.exclude" mono :label="t('options.exclude')" :error="!isValidRegex(opts.exclude) && t('options.regexInvalid')" :supporting="t('options.regexHint')" />
              <div v-if="allTypes.length > 1">
                <div class="label-medium muted sub">{{ t('options.types') }}</div>
                <div class="row">
                  <MChip filter :selected="!opts.types.length" @click="opts.types = []">{{ t('options.typesAll') }}</MChip>
                  <MChip v-for="tp in allTypes" :key="tp" filter :selected="opts.types.includes(tp)" @click="toggleType(tp)">{{ tp }}</MChip>
                </div>
              </div>
              <MTextField v-model="opts.maxRatio" type="number" :min="0" :label="t('options.maxRatio')" :supporting="t('options.maxRatioHint')" />
              <MSwitch
                v-model="opts.dropPlaceholders"
                :label="placeholderCount ? `${t('options.dropPlaceholders')} ${t('options.dropPlaceholdersCount', { n: placeholderCount })}` : t('options.dropPlaceholders')"
                :description="t('options.dropPlaceholdersDesc')"
              />
              <MSwitch v-model="opts.dedupe" :label="t('options.dedupe')" :description="t('options.dedupeDesc')" />
              <MSwitch v-model="opts.resolveHosts" :label="t('options.resolveHosts')" :description="t('options.resolveHostsDesc')" />
            </MExpansion>

            <MExpansion
              :title="t('options.insecure')"
              :icon="mdiShieldLockOutline"
              :summary="insecureNames.length ? String(insecureNames.length) : ''"
              :default-open="insecureNames.length > 0"
            >
              <InsecureOption v-model="opts.insecure" :names="insecureNames" />
            </MExpansion>

            <OutputOptions v-model="out" :policies="result.policies" :source-rules="sourceRules" :has-entry-dns="hasEntryDns" />
          </div>
        </section>
      </div>
      <div class="col sticky">
        <OutputPanel :text="result.text" :issues="result.issues" :list="finalList" :filename="filename" :mime="result.mime" show-source />
      </div>
    </div>
  </div>
</template>

<style scoped>
.card-title { margin-bottom: 16px; }
.card-title h2 { margin: 0; }
.sources { display: flex; flex-direction: column; gap: 12px; }
.source-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px;
  border-radius: var(--md-sys-shape-lg);
  background: var(--md-sys-color-surface-container);
  --label-bg: var(--md-sys-color-surface-container);
}
.src-head { display: flex; align-items: center; gap: 4px; }
.src-head .name { flex: 1; margin-right: 4px; }
.idx {
  flex: none;
  width: 32px;
  height: 32px;
  margin-right: 8px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: var(--md-sys-color-primary);
  color: var(--md-sys-color-on-primary);
}
.src-editor { height: 160px; }
.add-row { margin-top: 16px; }
.sub { margin: 0 0 8px 4px; }
code { font-family: var(--md-ref-typeface-mono); font-size: 12px; }
.count {
  margin-left: 6px;
  padding: 0 6px;
  border-radius: 8px;
  background: color-mix(in srgb, currentColor 12%, transparent);
  font-size: 11px;
}
.preview {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px 16px;
  border-radius: var(--md-sys-shape-md);
  background: var(--md-sys-color-surface-container-lowest);
}
.pv-item { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pv-enter-active { transition: opacity 250ms linear, transform 300ms var(--md-sys-motion-emphasized-decel); }
.pv-enter-from { opacity: 0; transform: translateX(-8px); }
.pv-leave-active { display: none; }
.src-enter-active, .src-leave-active { transition: opacity 250ms linear, transform 350ms var(--md-sys-motion-emphasized-decel); }
.src-enter-from { opacity: 0; transform: translateY(-12px) scale(0.98); }
.src-leave-to { opacity: 0; transform: scale(0.96); }
.src-leave-active { position: absolute; width: calc(100% - 40px); }
.src-move { transition: transform 350ms var(--md-sys-motion-emphasized-decel); }
.chips-move { transition: transform 300ms var(--md-sys-motion-emphasized-decel); }
.chips-enter-active { transition: opacity 200ms, transform 300ms var(--md-sys-motion-spring); }
.chips-enter-from { opacity: 0; transform: scale(0.8); }
.chips-leave-active { display: none; }
</style>
