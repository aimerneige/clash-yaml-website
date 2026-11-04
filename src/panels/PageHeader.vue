<script setup lang="ts">
import MIcon from '@/components/MIcon.vue'
defineProps<{ icon: string; title: string; desc: string }>()
</script>

<template>
  <header class="page-header">
    <div class="badge"><MIcon :path="icon" :size="28" /></div>
    <div>
      <h1 class="headline-medium">{{ title }}</h1>
      <p class="body-large muted">{{ desc }}</p>
    </div>
  </header>
</template>

<style scoped>
.page-header { display: flex; gap: 20px; align-items: flex-start; margin: 8px 0 24px; }
.badge {
  flex: none;
  width: 56px;
  height: 56px;
  display: grid;
  place-items: center;
  border-radius: var(--md-sys-shape-lg);
  background: var(--md-sys-color-primary-container);
  color: var(--md-sys-color-on-primary-container);
  animation: badge-in 600ms var(--md-sys-motion-spring);
}
@keyframes badge-in { from { transform: scale(0.6) rotate(-20deg); border-radius: 50%; opacity: 0; } }
h1 { margin: 4px 0 4px; }
p { margin: 0; max-width: 78ch; }
@media (max-width: 600px) {
  .page-header { gap: 14px; }
  .badge { width: 44px; height: 44px; border-radius: var(--md-sys-shape-md); }
  h1 { font-size: 24px; line-height: 32px; }
  p { font-size: 14px; line-height: 20px; }
}
</style>
