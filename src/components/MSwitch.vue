<script setup lang="ts">
import { useId } from 'vue'
import MIcon from './MIcon.vue'
import { mdiCheck, mdiClose } from '@mdi/js'

defineProps<{ modelValue: boolean; label?: string; description?: string; disabled?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [boolean] }>()
const id = useId()
</script>

<template>
  <label class="m-switch-row" :class="{ disabled }" :for="id">
    <span v-if="label" class="text">
      <span class="body-large">{{ label }}</span>
      <span v-if="description" class="body-medium desc">{{ description }}</span>
    </span>
    <button
      :id="id"
      type="button"
      role="switch"
      class="m-switch"
      :class="{ on: modelValue }"
      :aria-checked="modelValue"
      :disabled="disabled"
      @click="emit('update:modelValue', !modelValue)"
    >
      <span class="handle-wrap">
        <span class="handle">
          <MIcon :path="modelValue ? mdiCheck : mdiClose" :size="16" class="ic" />
        </span>
      </span>
    </button>
  </label>
</template>

<style scoped>
.m-switch-row {
  display: flex;
  align-items: center;
  gap: 16px;
  min-height: 48px;
  cursor: pointer;
}
.m-switch-row.disabled { opacity: 0.38; cursor: default; }
.text { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.desc { color: var(--md-sys-color-on-surface-variant); }
.m-switch {
  position: relative;
  flex: none;
  width: 52px;
  height: 32px;
  padding: 0;
  border-radius: 16px;
  border: 2px solid var(--md-sys-color-outline);
  background: var(--md-sys-color-surface-container-highest);
  cursor: inherit;
  transition: background-color 200ms linear, border-color 200ms linear;
}
.m-switch.on { background: var(--md-sys-color-primary); border-color: var(--md-sys-color-primary); }
.m-switch:focus-visible { outline: 3px solid var(--md-sys-color-secondary); outline-offset: 2px; }
.handle-wrap {
  position: absolute;
  top: 50%;
  left: 14px;
  width: 0;
  height: 0;
  transition: left 350ms var(--md-sys-motion-spring);
}
.on .handle-wrap { left: 34px; }
.handle {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 24px;
  height: 24px;
  margin: -12px 0 0 -12px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--md-sys-color-outline);
  transform: scale(0.67);
  transition: transform 300ms var(--md-sys-motion-spring), background-color 200ms linear;
}
.handle::before {
  content: '';
  position: absolute;
  inset: -8px;
  border-radius: 50%;
  background: var(--md-sys-color-on-surface);
  opacity: 0;
  transition: opacity 150ms linear;
}
.on .handle::before { background: var(--md-sys-color-primary); }
.m-switch:hover .handle::before { opacity: 0.08; }
.m-switch:active .handle::before { opacity: 0.12; }
.on .handle { background: var(--md-sys-color-on-primary); transform: scale(1); }
.m-switch:active .handle { transform: scale(1.17); }
.ic { position: relative; color: var(--md-sys-color-surface-container-highest); opacity: 0; transition: opacity 150ms linear; }
.on .ic { color: var(--md-sys-color-on-primary-container); opacity: 1; }
</style>
