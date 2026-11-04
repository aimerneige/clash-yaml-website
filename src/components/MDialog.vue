<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import MIcon from './MIcon.vue'

const props = defineProps<{ open: boolean; title: string; icon?: string; wide?: boolean }>()
const emit = defineEmits<{ 'update:open': [boolean] }>()
const panel = ref<HTMLElement>()
let lastFocus: HTMLElement | null = null

watch(
  () => props.open,
  async (v) => {
    if (v) {
      lastFocus = document.activeElement as HTMLElement
      await nextTick()
      panel.value?.focus()
    } else lastFocus?.focus?.()
  },
)

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('update:open', false)
  if (e.key === 'Tab' && panel.value) {
    const f = panel.value.querySelectorAll<HTMLElement>('button, a[href], input, textarea, [tabindex]:not([tabindex="-1"])')
    if (!f.length) return
    const first = f[0]
    const last = f[f.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }
}
</script>

<template>
  <Teleport to="body">
    <Transition name="dialog">
      <div v-if="open" class="m-dialog-root" @keydown="onKey">
        <div class="scrim" @click="emit('update:open', false)" />
        <div ref="panel" class="panel" :class="{ wide }" role="dialog" aria-modal="true" :aria-label="title" tabindex="-1">
          <MIcon v-if="icon" :path="icon" class="hero" />
          <h2 class="headline-small title" :class="{ center: icon }">{{ title }}</h2>
          <div class="content body-medium"><slot /></div>
          <div v-if="$slots.actions" class="actions"><slot name="actions" /></div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.m-dialog-root { position: fixed; inset: 0; z-index: 900; display: grid; place-items: center; padding: 24px; }
.scrim { position: absolute; inset: 0; background: var(--md-sys-color-scrim); opacity: 0.32; }
.panel {
  position: relative;
  width: min(560px, 100%);
  max-height: calc(100vh - 48px);
  display: flex;
  flex-direction: column;
  padding: 24px;
  border-radius: var(--md-sys-shape-xl);
  background: var(--md-sys-color-surface-container-high);
  color: var(--md-sys-color-on-surface);
  box-shadow: var(--md-elev-3);
  outline: none;
  transform-origin: top center;
}
.panel.wide { width: min(760px, 100%); }
.hero { align-self: center; color: var(--md-sys-color-secondary); margin-bottom: 16px; }
.title { margin: 0 0 16px; }
.title.center { text-align: center; }
.content { color: var(--md-sys-color-on-surface-variant); overflow-y: auto; margin: 0 -24px; padding: 0 24px; }
.actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 24px; }
.dialog-enter-active .scrim, .dialog-leave-active .scrim { transition: opacity 250ms linear; }
.dialog-enter-from .scrim, .dialog-leave-to .scrim { opacity: 0; }
.dialog-enter-active .panel { transition: transform 450ms var(--md-sys-motion-emphasized-decel), opacity 200ms linear, clip-path 450ms var(--md-sys-motion-emphasized-decel); }
.dialog-leave-active .panel { transition: transform 200ms var(--md-sys-motion-emphasized-accel), opacity 200ms linear; }
.dialog-enter-from .panel { transform: translateY(-24px) scale(0.96); opacity: 0; clip-path: inset(0 0 70% 0 round 28px); }
.dialog-leave-to .panel { transform: scale(0.96); opacity: 0; }
.dialog-enter-active, .dialog-leave-active { transition: opacity 450ms; }
</style>
