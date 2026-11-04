<script setup lang="ts">
import { computed } from 'vue'
import CodeEditor from '@/components/CodeEditor.vue'
import MIconButton from '@/components/MIconButton.vue'
import MChip from '@/components/MChip.vue'
import IssueList from './IssueList.vue'
import { t } from '@/i18n'
import type { ParseResult } from '@/core'
import { mdiContentPaste, mdiFolderOpenOutline, mdiBroom, mdiTextBoxCheckOutline, mdiHelpCircleOutline, mdiFlaskOutline } from '@mdi/js'
import { pickFiles, readClipboard, readFiles } from '@/composables/io'
import { toast } from '@/composables/snackbar'

const text = defineModel<string>({ required: true })
const props = defineProps<{ result?: ParseResult; placeholder?: string; title?: string; sample?: string; minHeight?: string }>()

const detected = computed(() => {
  const r = props.result
  if (!r || r.format === 'empty') return null
  return { ok: r.format !== 'unknown', label: r.format === 'unknown' ? t('format.unknown') : t('convert.detected', { format: t('format.' + r.format) }) }
})

async function paste() {
  const s = await readClipboard()
  if (s != null) text.value = s
}

async function load(files: File[]) {
  const list = await readFiles(files)
  if (!list.length) return
  text.value = list.map((f) => f.text).join('\n')
  toast(t('common.fileLoaded', { name: list.map((f) => f.name).join(', ') }))
}

async function open() {
  load(await pickFiles(true))
}

function clear() {
  const prev = text.value
  text.value = ''
  toast(t('common.cleared'), { action: { label: t('common.undo'), run: () => (text.value = prev) } })
}
</script>

<template>
  <section class="card input-panel">
    <header class="card-title">
      <h2 class="title-large">{{ title ?? t('common.input') }}</h2>
      <span class="spacer" />
      <MIconButton v-if="sample" :icon="mdiFlaskOutline" :label="t('convert.sample')" @click="text = sample" />
      <MIconButton :icon="mdiContentPaste" :label="t('common.paste')" @click="paste" />
      <MIconButton :icon="mdiFolderOpenOutline" :label="t('common.openFile')" @click="open" />
      <MIconButton :icon="mdiBroom" :label="t('common.clear')" :disabled="!text" @click="clear" />
    </header>
    <CodeEditor v-model="text" :placeholder="placeholder" :label="title ?? t('common.input')" :min-height="minHeight ?? '320px'" @files="load" />
    <div class="status row">
      <Transition name="pop" mode="out-in">
        <MChip v-if="detected" :key="detected.label" :icon="detected.ok ? mdiTextBoxCheckOutline : mdiHelpCircleOutline" :selected="detected.ok">
          {{ detected.label }}
        </MChip>
      </Transition>
      <span v-if="result && result.proxies.length" class="label-large muted">{{ t('common.nodes', { n: result.proxies.length }) }}</span>
    </div>
    <IssueList v-if="result" :issues="result.issues" />
  </section>
</template>

<style scoped>
.input-panel { display: flex; flex-direction: column; gap: 12px; }
.card-title { margin: 0; gap: 4px; }
.card-title h2 { margin: 0; }
.status { min-height: 32px; }
.status:empty { display: none; }
.pop-enter-active { transition: transform 300ms var(--md-sys-motion-spring), opacity 150ms linear; }
.pop-leave-active { transition: opacity 100ms linear; }
.pop-enter-from { transform: scale(0.8); opacity: 0; }
.pop-leave-to { opacity: 0; }
</style>
