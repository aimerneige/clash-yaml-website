<script setup lang="ts" generic="T extends string | number">
import MIcon from './MIcon.vue'
import { vRipple } from '@/directives/ripple'
import { mdiCheck } from '@mdi/js'

defineProps<{
  modelValue: T
  options: { value: T; label: string; icon?: string }[]
  label?: string
  dense?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [T] }>()
</script>

<template>
  <div class="m-segmented" :class="{ dense }" role="radiogroup" :aria-label="label">
    <button
      v-for="o in options"
      :key="String(o.value)"
      v-ripple
      type="button"
      role="radio"
      class="seg state-layer label-large"
      :class="{ selected: o.value === modelValue }"
      :aria-checked="o.value === modelValue"
      @click="emit('update:modelValue', o.value)"
    >
      <span class="icon-slot" :class="{ show: o.value === modelValue || o.icon }">
        <Transition name="seg-icon" mode="out-in">
          <MIcon v-if="o.value === modelValue" key="check" :path="mdiCheck" :size="18" />
          <MIcon v-else-if="o.icon" key="icon" :path="o.icon" :size="18" />
        </Transition>
      </span>
      <span class="seg-label">{{ o.label }}</span>
    </button>
  </div>
</template>

<style scoped>
.m-segmented {
  display: flex;
  width: 100%;
  border-radius: var(--md-sys-shape-full);
  box-shadow: inset 0 0 0 1px var(--md-sys-color-outline);
}
.seg {
  flex: 1 1 0;
  min-width: 0;
  height: 40px;
  padding: 0 12px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  background: transparent;
  color: var(--md-sys-color-on-surface);
  cursor: pointer;
  border-left: 1px solid var(--md-sys-color-outline);
  transition: background-color 200ms linear, color 200ms linear;
}
.dense .seg { height: 36px; padding: 0 8px; }
.seg:first-child { border-left: none; border-radius: 999px 0 0 999px; }
.seg:last-child { border-radius: 0 999px 999px 0; }
.seg:only-child { border-radius: 999px; }
.seg:focus-visible { outline: 3px solid var(--md-sys-color-secondary); outline-offset: -3px; }
.seg.selected { background: var(--md-sys-color-secondary-container); color: var(--md-sys-color-on-secondary-container); }
.icon-slot {
  display: inline-flex;
  width: 0;
  overflow: hidden;
  transition: width 300ms var(--md-sys-motion-spring), margin 300ms var(--md-sys-motion-spring);
}
.icon-slot.show { width: 18px; margin-right: 8px; }
.seg-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.seg-icon-enter-active, .seg-icon-leave-active { transition: transform 250ms var(--md-sys-motion-spring), opacity 120ms linear; }
.seg-icon-enter-from, .seg-icon-leave-to { transform: scale(0); opacity: 0; }
</style>
