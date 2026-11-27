<script setup lang="ts">
import { computed } from 'vue'
import MSegmented from '@/components/MSegmented.vue'
import MIcon from '@/components/MIcon.vue'
import { t, locale } from '@/i18n'
import type { InsecurePolicy } from '@/core'
import { mdiShieldAlertOutline, mdiShieldCheckOutline, mdiShieldLockOutline, mdiDeleteOutline, mdiMinus } from '@mdi/js'

const policy = defineModel<InsecurePolicy>({ required: true })
/** 输入中关闭了证书验证的节点名 */
const props = defineProps<{ names: string[] }>()

const options = computed(() => [
  { value: 'keep' as const, label: t('options.insecureKeep'), icon: mdiMinus },
  { value: 'verify' as const, label: t('options.insecureVerify'), icon: mdiShieldLockOutline },
  { value: 'remove' as const, label: t('options.insecureRemove'), icon: mdiDeleteOutline },
])
const count = computed(() => props.names.length)
const preview = computed(() => props.names.slice(0, 5).join(/^(zh|ja)/.test(locale.value) ? '、' : ', ') + (count.value > 5 ? ' …' : ''))
</script>

<template>
  <div class="insecure">
    <div class="banner body-medium" :class="{ warn: count && policy === 'keep', ok: !count || policy !== 'keep' }">
      <MIcon :path="count && policy === 'keep' ? mdiShieldAlertOutline : mdiShieldCheckOutline" :size="20" />
      <div class="text">
        <div class="label-large">
          {{ count ? t('options.insecureDetected', { n: count }) : t('options.insecureNone') }}
        </div>
        <div v-if="count" class="body-small detail">
          {{ policy === 'verify' ? t('options.insecureVerifyDesc') : policy === 'remove' ? t('options.insecureRemoveDesc') : t('options.insecureRisk') }}
        </div>
        <div v-if="count" class="body-small names" :title="names.join('\n')">{{ preview }}</div>
      </div>
    </div>
    <MSegmented v-model="policy" :options="options" :label="t('options.insecure')" dense />
  </div>
</template>

<style scoped>
.insecure { min-width: 0; display: flex; flex-direction: column; gap: 12px; }
.banner {
  min-width: 0;
  display: flex;
  gap: 12px;
  padding: 12px 16px;
  border-radius: var(--md-sys-shape-md);
  transition: background-color 250ms linear, color 250ms linear;
}
.banner :deep(svg) { flex: none; margin-top: 1px; }
.banner.warn { background: var(--md-sys-color-error-container); color: var(--md-sys-color-on-error-container); }
.banner.ok { background: var(--md-sys-color-surface-container-highest); color: var(--md-sys-color-on-surface-variant); }
.text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.detail { opacity: 0.9; }
.names { opacity: 0.75; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
