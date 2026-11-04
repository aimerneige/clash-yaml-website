<script setup lang="ts" generic="T extends string">
import { nextTick, onMounted, ref, watch } from 'vue'
import MIcon from './MIcon.vue'
import { vRipple } from '@/directives/ripple'

const props = defineProps<{ modelValue: T; tabs: { value: T; label: string; icon?: string; badge?: string | number }[] }>()
const emit = defineEmits<{ 'update:modelValue': [T] }>()
const root = ref<HTMLElement>()
const ind = ref({ left: 0, width: 0 })

function measure() {
  const el = root.value?.querySelector<HTMLElement>('.tab.active .tab-inner')
  const r = root.value?.getBoundingClientRect()
  if (!el || !r) return
  const b = el.getBoundingClientRect()
  ind.value = { left: b.left - r.left + root.value!.scrollLeft, width: b.width }
}
onMounted(() => {
  measure()
  new ResizeObserver(measure).observe(root.value!)
})
watch(() => [props.modelValue, props.tabs.map((t) => t.label + t.badge).join()], () => nextTick(measure))

function onKey(e: KeyboardEvent) {
  const i = props.tabs.findIndex((t) => t.value === props.modelValue)
  let n = -1
  if (e.key === 'ArrowRight') n = (i + 1) % props.tabs.length
  if (e.key === 'ArrowLeft') n = (i - 1 + props.tabs.length) % props.tabs.length
  if (n >= 0) {
    e.preventDefault()
    emit('update:modelValue', props.tabs[n].value)
    nextTick(() => root.value?.querySelector<HTMLElement>('.tab.active')?.focus())
  }
}
</script>

<template>
  <div ref="root" class="m-tabs" role="tablist" @keydown="onKey">
    <button
      v-for="tab in tabs"
      :key="tab.value"
      v-ripple
      type="button"
      role="tab"
      class="tab state-layer title-small"
      :class="{ active: tab.value === modelValue }"
      :aria-selected="tab.value === modelValue"
      :tabindex="tab.value === modelValue ? 0 : -1"
      @click="emit('update:modelValue', tab.value)"
    >
      <span class="tab-inner">
        <MIcon v-if="tab.icon" :path="tab.icon" :size="20" />
        {{ tab.label }}
        <span v-if="tab.badge !== undefined && tab.badge !== '' && tab.badge !== 0" class="badge label-small">{{ tab.badge }}</span>
      </span>
    </button>
    <span class="indicator" :style="{ transform: `translateX(${ind.left}px)`, width: ind.width + 'px' }" />
  </div>
</template>

<style scoped>
.m-tabs {
  position: relative;
  display: flex;
  border-bottom: 1px solid var(--md-sys-color-surface-variant);
  overflow-x: auto;
  scrollbar-width: none;
}
.tab {
  flex: 1 0 auto;
  height: 48px;
  padding: 0 16px;
  border: none;
  background: transparent;
  color: var(--md-sys-color-on-surface-variant);
  cursor: pointer;
  outline: none;
}
.tab:focus-visible::before { opacity: var(--md-state-focus); }
.tab.active { color: var(--md-sys-color-primary); }
.tab-inner { display: inline-flex; align-items: center; gap: 8px; height: 100%; }
.badge {
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 8px;
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
  display: inline-grid;
  place-items: center;
}
.active .badge { background: var(--md-sys-color-primary); color: var(--md-sys-color-on-primary); }
.indicator {
  position: absolute;
  left: 0;
  bottom: 0;
  height: 3px;
  border-radius: 3px 3px 0 0;
  background: var(--md-sys-color-primary);
  transition: transform 400ms var(--md-sys-motion-spring), width 400ms var(--md-sys-motion-spring);
}
</style>
