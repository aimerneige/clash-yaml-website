<script setup lang="ts">
import { computed, ref } from 'vue'
import MIcon from './MIcon.vue'
import { mdiFileDownloadOutline } from '@mdi/js'
import { t } from '@/i18n'

const props = defineProps<{
  modelValue: string
  placeholder?: string
  readonly?: boolean
  emptyIcon?: string
  emptyText?: string
  minHeight?: string
  label?: string
  wrap?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [string]; files: [File[]] }>()

const ta = ref<HTMLTextAreaElement>()
const gutter = ref<HTMLElement>()
const dragging = ref(false)
let dragDepth = 0

const lineCount = computed(() => {
  const s = props.modelValue
  if (!s) return 1
  let n = 1
  for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) === 10) n++
  return n
})
const numbers = computed(() => {
  const n = Math.min(lineCount.value, 100000)
  let out = ''
  for (let i = 1; i <= n; i++) out += i + '\n'
  return out
})
const gutterWidth = computed(() => `${Math.max(2, String(lineCount.value).length) + 2}ch`)

function syncScroll() {
  if (gutter.value && ta.value) gutter.value.style.transform = `translateY(${-ta.value.scrollTop}px)`
}

function onDragEnter(e: DragEvent) {
  if (props.readonly || !e.dataTransfer?.types.includes('Files')) return
  e.preventDefault()
  dragDepth++
  dragging.value = true
}
function onDragLeave() {
  if (--dragDepth <= 0) {
    dragDepth = 0
    dragging.value = false
  }
}
function onDrop(e: DragEvent) {
  if (props.readonly) return
  dragDepth = 0
  dragging.value = false
  const files = Array.from(e.dataTransfer?.files ?? [])
  if (files.length) {
    e.preventDefault()
    emit('files', files)
  }
}

function focus() {
  ta.value?.focus()
}
defineExpose({ focus, el: ta })
</script>

<template>
  <div
    class="code-editor"
    :class="{ readonly, dragging, empty: !modelValue, wrap }"
    :style="{ minHeight }"
    @dragenter="onDragEnter"
    @dragover.prevent
    @dragleave="onDragLeave"
    @drop="onDrop"
  >
    <div class="gutter-wrap" aria-hidden="true" :style="{ width: gutterWidth }" v-if="!wrap && !(readonly && !modelValue)">
      <pre ref="gutter" class="gutter">{{ numbers }}</pre>
    </div>
    <textarea
      ref="ta"
      :value="modelValue"
      :placeholder="readonly ? undefined : placeholder"
      :readonly="readonly"
      :aria-label="label"
      spellcheck="false"
      autocomplete="off"
      autocapitalize="off"
      :wrap="wrap ? 'soft' : 'off'"
      @input="emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
      @scroll="syncScroll"
    />
    <Transition name="fade">
      <div v-if="readonly && !modelValue" class="empty-state">
        <MIcon v-if="emptyIcon" :path="emptyIcon" :size="48" />
        <span class="body-medium">{{ emptyText }}</span>
      </div>
    </Transition>
    <Transition name="fade">
      <div v-if="dragging" class="drop-overlay">
        <MIcon :path="mdiFileDownloadOutline" :size="40" />
        <span class="title-medium">{{ t('common.dropHint') }}</span>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.code-editor {
  position: relative;
  display: flex;
  min-height: 240px;
  height: 100%;
  border-radius: var(--md-sys-shape-lg);
  background: var(--md-sys-color-surface-container-lowest);
  overflow: hidden;
}
/* 描边放在最上层，避免被行号栏遮挡 */
.code-editor::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow: inset 0 0 0 1px var(--md-sys-color-outline-variant);
  pointer-events: none;
  transition: box-shadow 150ms linear;
  z-index: 2;
}
.code-editor:focus-within:not(.readonly)::after { box-shadow: inset 0 0 0 2px var(--md-sys-color-primary); }
.gutter-wrap {
  position: relative;
  flex: none;
  overflow: hidden;
  padding: 12px 0;
  background: var(--md-sys-color-surface-container-low);
  border-right: 1px solid var(--md-sys-color-outline-variant);
}
.gutter {
  position: absolute;
  top: 12px;
  right: 0;
  margin: 0;
  padding: 0 8px 0 0;
  text-align: right;
  font: 400 13px/20px var(--md-ref-typeface-mono);
  color: var(--md-sys-color-outline);
  user-select: none;
  will-change: transform;
}
textarea {
  flex: 1;
  min-width: 0;
  resize: none;
  border: none;
  outline: none;
  margin: 0;
  padding: 12px 16px;
  background: transparent;
  color: var(--md-sys-color-on-surface);
  font: 400 13px/20px var(--md-ref-typeface-mono);
  tab-size: 2;
  white-space: pre;
  overflow: auto;
  caret-color: var(--md-sys-color-primary);
}
.wrap textarea { white-space: pre-wrap; word-break: break-all; }
textarea::placeholder { color: var(--md-sys-color-on-surface-variant); opacity: 0.75; font-family: var(--md-ref-typeface-plain); font-size: 14px; white-space: pre-wrap; }
.empty-state, .drop-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  pointer-events: none;
  color: var(--md-sys-color-on-surface-variant);
  padding: 24px;
  text-align: center;
}
.empty-state :deep(svg) { opacity: 0.5; }
.drop-overlay {
  margin: 8px;
  border-radius: var(--md-sys-shape-md);
  border: 2px dashed var(--md-sys-color-primary);
  background: color-mix(in srgb, var(--md-sys-color-primary-container) 85%, transparent);
  color: var(--md-sys-color-on-primary-container);
  backdrop-filter: blur(2px);
}
.fade-enter-active, .fade-leave-active { transition: opacity 200ms linear; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
</style>
