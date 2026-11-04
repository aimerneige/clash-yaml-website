<script setup lang="ts">
import MIcon from './MIcon.vue'
import { vRipple } from '@/directives/ripple'
import { vTooltip } from '@/directives/tooltip'

withDefaults(
  defineProps<{
    icon: string
    label: string
    variant?: 'standard' | 'filled' | 'tonal' | 'outlined'
    selected?: boolean
    disabled?: boolean
    href?: string
    size?: 'sm' | 'md'
  }>(),
  { variant: 'standard', size: 'md' },
)
</script>

<template>
  <component
    :is="href ? 'a' : 'button'"
    v-ripple
    v-tooltip="label"
    :href="href"
    :target="href ? '_blank' : undefined"
    :rel="href ? 'noopener noreferrer' : undefined"
    :type="href ? undefined : 'button'"
    :disabled="disabled || undefined"
    :aria-pressed="selected ?? undefined"
    class="m-icon-btn state-layer focus-ring"
    :class="[variant, size, { selected }]"
  >
    <Transition name="icon-swap" mode="out-in">
      <MIcon :key="icon" :path="icon" :size="size === 'sm' ? 20 : 24" />
    </Transition>
  </component>
</template>

<style scoped>
.m-icon-btn {
  display: inline-grid;
  place-items: center;
  width: 40px;
  height: 40px;
  padding: 0;
  border: none;
  border-radius: var(--md-sys-shape-full);
  background: transparent;
  color: var(--md-sys-color-on-surface-variant);
  cursor: pointer;
  flex: none;
  text-decoration: none;
  transition:
    border-radius 350ms var(--md-sys-motion-spring),
    transform 350ms var(--md-sys-motion-spring),
    background-color var(--md-sys-motion-short) linear;
}
.m-icon-btn.sm { width: 32px; height: 32px; }
.m-icon-btn:active:not([disabled]) {
  border-radius: var(--md-sys-shape-md);
  transform: scale(0.9);
  transition-duration: 120ms;
}
.standard.selected { color: var(--md-sys-color-primary); }
.filled { background: var(--md-sys-color-primary); color: var(--md-sys-color-on-primary); }
.tonal { background: var(--md-sys-color-secondary-container); color: var(--md-sys-color-on-secondary-container); }
.outlined { box-shadow: inset 0 0 0 1px var(--md-sys-color-outline-variant); }
.outlined.selected { background: var(--md-sys-color-inverse-surface); color: var(--md-sys-color-inverse-on-surface); box-shadow: none; }
.m-icon-btn[disabled] { cursor: default; color: color-mix(in srgb, var(--md-sys-color-on-surface) 38%, transparent); background: transparent; }
.filled[disabled], .tonal[disabled] { background: color-mix(in srgb, var(--md-sys-color-on-surface) 12%, transparent); }

.icon-swap-enter-active, .icon-swap-leave-active { transition: transform 220ms var(--md-sys-motion-spring), opacity 150ms linear; }
.icon-swap-enter-from { transform: scale(0.3) rotate(-90deg); opacity: 0; }
.icon-swap-leave-to { transform: scale(0.3) rotate(90deg); opacity: 0; }
</style>
