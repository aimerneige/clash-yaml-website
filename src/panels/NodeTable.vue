<script setup lang="ts">
import { computed, ref } from 'vue'
import MTextField from '@/components/MTextField.vue'
import MIcon from '@/components/MIcon.vue'
import NodeDetailDialog from './NodeDetailDialog.vue'
import { t, locale } from '@/i18n'
import { flagOf, isInsecure, regionName, type ProcessedProxy } from '@/core'
import { mdiMagnify, mdiServerOff, mdiShieldAlertOutline } from '@mdi/js'
import { vTooltip } from '@/directives/tooltip'

const props = defineProps<{ list: ProcessedProxy[]; showSource?: boolean }>()
const q = ref('')
const LIMIT = 800
const selectedNode = ref<ProcessedProxy | null>(null)
const detailOpen = ref(false)

function openDetail(node: ProcessedProxy) {
  selectedNode.value = node
  detailOpen.value = true
}

const filtered = computed(() => {
  const s = q.value.trim().toLowerCase()
  if (!s) return props.list
  return props.list.filter(
    (x) => x.proxy.name.toLowerCase().includes(s) || x.proxy.type.includes(s) || String(x.proxy.server).toLowerCase().includes(s) || (x.source ?? '').toLowerCase().includes(s),
  )
})
const shown = computed(() => filtered.value.slice(0, LIMIT))
</script>

<template>
  <div class="node-table">
    <MTextField v-model="q" :label="t('nodes.search')" :icon="mdiMagnify" dense />
    <div class="table" :class="{ src: showSource }" role="table">
      <div class="tr th label-medium" role="row">
        <span role="columnheader">{{ t('nodes.name') }}</span>
        <span role="columnheader">{{ t('nodes.type') }}</span>
        <span role="columnheader" class="hide-sm">{{ t('nodes.server') }}</span>
        <span role="columnheader" class="hide-sm">{{ t('nodes.region') }}</span>
        <span v-if="showSource" role="columnheader" class="hide-sm">{{ t('nodes.source') }}</span>
      </div>
      <div class="tbody">
        <div
          v-for="(x, i) in shown"
          :key="i + x.proxy.name"
          class="tr row-btn body-medium"
          role="row"
          tabindex="0"
          @click="openDetail(x)"
          @keydown.enter.prevent="openDetail(x)"
          @keydown.space.prevent="openDetail(x)"
        >
          <span role="cell" class="name" :title="x.proxy.name">
            <span v-if="isInsecure(x.proxy)" v-tooltip="t('nodes.insecure')" class="warn" tabindex="0" @click.stop><MIcon :path="mdiShieldAlertOutline" :size="16" /></span>{{ x.proxy.name }}
          </span>
          <span role="cell"><span class="type label-small">{{ x.proxy.type }}</span></span>
          <span role="cell" class="mono hide-sm" :title="`${x.proxy.server}:${x.proxy.port}`">{{ x.proxy.server }}:{{ x.proxy.port }}</span>
          <span role="cell" class="hide-sm">{{ x.region ? `${flagOf(x.region)} ${regionName(x.region, locale)}` : t('nodes.unknownRegion') }}</span>
          <span v-if="showSource" role="cell" class="hide-sm muted">{{ x.source }}</span>
        </div>
        <div v-if="!filtered.length" class="empty">
          <MIcon :path="mdiServerOff" :size="40" />
          <span class="body-medium">{{ t('common.empty') }}</span>
        </div>
      </div>
    </div>
    <div class="label-medium muted foot">{{ t('nodes.total', { n: filtered.length }) }}<template v-if="filtered.length > LIMIT"> · {{ LIMIT }}+</template></div>
    <NodeDetailDialog v-model:open="detailOpen" :node="selectedNode" :show-source="showSource" />
  </div>
</template>

<style scoped>
.node-table { display: flex; flex-direction: column; gap: 12px; min-height: 0; height: 100%; --label-bg: var(--md-sys-color-surface-container-low); }
.table {
  flex: 1;
  min-height: 240px;
  display: flex;
  flex-direction: column;
  border-radius: var(--md-sys-shape-lg);
  background: var(--md-sys-color-surface-container-lowest);
  box-shadow: inset 0 0 0 1px var(--md-sys-color-outline-variant);
  overflow: hidden;
}
.tbody { flex: 1; overflow: auto; max-height: 560px; }
.tr {
  display: grid;
  grid-template-columns: minmax(0, 2.4fr) 92px minmax(0, 1.6fr) minmax(0, 1fr);
  gap: 12px;
  align-items: center;
  padding: 8px 16px;
  min-height: 44px;
  border-bottom: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 50%, transparent);
}
.src .tr { grid-template-columns: minmax(0, 2.2fr) 92px minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1fr); }
.tbody .tr:hover { background: color-mix(in srgb, var(--md-sys-color-on-surface) 4%, transparent); }
.tbody .row-btn { cursor: pointer; }
.tbody .row-btn:focus-visible {
  background: color-mix(in srgb, var(--md-sys-color-primary) 8%, transparent);
  box-shadow: inset 0 0 0 2px var(--md-sys-color-primary);
}
.th { color: var(--md-sys-color-on-surface-variant); background: var(--md-sys-color-surface-container); min-height: 40px; }
.tr > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.warn { display: inline-flex; vertical-align: -3px; margin-right: 6px; color: var(--md-sys-color-error); }
.mono { font-family: var(--md-ref-typeface-mono); font-size: 12px; color: var(--md-sys-color-on-surface-variant); }
.type {
  display: inline-block;
  padding: 2px 8px;
  border-radius: var(--md-sys-shape-sm);
  background: var(--md-sys-color-tertiary-container);
  color: var(--md-sys-color-on-tertiary-container);
  text-transform: uppercase;
}
.empty { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 48px 16px; color: var(--md-sys-color-on-surface-variant); }
.empty :deep(svg) { opacity: 0.5; }
.foot { padding: 0 4px; }
@media (max-width: 640px) {
  .tr, .src .tr { grid-template-columns: minmax(0, 1fr) 92px; }
  .hide-sm { display: none; }
}
</style>
