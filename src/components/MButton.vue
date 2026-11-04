<script setup lang="ts">
import MIcon from './MIcon.vue'
import { vRipple } from '@/directives/ripple'

withDefaults(
  defineProps<{
    variant?: 'filled' | 'tonal' | 'outlined' | 'text' | 'elevated'
    icon?: string
    trailingIcon?: string
    disabled?: boolean
    href?: string
    size?: 'sm' | 'md'
  }>(),
  { variant: 'filled', size: 'md' },
)
</script>

<template>
  <component
    :is="href ? 'a' : 'button'"
    v-ripple
    :href="href"
    :type="href ? undefined : 'button'"
    :disabled="disabled || undefined"
    :aria-disabled="disabled || undefined"
    class="m-btn state-layer focus-ring label-large"
    :class="[variant, size, { 'has-icon': icon, 'has-trailing': trailingIcon }]"
  >
    <Transition name="icon-swap" mode="out-in">
      <MIcon v-if="icon" :key="icon" :path="icon" :size="18" />
    </Transition>
    <span class="label"><slot /></span>
    <MIcon v-if="trailingIcon" :path="trailingIcon" :size="18" />
  </component>
</template>

<style scoped>
.m-btn {
  --radius: var(--md-sys-shape-full);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 40px;
  padding: 0 24px;
  border: none;
  border-radius: var(--radius);
  cursor: pointer;
  user-select: none;
  white-space: nowrap;
  text-decoration: none;
  flex: none;
  transition:
    border-radius 350ms var(--md-sys-motion-spring),
    transform 350ms var(--md-sys-motion-spring),
    box-shadow var(--md-sys-motion-short) linear,
    background-color var(--md-sys-motion-short) linear;
}
.m-btn.sm { height: 32px; padding: 0 16px; }
.m-btn.has-icon { padding-left: 16px; }
.m-btn.sm.has-icon { padding-left: 12px; }
.m-btn.has-trailing { padding-right: 16px; }
/* 按下时：形状从胶囊收缩为圆角矩形并轻微缩小，松开时回弹（MD3 Expressive） */
.m-btn:active:not([disabled]) {
  border-radius: var(--md-sys-shape-sm);
  transform: scale(0.96);
  transition-duration: 120ms;
  transition-timing-function: var(--md-sys-motion-standard);
}

.filled { background: var(--md-sys-color-primary); color: var(--md-sys-color-on-primary); }
.filled:hover:not([disabled]) { box-shadow: var(--md-elev-1); }
.tonal { background: var(--md-sys-color-secondary-container); color: var(--md-sys-color-on-secondary-container); }
.tonal:hover:not([disabled]) { box-shadow: var(--md-elev-1); }
.elevated { background: var(--md-sys-color-surface-container-low); color: var(--md-sys-color-primary); box-shadow: var(--md-elev-1); }
.elevated:hover:not([disabled]) { box-shadow: var(--md-elev-2); }
.outlined { background: transparent; color: var(--md-sys-color-primary); box-shadow: inset 0 0 0 1px var(--md-sys-color-outline); }
.text { background: transparent; color: var(--md-sys-color-primary); padding: 0 12px; }
.text.has-icon { padding: 0 16px 0 12px; }

.m-btn[disabled] {
  cursor: default;
  background: color-mix(in srgb, var(--md-sys-color-on-surface) 12%, transparent);
  color: color-mix(in srgb, var(--md-sys-color-on-surface) 38%, transparent);
  box-shadow: none;
}
.text[disabled] { background: transparent; }
.outlined[disabled] { background: transparent; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 12%, transparent); }

.icon-swap-enter-active, .icon-swap-leave-active { transition: transform 200ms var(--md-sys-motion-spring), opacity 150ms linear; }
.icon-swap-enter-from { transform: scale(0.3) rotate(-45deg); opacity: 0; }
.icon-swap-leave-to { transform: scale(0.3) rotate(45deg); opacity: 0; }
</style>
