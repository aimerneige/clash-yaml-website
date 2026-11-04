<script setup lang="ts">
import MIcon from './MIcon.vue'
import { vRipple } from '@/directives/ripple'
import { mdiCheck } from '@mdi/js'

defineProps<{
  icon?: string
  selected?: boolean
  description?: string
  disabled?: boolean
  role?: 'menuitem' | 'option' | 'menuitemradio'
  check?: boolean
}>()
const emit = defineEmits<{ select: [] }>()
</script>

<template>
  <button
    v-ripple
    type="button"
    class="m-menu-item state-layer"
    :class="{ selected, 'has-desc': description }"
    :role="role ?? 'menuitem'"
    :aria-selected="role === 'option' ? !!selected : undefined"
    :aria-checked="role === 'menuitemradio' ? !!selected : undefined"
    :disabled="disabled || undefined"
    tabindex="-1"
    @click="emit('select')"
  >
    <MIcon v-if="icon" :path="icon" :size="20" class="lead" />
    <span class="text">
      <span class="body-large label"><slot /></span>
      <span v-if="description" class="body-small desc">{{ description }}</span>
    </span>
    <slot name="trailing" />
    <MIcon v-if="check && selected" :path="mdiCheck" :size="20" class="check" />
  </button>
</template>

<style scoped>
.m-menu-item {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 48px;
  padding: 0 12px 0 16px;
  border: none;
  background: transparent;
  color: var(--md-sys-color-on-surface);
  text-align: start;
  cursor: pointer;
  outline: none;
  border-radius: 0;
}
.m-menu-item.has-desc { padding-top: 8px; padding-bottom: 8px; }
.m-menu-item:focus-visible::before { opacity: var(--md-state-focus); }
.m-menu-item.selected { background: var(--md-sys-color-secondary-container); color: var(--md-sys-color-on-secondary-container); }
.lead { color: var(--md-sys-color-on-surface-variant); }
.selected .lead { color: inherit; }
.text { display: flex; flex-direction: column; flex: 1; min-width: 0; }
.label { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.desc { color: var(--md-sys-color-on-surface-variant); white-space: normal; }
.selected .desc { color: inherit; opacity: 0.8; }
.check { color: inherit; }
.m-menu-item[disabled] { opacity: 0.38; cursor: default; }
</style>
