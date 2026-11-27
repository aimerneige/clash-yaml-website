<script setup lang="ts">
import { computed } from 'vue'
import MIcon from '@/components/MIcon.vue'
import MIconButton from '@/components/MIconButton.vue'
import MButton from '@/components/MButton.vue'
import MSwitch from '@/components/MSwitch.vue'
import { t } from '@/i18n'
import { toast } from '@/composables/snackbar'
import { useDragSort } from '@/composables/dragSort'
import { defaultRuleSettings, normalizeRuleSettings, type RuleCategoryId, type RuleSetting } from '@/core'
import {
  mdiAdvertisementsOff, mdiRobotOutline, mdiPlayBoxMultipleOutline, mdiAnimationPlayOutline, mdiSendOutline, mdiGoogle, mdiGithub,
  mdiMicrosoftWindows, mdiApple, mdiGamepadVariantOutline, mdiEarth, mdiFlagOutline, mdiPlaylistEdit, mdiDragVertical, mdiChevronUp,
  mdiChevronDown, mdiRestore, mdiLan, mdiFlagCheckered,
} from '@mdi/js'

const model = defineModel<RuleSetting[]>({ required: true })
defineProps<{ finalLabel: string; customCount: number }>()

const ICONS: Record<RuleCategoryId, string> = {
  custom: mdiPlaylistEdit,
  ads: mdiAdvertisementsOff,
  ai: mdiRobotOutline,
  streaming: mdiPlayBoxMultipleOutline,
  bahamut: mdiAnimationPlayOutline,
  telegram: mdiSendOutline,
  google: mdiGoogle,
  github: mdiGithub,
  microsoft: mdiMicrosoftWindows,
  apple: mdiApple,
  games: mdiGamepadVariantOutline,
  global: mdiEarth,
  cn: mdiFlagOutline,
}

const list = computed(() => normalizeRuleSettings(model.value))
const isDefault = computed(() => JSON.stringify(list.value) === JSON.stringify(defaultRuleSettings()))

function move(from: number, to: number) {
  if (to < 0 || to >= list.value.length) return
  const next = list.value.map((x) => ({ ...x }))
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  model.value = next
}

function toggle(i: number, v: boolean) {
  model.value = list.value.map((x, j) => (j === i ? { ...x, enabled: v } : { ...x }))
}

function reset() {
  model.value = defaultRuleSettings()
  toast(t('rules.resetDone'))
}

const drag = useDragSort(move)
</script>

<template>
  <div class="prio">
    <div class="body-small muted">{{ t('rules.priorityHint') }}</div>
    <ol class="list">
      <li class="prow fixed body-small">
        <MIcon :path="mdiLan" :size="18" />
        <span>{{ t('rules.fixedTop') }}</span>
      </li>
      <TransitionGroup name="prio">
        <li
          v-for="(r, i) in list"
          :key="r.id"
          class="prow item"
          :class="{ off: !r.enabled, dragging: drag.from.value === i, over: drag.over.value === i && drag.from.value !== i }"
          v-bind="drag.bind(i)"
        >
          <span class="handle" :title="t('rules.drag')"><MIcon :path="mdiDragVertical" :size="20" /></span>
          <span class="num label-medium">{{ i + 1 }}</span>
          <MIcon :path="ICONS[r.id]" :size="20" class="ic" />
          <span class="text">
            <span class="body-medium name">
              {{ t(`rules.cat.${r.id}`) }}
              <span v-if="r.id === 'custom'" class="count label-small">{{ customCount }}</span>
            </span>
            <span class="body-small muted desc">{{ t(`rules.cat.${r.id}Desc`) }}</span>
          </span>
          <span class="actions">
            <MIconButton :icon="mdiChevronUp" :label="t('rules.moveUp')" size="sm" :disabled="i === 0" @click="move(i, i - 1)" />
            <MIconButton :icon="mdiChevronDown" :label="t('rules.moveDown')" size="sm" :disabled="i === list.length - 1" @click="move(i, i + 1)" />
            <MSwitch v-if="r.id !== 'custom'" :model-value="r.enabled" :aria-label="t(`rules.cat.${r.id}`)" @update:model-value="toggle(i, $event)" />
            <span v-else class="switch-gap" />
          </span>
        </li>
      </TransitionGroup>
      <li class="prow fixed body-small">
        <MIcon :path="mdiFlagCheckered" :size="18" />
        <span>{{ t('rules.fixedBottom', { final: finalLabel }) }}</span>
      </li>
    </ol>
    <div class="foot">
      <span class="body-small muted">{{ t('rules.domainFirst') }}</span>
      <MButton variant="text" size="sm" :icon="mdiRestore" :disabled="isDefault" @click="reset">{{ t('rules.reset') }}</MButton>
    </div>
  </div>
</template>

<style scoped>
.prio { display: flex; flex-direction: column; gap: 12px; }
.list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.prow { display: flex; align-items: center; gap: 8px; border-radius: var(--md-sys-shape-md); }
.fixed { padding: 8px 12px; color: var(--md-sys-color-on-surface-variant); background: color-mix(in srgb, var(--md-sys-color-on-surface) 4%, transparent); }
.item {
  padding: 6px 8px 6px 4px;
  background: var(--md-sys-color-surface-container-low);
  box-shadow: inset 0 0 0 1px var(--md-sys-color-outline-variant);
  transition: opacity 200ms linear, box-shadow 150ms linear, background-color 150ms linear;
}
.item.off .ic, .item.off .text { opacity: 0.45; }
.item.dragging { opacity: 0.4; }
.item.over { box-shadow: inset 0 0 0 2px var(--md-sys-color-primary); }
.handle { display: grid; place-items: center; cursor: grab; color: var(--md-sys-color-outline); }
.handle:active { cursor: grabbing; }
.num { width: 20px; text-align: center; color: var(--md-sys-color-on-surface-variant); }
.ic { color: var(--md-sys-color-primary); flex: none; }
.text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.name { display: flex; align-items: center; gap: 6px; color: var(--md-sys-color-on-surface); }
.desc { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.count { padding: 0 6px; border-radius: var(--md-sys-shape-full); background: var(--md-sys-color-secondary-container); color: var(--md-sys-color-on-secondary-container); }
.actions { display: flex; align-items: center; gap: 2px; flex: none; }
.actions :deep(.m-switch-row) { padding: 0; margin-left: 6px; }
.switch-gap { width: 58px; }
.foot { display: flex; align-items: center; gap: 8px; justify-content: space-between; }
.prio-move { transition: transform 300ms var(--md-sys-motion-emphasized-decel); }
@media (max-width: 480px) {
  .num, .desc { display: none; }
}
</style>
