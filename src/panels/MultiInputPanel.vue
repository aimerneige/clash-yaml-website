<script setup lang="ts">
import { computed } from 'vue'
import CodeEditor from '@/components/CodeEditor.vue'
import MButton from '@/components/MButton.vue'
import MIcon from '@/components/MIcon.vue'
import MIconButton from '@/components/MIconButton.vue'
import MChip from '@/components/MChip.vue'
import IssueList from './IssueList.vue'
import { t } from '@/i18n'
import type { Issue, ParseResult } from '@/core'
import {
  mdiContentPaste, mdiFolderOpenOutline, mdiBroom, mdiTextBoxCheckOutline, mdiHelpCircleOutline, mdiFlaskOutline,
  mdiPlus, mdiClose, mdiFileDocumentOutline, mdiAlertCircleOutline,
} from '@mdi/js'
import { pickFiles, readClipboard, readFiles } from '@/composables/io'
import { toast } from '@/composables/snackbar'

export interface InputItem {
  id: number
  name: string
  text: string
}

export interface ParsedInputItem {
  item: InputItem
  label: string
  result: ParseResult
}

const items = defineModel<InputItem[]>({ required: true })
const activeId = defineModel<number>('activeId', { required: true })
const props = defineProps<{
  parsedList: ParsedInputItem[]
  placeholder?: string
  sample?: string
  minHeight?: string
}>()

let nextSeq = 100
function allocId() {
  const max = items.value.reduce((m, x) => Math.max(m, x.id), nextSeq)
  nextSeq = max + 1
  return nextSeq
}

const activeIndex = computed(() => {
  const idx = items.value.findIndex((x) => x.id === activeId.value)
  return idx >= 0 ? idx : 0
})

const activeItem = computed(() => items.value[activeIndex.value] ?? items.value[0])
const activeParsed = computed(() => props.parsedList[activeIndex.value] ?? props.parsedList[0])

const showTabs = computed(() => items.value.length > 1 || !!items.value[0]?.name)
const hasAnyContent = computed(() => items.value.some((x) => x.text.trim() || x.name))
const totalNodes = computed(() => props.parsedList.reduce((sum, p) => sum + p.result.proxies.length, 0))

const detected = computed(() => {
  const r = activeParsed.value?.result
  if (!r || r.format === 'empty') return null
  return {
    ok: r.format !== 'unknown',
    label: r.format === 'unknown' ? t('format.unknown') : t('convert.detected', { format: t('format.' + r.format) }),
  }
})

const mergedIssues = computed<Issue[]>(() => {
  if (props.parsedList.length <= 1) return activeParsed.value?.result.issues ?? []
  const out: Issue[] = []
  for (const p of props.parsedList) {
    for (const iss of p.result.issues) {
      out.push({ ...iss, detail: iss.detail ? `[${p.label}] ${iss.detail}` : p.label })
    }
  }
  return out
})

function addTab(name = '', text = '') {
  const id = allocId()
  items.value = [...items.value, { id, name, text }]
  activeId.value = id
}

function removeTab(index: number) {
  const target = items.value[index]
  if (!target) return
  const label = target.name || t('convert.inputTab', { n: index + 1 })
  if (items.value.length === 1) {
    const snapshot = { ...target }
    items.value = [{ id: target.id, name: '', text: '' }]
    if (snapshot.text || snapshot.name) {
      toast(t('common.cleared'), {
        action: { label: t('common.undo'), run: () => (items.value = [snapshot]) },
      })
    }
    return
  }
  const next = [...items.value]
  next.splice(index, 1)
  items.value = next
  if (activeId.value === target.id) {
    activeId.value = next[Math.min(index, next.length - 1)].id
  }
  if (target.text.trim() || target.name) {
    toast(t('convert.removedInput', { name: label }), {
      action: {
        label: t('common.undo'),
        run: () => {
          const restored = [...items.value]
          restored.splice(Math.min(index, restored.length), 0, target)
          items.value = restored
          activeId.value = target.id
        },
      },
    })
  }
}

async function paste() {
  const s = await readClipboard()
  if (s != null && activeItem.value) activeItem.value.text = s
}

function loadSample() {
  if (!props.sample || !activeItem.value) return
  activeItem.value.text = props.sample
}

async function loadFiles(files: File[]) {
  const loaded = await readFiles(files)
  if (!loaded.length) return
  const next = items.value.map((x) => ({ ...x }))
  let focusId = activeId.value
  for (const f of loaded) {
    const empty = next.find((x) => !x.text.trim() && !x.name)
    if (empty) {
      empty.name = f.name
      empty.text = f.text
      focusId = empty.id
    } else {
      const id = allocId()
      next.push({ id, name: f.name, text: f.text })
      focusId = id
    }
  }
  items.value = next
  activeId.value = focusId
  toast(t('common.fileLoaded', { name: loaded.map((f) => f.name).join(', ') }))
}

async function openFiles() {
  await loadFiles(await pickFiles(true))
}

function clearAll() {
  const snapshot = items.value.map((x) => ({ ...x }))
  const prevActive = activeId.value
  const freshId = allocId()
  items.value = [{ id: freshId, name: '', text: '' }]
  activeId.value = freshId
  toast(t('common.cleared'), {
    action: {
      label: t('common.undo'),
      run: () => {
        items.value = snapshot
        activeId.value = prevActive
      },
    },
  })
}
</script>

<template>
  <section class="card input-panel">
    <header class="card-title">
      <h2 class="title-large">{{ t('common.input') }}</h2>
      <span class="spacer" />
      <MButton variant="tonal" size="sm" :icon="mdiPlus" @click="addTab()">{{ t('convert.addInput') }}</MButton>
      <MIconButton v-if="sample" :icon="mdiFlaskOutline" :label="t('convert.sample')" @click="loadSample" />
      <MIconButton :icon="mdiContentPaste" :label="t('common.paste')" @click="paste" />
      <MIconButton :icon="mdiFolderOpenOutline" :label="t('common.openFile')" @click="openFiles" />
      <MIconButton :icon="mdiBroom" :label="t('common.clear')" :disabled="!hasAnyContent" @click="clearAll" />
    </header>

    <div v-if="showTabs" class="file-tabs" role="tablist">
      <div
        v-for="(p, i) in parsedList"
        :key="p.item.id"
        role="tab"
        tabindex="0"
        class="file-tab label-large"
        :class="{ active: p.item.id === activeItem?.id, warn: p.result.format === 'unknown' || p.result.issues.length > 0 }"
        :aria-selected="p.item.id === activeItem?.id"
        @click="activeId = p.item.id"
        @keydown.enter.prevent="activeId = p.item.id"
      >
        <MIcon
          :path="p.result.format === 'unknown' || p.result.issues.length > 0 ? mdiAlertCircleOutline : mdiFileDocumentOutline"
          :size="16"
          class="ft-ic"
        />
        <span class="ft-name" :title="p.label">{{ p.label }}</span>
        <span v-if="p.result.proxies.length" class="ft-count label-small">{{ p.result.proxies.length }}</span>
        <button
          type="button"
          class="ft-close"
          :aria-label="t('convert.removeInput', { name: p.label })"
          :title="t('convert.removeInput', { name: p.label })"
          @click.stop="removeTab(i)"
        >
          <MIcon :path="mdiClose" :size="14" />
        </button>
      </div>
    </div>

    <CodeEditor
      v-if="activeItem"
      v-model="activeItem.text"
      :placeholder="placeholder"
      :label="activeParsed?.label ?? t('common.input')"
      :min-height="minHeight ?? '320px'"
      @files="loadFiles"
    />

    <div class="status row">
      <Transition name="pop" mode="out-in">
        <MChip v-if="detected" :key="detected.label" :icon="detected.ok ? mdiTextBoxCheckOutline : mdiHelpCircleOutline" :selected="detected.ok">
          {{ detected.label }}
        </MChip>
      </Transition>
      <span v-if="activeParsed && activeParsed.result.proxies.length" class="label-large muted">
        {{ t('common.nodes', { n: activeParsed.result.proxies.length }) }}
      </span>
      <span v-if="items.length > 1" class="spacer" />
      <span v-if="items.length > 1 && totalNodes" class="label-large total-badge">
        {{ t('convert.multiSummary', { files: items.length, nodes: totalNodes }) }}
      </span>
    </div>

    <IssueList :issues="mergedIssues" />
  </section>
</template>

<style scoped>
.input-panel { display: flex; flex-direction: column; gap: 12px; }
.card-title { margin: 0; gap: 4px; flex-wrap: wrap; }
.card-title h2 { margin: 0; }
.file-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.file-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 220px;
  height: 34px;
  padding: 0 6px 0 10px;
  border-radius: var(--md-sys-shape-sm);
  background: var(--md-sys-color-surface-container);
  color: var(--md-sys-color-on-surface-variant);
  box-shadow: inset 0 0 0 1px var(--md-sys-color-outline-variant);
  cursor: pointer;
  user-select: none;
  transition: background-color 150ms linear, color 150ms linear, box-shadow 150ms linear;
}
.file-tab:hover { background: var(--md-sys-color-surface-container-high); }
.file-tab.active {
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
  box-shadow: inset 0 0 0 1.5px var(--md-sys-color-primary);
}
.file-tab.warn .ft-ic { color: var(--md-sys-color-error); }
.ft-ic { flex: none; }
.ft-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ft-count {
  flex: none;
  padding: 0 6px;
  border-radius: var(--md-sys-shape-full);
  background: color-mix(in srgb, currentColor 14%, transparent);
}
.ft-close {
  flex: none;
  width: 22px;
  height: 22px;
  padding: 0;
  border: none;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: transparent;
  color: inherit;
  opacity: 0.7;
  cursor: pointer;
}
.ft-close:hover { opacity: 1; background: color-mix(in srgb, currentColor 14%, transparent); }
.status { min-height: 32px; }
.status:empty { display: none; }
.total-badge { color: var(--md-sys-color-primary); }
.pop-enter-active { transition: transform 300ms var(--md-sys-motion-spring), opacity 150ms linear; }
.pop-leave-active { transition: opacity 100ms linear; }
.pop-enter-from { transform: scale(0.8); opacity: 0; }
.pop-leave-to { opacity: 0; }
</style>
