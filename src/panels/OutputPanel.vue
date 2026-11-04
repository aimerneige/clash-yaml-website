<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import CodeEditor from '@/components/CodeEditor.vue'
import MTabs from '@/components/MTabs.vue'
import MButton from '@/components/MButton.vue'
import MIconButton from '@/components/MIconButton.vue'
import IssueList from './IssueList.vue'
import NodeTable from './NodeTable.vue'
import { t } from '@/i18n'
import type { Issue, ProcessedProxy } from '@/core'
import { copyText, downloadText } from '@/composables/io'
import { mdiContentCopy, mdiCheck, mdiDownload, mdiTextBoxOutline, mdiServerNetwork, mdiWrap, mdiWrapDisabled, mdiCodeTags } from '@mdi/js'

const props = defineProps<{
  text: string
  issues: Issue[]
  list?: ProcessedProxy[]
  filename: string
  mime: string
  showSource?: boolean
}>()

const tab = ref<'config' | 'nodes'>('config')
const copied = ref(false)
const wrap = ref(false)
const tabs = computed(() => [
  { value: 'config' as const, label: t('convert.tabConfig'), icon: mdiTextBoxOutline },
  ...(props.list ? [{ value: 'nodes' as const, label: t('convert.tabNodes'), icon: mdiServerNetwork, badge: props.list.length }] : []),
])

let timer = 0
async function copy() {
  if (!props.text) return
  if (await copyText(props.text)) {
    copied.value = true
    clearTimeout(timer)
    timer = window.setTimeout(() => (copied.value = false), 1600)
  }
}

function onKey(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'c') {
    e.preventDefault()
    copy()
  }
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <section class="card output-panel">
    <header class="card-title">
      <h2 class="title-large">{{ t('common.output') }}</h2>
      <span class="spacer" />
      <MIconButton :icon="wrap ? mdiWrapDisabled : mdiWrap" :label="t('common.wrap')" :selected="wrap" @click="wrap = !wrap" />
      <MButton variant="outlined" :icon="mdiDownload" :disabled="!text" class="hide-xs" @click="downloadText(text, filename, mime)">
        {{ t('common.download') }}
      </MButton>
      <MIconButton :icon="mdiDownload" :label="t('common.download')" :disabled="!text" class="show-xs" @click="downloadText(text, filename, mime)" />
      <MButton :icon="copied ? mdiCheck : mdiContentCopy" :disabled="!text" @click="copy">{{ t('common.copy') }}</MButton>
    </header>
    <MTabs v-if="tabs.length > 1" v-model="tab" :tabs="tabs" />
    <div class="body">
      <Transition name="tab-fade" mode="out-in">
        <CodeEditor
          v-if="tab === 'config'"
          :model-value="text"
          readonly
          :wrap="wrap"
          :label="t('common.output')"
          :empty-icon="mdiCodeTags"
          :empty-text="t('convert.outputEmpty')"
          min-height="420px"
          class="out-editor"
        />
        <NodeTable v-else :list="list ?? []" :show-source="showSource" />
      </Transition>
    </div>
    <IssueList :issues="issues" />
    <slot />
  </section>
</template>

<style scoped>
.output-panel { display: flex; flex-direction: column; gap: 12px; }
.card-title { margin: 0; gap: 8px; }
.card-title h2 { margin: 0; }
.body { flex: 1; display: flex; flex-direction: column; min-height: 0; }
.body > * { flex: 1; }
.show-xs { display: none; }
.out-editor { height: max(420px, calc(100vh - 300px)); flex: none !important; }
@media (max-width: 1100px) { .out-editor { height: 60vh; } }
@media (max-width: 520px) {
  .hide-xs { display: none; }
  .show-xs { display: inline-grid; }
}
.tab-fade-enter-active, .tab-fade-leave-active { transition: opacity 150ms linear, transform 250ms var(--md-sys-motion-emphasized-decel); }
.tab-fade-enter-from { opacity: 0; transform: translateY(8px); }
.tab-fade-leave-to { opacity: 0; }
</style>
