<script setup lang="ts">
import { dismiss, snacks } from '@/composables/snackbar'
import MIconButton from './MIconButton.vue'
import { mdiClose } from '@mdi/js'
import { t } from '@/i18n'
import { vRipple } from '@/directives/ripple'
</script>

<template>
  <div class="snack-host" aria-live="polite">
    <TransitionGroup name="snack">
      <div v-for="s in snacks" :key="s.id" class="snack body-medium" :class="{ error: s.error }" role="status">
        <span class="text">{{ s.text }}</span>
        <button
          v-if="s.action"
          v-ripple
          type="button"
          class="action label-large state-layer"
          @click="s.action.run(); dismiss(s.id)"
        >
          {{ s.action.label }}
        </button>
        <MIconButton :icon="mdiClose" :label="t('common.close')" size="sm" class="close" @click="dismiss(s.id)" />
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.snack-host {
  position: fixed;
  left: 50%;
  bottom: calc(24px + var(--bottom-nav, 0px));
  transform: translateX(-50%);
  z-index: 1100;
  display: flex;
  flex-direction: column;
  align-items: center;
  pointer-events: none;
  width: min(560px, calc(100vw - 32px));
}
.snack {
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 48px;
  width: fit-content;
  max-width: 100%;
  padding: 4px 8px 4px 16px;
  border-radius: var(--md-sys-shape-xs);
  background: var(--md-sys-color-inverse-surface);
  color: var(--md-sys-color-inverse-on-surface);
  box-shadow: var(--md-elev-3);
}
.snack.error { background: var(--md-sys-color-error-container); color: var(--md-sys-color-on-error-container); }
.text { flex: 1; padding: 10px 0; }
.action {
  border: none;
  background: transparent;
  color: var(--md-sys-color-inverse-primary);
  padding: 0 12px;
  height: 40px;
  border-radius: var(--md-sys-shape-full);
  cursor: pointer;
}
.close { color: inherit !important; }
.snack-enter-active { transition: transform 400ms var(--md-sys-motion-emphasized-decel), opacity 200ms linear; }
.snack-leave-active { transition: transform 200ms var(--md-sys-motion-emphasized-accel), opacity 200ms linear; position: absolute; }
.snack-enter-from { transform: translateY(24px) scale(0.9); opacity: 0; }
.snack-leave-to { transform: scale(0.9); opacity: 0; }
</style>
