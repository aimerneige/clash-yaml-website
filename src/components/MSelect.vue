<script setup lang="ts" generic="T extends string | number">
import { computed, ref, useId } from 'vue'
import MIcon from './MIcon.vue'
import MMenu from './MMenu.vue'
import MMenuItem from './MMenuItem.vue'
import { mdiMenuDown } from '@mdi/js'

export interface SelectOption<V> {
  value: V
  label: string
  description?: string
  icon?: string
}

const props = defineProps<{
  modelValue: T
  options: SelectOption<T>[]
  label: string
  icon?: string
  supporting?: string
}>()
const emit = defineEmits<{ 'update:modelValue': [T] }>()

const open = ref(false)
const trigger = ref<HTMLElement>()
const id = useId()
const current = computed(() => props.options.find((o) => o.value === props.modelValue))

function pick(v: T) {
  emit('update:modelValue', v)
  open.value = false
  trigger.value?.focus()
}

function onKey(e: KeyboardEvent) {
  if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
    e.preventDefault()
    open.value = true
  }
}
</script>

<template>
  <div class="m-select" :class="{ open }">
    <button
      ref="trigger"
      type="button"
      class="field"
      role="combobox"
      :aria-expanded="open"
      :aria-controls="id"
      :aria-label="label"
      @click="open = !open"
      @keydown="onKey"
    >
      <MIcon v-if="icon || current?.icon" :path="(current?.icon ?? icon)!" :size="20" class="lead" />
      <span class="value body-large">{{ current?.label ?? '' }}</span>
      <MIcon :path="mdiMenuDown" class="arrow" />
      <span class="label body-small">{{ label }}</span>
      <span class="outline" />
    </button>
    <div v-if="supporting" class="supporting body-small">{{ supporting }}</div>
    <MMenu :id="id" v-model:open="open" :anchor="trigger" match-width>
      <MMenuItem
        v-for="o in options"
        :key="String(o.value)"
        role="option"
        :icon="o.icon"
        :selected="o.value === modelValue"
        :description="o.description"
        check
        @select="pick(o.value)"
      >
        {{ o.label }}
      </MMenuItem>
    </MMenu>
  </div>
</template>

<style scoped>
.m-select { position: relative; min-width: 0; }
.field {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  height: 56px;
  padding: 0 12px 0 16px;
  background: transparent;
  border: none;
  border-radius: var(--md-sys-shape-xs);
  color: var(--md-sys-color-on-surface);
  cursor: pointer;
  text-align: start;
  outline: none;
}
.outline {
  position: absolute;
  inset: 0;
  border: 1px solid var(--md-sys-color-outline);
  border-radius: inherit;
  pointer-events: none;
  transition: border-color var(--md-sys-motion-short) linear, border-width var(--md-sys-motion-short) linear;
}
.field:hover .outline { border-color: var(--md-sys-color-on-surface); }
.field:focus-visible .outline, .open .field .outline { border: 2px solid var(--md-sys-color-primary); }
.label {
  position: absolute;
  top: -8px;
  left: 12px;
  padding: 0 4px;
  background: var(--label-bg, var(--md-sys-color-surface-container-low));
  color: var(--md-sys-color-on-surface-variant);
  white-space: nowrap;
  max-width: calc(100% - 24px);
  overflow: hidden;
  text-overflow: ellipsis;
}
.open .label, .field:focus-visible .label { color: var(--md-sys-color-primary); }
.value { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lead { color: var(--md-sys-color-on-surface-variant); }
.arrow { color: var(--md-sys-color-on-surface-variant); transition: transform 300ms var(--md-sys-motion-spring); }
.open .arrow { transform: rotate(180deg); color: var(--md-sys-color-primary); }
.supporting { padding: 4px 16px 0; color: var(--md-sys-color-on-surface-variant); }
</style>
