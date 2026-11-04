<script setup lang="ts">
import { ref } from 'vue'
import MIcon from '@/components/MIcon.vue'
import type { Issue } from '@/core'
import { t } from '@/i18n'
import { mdiAlertOutline, mdiChevronDown } from '@mdi/js'
import { vRipple } from '@/directives/ripple'

defineProps<{ issues: Issue[] }>()
const open = ref(false)

function text(i: Issue) {
  return t(i.code, { line: i.line ?? '', detail: i.detail ?? '' })
}
</script>

<template>
  <Transition name="issues">
    <div v-if="issues.length" class="issues" :class="{ open }">
      <button v-ripple type="button" class="head state-layer label-large" :aria-expanded="open" @click="open = !open">
        <MIcon :path="mdiAlertOutline" :size="18" />
        <span>{{ issues.length === 1 ? text(issues[0]) : t('common.issues', { n: issues.length }) }}</span>
        <MIcon v-if="issues.length > 1" :path="mdiChevronDown" :size="18" class="chev" />
      </button>
      <ul v-if="open && issues.length > 1" class="body-small">
        <li v-for="(i, idx) in issues.slice(0, 200)" :key="idx">{{ text(i) }}</li>
      </ul>
    </div>
  </Transition>
</template>

<style scoped>
.issues {
  border-radius: var(--md-sys-shape-md);
  background: var(--md-sys-color-error-container);
  color: var(--md-sys-color-on-error-container);
  overflow: hidden;
}
.head {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 40px;
  padding: 8px 12px;
  border: none;
  background: transparent;
  color: inherit;
  text-align: start;
  cursor: pointer;
}
.head span { flex: 1; }
.chev { transition: transform 300ms var(--md-sys-motion-spring); }
.open .chev { transform: rotate(180deg); }
ul { margin: 0; padding: 0 16px 12px 40px; max-height: 200px; overflow: auto; font-family: var(--md-ref-typeface-mono); }
li { padding: 2px 0; word-break: break-all; }
.issues-enter-active, .issues-leave-active { transition: opacity 200ms linear, transform 300ms var(--md-sys-motion-emphasized-decel); }
.issues-enter-from, .issues-leave-to { opacity: 0; transform: translateY(-6px); }
</style>
