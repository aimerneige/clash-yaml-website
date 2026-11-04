<script setup lang="ts">
import MIcon from './MIcon.vue'
import { vRipple } from '@/directives/ripple'
import { mdiCheck } from '@mdi/js'

defineProps<{
  selected?: boolean
  icon?: string
  filter?: boolean
  trailingIcon?: string
  disabled?: boolean
  elevated?: boolean
}>()
const emit = defineEmits<{ click: [MouseEvent]; trailing: [] }>()
</script>

<template>
  <button
    v-ripple
    type="button"
    class="m-chip state-layer focus-ring label-large"
    :class="{ selected, 'has-lead': icon || (filter && selected), 'has-trail': trailingIcon }"
    :aria-pressed="filter ? !!selected : undefined"
    :disabled="disabled || undefined"
    @click="emit('click', $event)"
  >
    <span class="lead-slot">
      <Transition name="chip-icon" mode="out-in">
        <MIcon v-if="filter && selected" key="c" :path="mdiCheck" :size="18" />
        <MIcon v-else-if="icon" key="i" :path="icon" :size="18" />
      </Transition>
    </span>
    <span class="chip-label"><slot /></span>
    <span v-if="trailingIcon" class="trail" role="button" tabindex="-1" @click.stop="emit('trailing')">
      <MIcon :path="trailingIcon" :size="18" />
    </span>
  </button>
</template>

<style scoped>
.m-chip {
  display: inline-flex;
  align-items: center;
  height: 32px;
  padding: 0 16px;
  border: none;
  border-radius: var(--md-sys-shape-sm);
  box-shadow: inset 0 0 0 1px var(--md-sys-color-outline-variant);
  background: transparent;
  color: var(--md-sys-color-on-surface-variant);
  cursor: pointer;
  white-space: nowrap;
  flex: none;
  transition: background-color 200ms linear, padding 300ms var(--md-sys-motion-spring), transform 300ms var(--md-sys-motion-spring), border-radius 300ms var(--md-sys-motion-spring);
}
.m-chip:active:not([disabled]) { transform: scale(0.95); border-radius: var(--md-sys-shape-md); transition-duration: 120ms; }
.m-chip.has-lead { padding-left: 8px; }
.m-chip.has-trail { padding-right: 8px; }
.m-chip.selected {
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
  box-shadow: none;
}
.m-chip[disabled] { opacity: 0.38; cursor: default; }
.lead-slot { display: inline-flex; width: 0; transition: width 300ms var(--md-sys-motion-spring), margin 300ms var(--md-sys-motion-spring); overflow: hidden; }
.has-lead .lead-slot { width: 18px; margin-right: 8px; }
.trail { display: inline-grid; place-items: center; margin-left: 8px; border-radius: 50%; }
.trail:hover { background: color-mix(in srgb, currentColor 12%, transparent); }
.chip-icon-enter-active, .chip-icon-leave-active { transition: transform 250ms var(--md-sys-motion-spring), opacity 120ms linear; }
.chip-icon-enter-from, .chip-icon-leave-to { transform: scale(0); opacity: 0; }
</style>
