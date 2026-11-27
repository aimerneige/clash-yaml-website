<script setup lang="ts">
import { ref, useId, watch } from 'vue'
import MIcon from './MIcon.vue'
import { mdiChevronDown } from '@mdi/js'
import { vRipple } from '@/directives/ripple'

const props = defineProps<{ title: string; icon?: string; summary?: string; defaultOpen?: boolean }>()
const open = ref(!!props.defaultOpen)
// defaultOpen 从 false 变为 true 时（例如检测到问题节点）自动展开
watch(
  () => props.defaultOpen,
  (v, old) => {
    if (v && !old) open.value = true
  },
)
const id = useId()
</script>

<template>
  <section class="m-exp" :class="{ open }">
    <button v-ripple type="button" class="head state-layer" :aria-expanded="open" :aria-controls="id" @click="open = !open">
      <MIcon v-if="icon" :path="icon" :size="20" class="ic" />
      <span class="title-small ttl">{{ title }}</span>
      <span v-if="summary && !open" class="body-small sum">{{ summary }}</span>
      <MIcon :path="mdiChevronDown" class="chev" />
    </button>
    <div :id="id" class="body-wrap" :inert="!open">
      <div class="body-inner">
        <div class="body"><slot /></div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.m-exp { min-width: 0; border-radius: var(--md-sys-shape-lg); background: var(--md-sys-color-surface-container); transition: background-color 200ms linear; }
.m-exp.open { background: var(--md-sys-color-surface-container); }
.head {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 52px;
  padding: 0 12px 0 16px;
  border: none;
  background: transparent;
  color: var(--md-sys-color-on-surface);
  cursor: pointer;
  text-align: start;
  border-radius: var(--md-sys-shape-lg);
}
.head:focus-visible { outline: 3px solid var(--md-sys-color-secondary); outline-offset: -3px; }
.ic { color: var(--md-sys-color-primary); }
.ttl { flex: none; }
.sum { flex: 1; min-width: 0; text-align: end; color: var(--md-sys-color-on-surface-variant); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.chev { margin-left: auto; color: var(--md-sys-color-on-surface-variant); transition: transform 350ms var(--md-sys-motion-spring); flex: none; }
.sum + .chev { margin-left: 0; }
.open .chev { transform: rotate(180deg); }
/* grid 0fr -> 1fr 实现高度自适应的展开动画 */
.body-wrap { display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: 0fr; transition: grid-template-rows 350ms var(--md-sys-motion-emphasized-decel); }
.open .body-wrap { grid-template-rows: 1fr; }
.body-inner { overflow: hidden; min-height: 0; min-width: 0; }
.open .body-inner { overflow: visible; animation: exp-overflow 350ms; }
@keyframes exp-overflow { from, to { overflow: hidden; } }
.body { min-width: 0; padding: 4px 16px 16px; display: flex; flex-direction: column; gap: 16px; opacity: 0; transition: opacity 200ms linear; --label-bg: var(--md-sys-color-surface-container); }
.open .body { opacity: 1; transition-delay: 80ms; }
</style>
