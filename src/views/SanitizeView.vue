<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { load } from 'js-yaml'
import PageHeader from '@/panels/PageHeader.vue'
import InputPanel from '@/panels/InputPanel.vue'
import IssueList from '@/panels/IssueList.vue'
import CodeEditor from '@/components/CodeEditor.vue'
import MTabs from '@/components/MTabs.vue'
import MButton from '@/components/MButton.vue'
import MIconButton from '@/components/MIconButton.vue'
import MSwitch from '@/components/MSwitch.vue'
import MSegmented from '@/components/MSegmented.vue'
import MIcon from '@/components/MIcon.vue'
import { t, locale } from '@/i18n'
import { parseInput, sanitizeConfig, restoreText, dumpClashConfig, dumpYaml, emitLinks, type SanitizeOptions, type MaskKind, type ParseResult, type Issue } from '@/core'
import { encodeBase64 } from '@/core/base64'
import { usePersisted } from '@/composables/persist'
import { copyText, downloadText } from '@/composables/io'
import { SAMPLE_CONFIG } from '@/composables/sample'
import {
  mdiShieldLockOutline, mdiContentCopy, mdiCheck, mdiDownload, mdiTextBoxOutline, mdiTableKey, mdiRestore, mdiEyeOutline, mdiEyeOffOutline,
  mdiRobotOutline, mdiShieldCheckOutline, mdiInformationOutline, mdiWrap, mdiWrapDisabled,
} from '@mdi/js'

const input = ref('')
const debounced = ref('')
let timer = 0
watch(input, (v) => {
  clearTimeout(timer)
  timer = window.setTimeout(() => (debounced.value = v), 150)
})

const opts = usePersisted<SanitizeOptions>('sanitize.options', {
  credentials: true,
  servers: true,
  hostnames: true,
  ports: false,
  publicKeys: true,
  names: 'keep',
  urls: true,
  secrets: true,
  dns: true,
})

/** 解析：优先识别订阅格式；否则只要是 YAML / JSON 对象也可以脱敏 */
const parsed = computed<ParseResult & { raw?: any }>(() => {
  const r = parseInput(debounced.value)
  if (r.format === 'unknown') {
    try {
      const raw = load(debounced.value)
      if (raw && typeof raw === 'object') return { format: 'clash', proxies: [], config: raw as any, issues: [], raw }
    } catch {
      /* keep unknown */
    }
  }
  return r
})

const result = computed(() => {
  const r = parsed.value
  void locale.value
  if (r.format === 'empty' || r.format === 'unknown') return null
  const isConfig = !!r.config
  const target = isConfig ? r.config : { proxies: r.proxies }
  const s = sanitizeConfig(target, opts.value, locale.value)
  const issues: Issue[] = []
  let text = ''
  let ext = 'yaml'
  if (r.format === 'singbox') {
    text = JSON.stringify(s.config, null, 2)
    ext = 'json'
  } else if (r.format === 'clash') {
    text = Array.isArray(s.config.proxies) ? dumpClashConfig(s.config) : dumpYaml(s.config)
  } else if (r.format === 'uri') {
    text = emitLinks(s.config.proxies, issues)
    ext = 'txt'
  } else {
    text = encodeBase64(emitLinks(s.config.proxies, issues))
    ext = 'txt'
  }
  const total = Object.values(s.stats).reduce((a, b) => a + b, 0)
  return { text, ext, entries: s.entries, stats: s.stats, total, issues }
})

const tab = ref<'result' | 'mapping' | 'restore'>('result')
const tabs = computed(() => [
  { value: 'result' as const, label: t('sanitize.tabResult'), icon: mdiTextBoxOutline },
  { value: 'mapping' as const, label: t('sanitize.tabMapping'), icon: mdiTableKey, badge: result.value?.entries.length || undefined },
  { value: 'restore' as const, label: t('sanitize.tabRestore'), icon: mdiRestore },
])

const statChips = computed(() => {
  const s = result.value?.stats
  if (!s) return []
  return (Object.entries(s) as [MaskKind, number][]).filter(([, n]) => n > 0)
})

const reveal = ref(false)
const wrap = ref(false)
const copied = ref(false)
async function copy(withPrompt = false) {
  const text = result.value?.text
  if (!text) return
  const body = withPrompt ? `${t('sanitize.aiPromptText')}\n\n\`\`\`${result.value!.ext}\n${text}\n\`\`\`\n` : text
  if (await copyText(body)) {
    copied.value = true
    setTimeout(() => (copied.value = false), 1600)
  }
}

/* 还原 */
const restoreInput = ref('')
const restored = computed(() => (result.value && restoreInput.value ? restoreText(restoreInput.value, result.value.entries) : null))

const switches = computed(() => [
  { key: 'credentials' as const, label: t('sanitize.credentials'), desc: t('sanitize.credentialsDesc') },
  { key: 'servers' as const, label: t('sanitize.servers'), desc: t('sanitize.serversDesc') },
  { key: 'hostnames' as const, label: t('sanitize.hostnames'), desc: t('sanitize.hostnamesDesc') },
  { key: 'publicKeys' as const, label: t('sanitize.publicKeys'), desc: t('sanitize.publicKeysDesc') },
  { key: 'urls' as const, label: t('sanitize.urls'), desc: t('sanitize.urlsDesc') },
  { key: 'secrets' as const, label: t('sanitize.secrets'), desc: t('sanitize.secretsDesc') },
  { key: 'dns' as const, label: t('sanitize.dns'), desc: t('sanitize.dnsDesc') },
  { key: 'ports' as const, label: t('sanitize.ports'), desc: t('sanitize.portsDesc') },
])
const nameModes = computed(() => [
  { value: 'keep' as const, label: t('sanitize.namesKeep') },
  { value: 'region' as const, label: t('sanitize.namesRegion') },
  { value: 'anon' as const, label: t('sanitize.namesAnon') },
])
</script>

<template>
  <div class="page">
    <PageHeader :icon="mdiShieldLockOutline" :title="t('sanitize.title')" :desc="t('sanitize.desc')" />
    <div class="layout">
      <div class="col">
        <InputPanel v-model="input" :result="parsed" :placeholder="t('sanitize.inputPlaceholder')" :sample="SAMPLE_CONFIG" />
        <section class="card">
          <h2 class="title-large card-title">{{ t('sanitize.what') }}</h2>
          <div class="switches">
            <MSwitch v-for="s in switches" :key="s.key" v-model="opts[s.key]" :label="s.label" :description="s.desc" />
          </div>
          <div class="names">
            <div class="label-large muted sub">{{ t('sanitize.names') }}</div>
            <MSegmented v-model="opts.names" :options="nameModes" :label="t('sanitize.names')" />
          </div>
        </section>
      </div>

      <div class="col sticky">
        <section class="card out">
          <header class="card-title">
            <h2 class="title-large">{{ t('common.output') }}</h2>
            <span class="spacer" />
            <MIconButton :icon="wrap ? mdiWrapDisabled : mdiWrap" :label="t('common.wrap')" :selected="wrap" @click="wrap = !wrap" />
            <MIconButton
              :icon="mdiDownload"
              :label="t('common.download')"
              :disabled="!result?.text"
              @click="downloadText(result!.text, `redacted.${result!.ext}`, 'text/plain')"
            />
            <MButton :icon="copied ? mdiCheck : mdiContentCopy" :disabled="!result?.text" @click="copy()">{{ t('common.copy') }}</MButton>
          </header>

          <Transition name="fade">
            <div v-if="statChips.length" class="stats">
              <MIcon :path="mdiShieldCheckOutline" :size="20" class="ok" />
              <span class="label-large">{{ t('sanitize.masked', { n: result!.total }) }}</span>
              <span v-for="[k, n] in statChips" :key="k" class="stat label-medium">{{ t('sanitize.stat.' + k) }} {{ n }}</span>
            </div>
          </Transition>

          <MTabs v-model="tab" :tabs="tabs" />

          <Transition name="tab-fade" mode="out-in">
            <div v-if="tab === 'result'" key="r" class="pane">
              <CodeEditor
                :model-value="result?.text ?? ''"
                readonly
                :wrap="wrap"
                :empty-icon="mdiShieldLockOutline"
                :empty-text="t('convert.outputEmpty')"
                min-height="420px"
                class="out-editor"
              />
              <div class="row">
                <MButton variant="tonal" :icon="mdiRobotOutline" :disabled="!result?.text" @click="copy(true)">{{ t('sanitize.aiPrompt') }}</MButton>
              </div>
            </div>

            <div v-else-if="tab === 'mapping'" key="m" class="pane">
              <div class="note body-medium">
                <MIcon :path="mdiInformationOutline" :size="20" />
                <span>{{ t('sanitize.mappingNote') }}</span>
              </div>
              <div class="row">
                <span class="spacer" />
                <MButton variant="text" :icon="reveal ? mdiEyeOffOutline : mdiEyeOutline" @click="reveal = !reveal">
                  {{ reveal ? t('common.hide') : t('sanitize.reveal') }}
                </MButton>
              </div>
              <div class="map-table">
                <div class="mrow mhead label-medium">
                  <span>{{ t('sanitize.kind') }}</span>
                  <span>{{ t('sanitize.placeholder') }}</span>
                  <span>{{ t('sanitize.original') }}</span>
                </div>
                <div class="mbody">
                  <div v-for="(e, i) in result?.entries.slice(0, 1000) ?? []" :key="i" class="mrow body-small">
                    <span><span class="kind label-small">{{ t('sanitize.stat.' + e.kind) }}</span></span>
                    <span class="mono" :title="e.masked">{{ e.masked }}</span>
                    <span class="mono orig" :class="{ blur: !reveal }" :title="reveal ? e.original : ''">{{ e.original }}</span>
                  </div>
                  <div v-if="!result?.entries.length" class="empty body-medium muted">{{ t('common.empty') }}</div>
                </div>
              </div>
            </div>

            <div v-else key="s" class="pane">
              <p class="body-medium muted desc">{{ result?.entries.length ? t('sanitize.restoreDesc') : t('sanitize.restoreEmpty') }}</p>
              <CodeEditor v-model="restoreInput" :placeholder="t('sanitize.restorePlaceholder')" min-height="180px" class="restore-in" />
              <Transition name="fade">
                <div v-if="restored" class="stack">
                  <div class="row">
                    <MIcon :path="mdiRestore" :size="20" class="ok" />
                    <span class="label-large">{{ t('sanitize.restored', { n: restored.count }) }}</span>
                    <span class="spacer" />
                    <MButton variant="tonal" :icon="mdiContentCopy" @click="copyText(restored.text)">{{ t('common.copy') }}</MButton>
                  </div>
                  <CodeEditor :model-value="restored.text" readonly min-height="200px" class="restore-out" />
                </div>
              </Transition>
            </div>
          </Transition>
          <IssueList :issues="result?.issues ?? []" />
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.card-title h2 { margin: 0; }
.out { display: flex; flex-direction: column; gap: 12px; }
.out .card-title { margin: 0; gap: 4px; }
.switches { display: grid; grid-template-columns: 1fr 1fr; column-gap: 24px; row-gap: 4px; }
@media (max-width: 720px) { .switches { grid-template-columns: 1fr; } }
.names { margin-top: 16px; }
.sub { margin: 0 0 8px 4px; }
.stats {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border-radius: var(--md-sys-shape-md);
  background: var(--md-sys-color-tertiary-container);
  color: var(--md-sys-color-on-tertiary-container);
}
.stat { padding: 2px 10px; border-radius: var(--md-sys-shape-sm); background: color-mix(in srgb, currentColor 12%, transparent); }
.ok { color: inherit; }
.pane { display: flex; flex-direction: column; gap: 12px; }
.note {
  display: flex;
  gap: 12px;
  padding: 12px 16px;
  border-radius: var(--md-sys-shape-md);
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
}
.note :deep(svg) { flex: none; margin-top: 1px; }
.map-table {
  border-radius: var(--md-sys-shape-lg);
  background: var(--md-sys-color-surface-container-lowest);
  box-shadow: inset 0 0 0 1px var(--md-sys-color-outline-variant);
  overflow: hidden;
}
.mbody { max-height: 480px; overflow: auto; }
.mrow {
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr) minmax(0, 1fr);
  gap: 12px;
  align-items: center;
  padding: 8px 16px;
  border-bottom: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 50%, transparent);
}
.mrow > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mhead { background: var(--md-sys-color-surface-container); color: var(--md-sys-color-on-surface-variant); }
.mono { font-family: var(--md-ref-typeface-mono); }
.kind { padding: 2px 8px; border-radius: var(--md-sys-shape-sm); background: var(--md-sys-color-tertiary-container); color: var(--md-sys-color-on-tertiary-container); }
.orig { transition: filter 250ms linear; }
.orig.blur { filter: blur(5px); user-select: none; }
.empty { padding: 32px; text-align: center; }
.desc { margin: 0; }
.out-editor { height: max(420px, calc(100vh - 420px)); }
@media (max-width: 1100px) { .out-editor { height: 60vh; } }
.restore-in { height: 200px; }
.restore-out { height: 260px; }
.fade-enter-active, .fade-leave-active { transition: opacity 200ms linear, transform 300ms var(--md-sys-motion-emphasized-decel); }
.fade-enter-from, .fade-leave-to { opacity: 0; transform: translateY(-6px); }
.tab-fade-enter-active, .tab-fade-leave-active { transition: opacity 150ms linear, transform 250ms var(--md-sys-motion-emphasized-decel); }
.tab-fade-enter-from { opacity: 0; transform: translateY(8px); }
.tab-fade-leave-to { opacity: 0; }
</style>
