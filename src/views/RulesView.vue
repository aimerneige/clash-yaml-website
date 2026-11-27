<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import PageHeader from '@/panels/PageHeader.vue'
import CustomRulesEditor from '@/panels/CustomRulesEditor.vue'
import MButton from '@/components/MButton.vue'
import MIconButton from '@/components/MIconButton.vue'
import MTextField from '@/components/MTextField.vue'
import MSwitch from '@/components/MSwitch.vue'
import MIcon from '@/components/MIcon.vue'
import { messages, t } from '@/i18n'
import { parseImportedRuleSets } from '@/core'
import { useDragSort } from '@/composables/dragSort'
import { copyText, downloadText, pickFiles, readFiles } from '@/composables/io'
import { toast } from '@/composables/snackbar'
import {
  countRulesInSet, createRuleSet, enabledRuleCount, libraryEditorMode, moveRuleSet, removeRuleSet, restoreRuleSet, ruleSets,
} from '@/composables/ruleStore'
import {
  mdiBookmarkMultipleOutline, mdiPlus, mdiDeleteOutline, mdiFolderOpenOutline, mdiDownload, mdiContentCopy, mdiCheck,
  mdiChevronUp, mdiChevronDown, mdiDragVertical, mdiPlaylistPlus,
} from '@mdi/js'

const activeId = ref<string>(ruleSets.value[0]?.id ?? '')
const nameField = ref<InstanceType<typeof MTextField>>()

watch(
  ruleSets,
  (list) => {
    if (!list.length) activeId.value = ''
    else if (!list.some((s) => s.id === activeId.value)) activeId.value = list[0].id
  },
  { immediate: true },
)

const current = computed(() => ruleSets.value.find((s) => s.id === activeId.value) ?? null)

const templatePolicies = computed(() => {
  const g = messages.value.groups
  return [g.proxy, g.ai, g.streaming, g.bahamut, g.telegram, g.google, g.microsoft, g.apple, g.games, g.ads, g.final]
})

const statsText = computed(() =>
  t('ruleLib.stats', {
    sets: ruleSets.value.length,
    enabled: ruleSets.value.filter((s) => s.enabled).length,
    rules: enabledRuleCount.value,
  }),
)

async function addSet() {
  const name = t('ruleLib.defaultName', { n: ruleSets.value.length + 1 })
  const created = createRuleSet(name, '', true)
  activeId.value = created.id
  await nextTick()
  nameField.value?.input?.focus()
  nameField.value?.input?.select()
}

function handleRemove(id: string) {
  const removed = removeRuleSet(id)
  if (!removed) return
  toast(t('ruleLib.removed', { name: removed.item.name || t('ruleLib.unnamed') }), {
    action: {
      label: t('common.undo'),
      run: () => {
        restoreRuleSet(removed.item, removed.index)
        activeId.value = removed.item.id
      },
    },
  })
}

const drag = useDragSort(moveRuleSet)

async function importBackup(files?: File[]) {
  const loaded = await readFiles(files ?? (await pickFiles(true)))
  if (!loaded.length) return
  let addedSets = 0
  let firstId = ''
  for (const f of loaded) {
    const baseName = f.name.replace(/\.(json|ya?ml|txt|list|conf)$/i, '') || t('ruleLib.defaultName', { n: ruleSets.value.length + 1 })
    const items = parseImportedRuleSets(f.text, baseName)
    for (const it of items) {
      const created = createRuleSet(it.name, it.text, it.enabled)
      if (!firstId) firstId = created.id
      addedSets++
    }
  }
  if (addedSets) {
    activeId.value = firstId
    toast(t('ruleLib.imported', { n: addedSets }))
  } else {
    toast(t('ruleLib.importEmpty'), { error: true })
  }
}

function exportBackup() {
  if (!ruleSets.value.length) return
  const payload = {
    version: 1,
    sets: ruleSets.value.map(({ name, text, enabled }) => ({ name, text, enabled })),
  }
  downloadText(JSON.stringify(payload, null, 2) + '\n', 'custom-rules-backup.json', 'application/json')
}

const copied = ref(false)
async function copyCurrent() {
  if (!current.value?.text.trim()) return
  if (await copyText(current.value.text)) {
    copied.value = true
    setTimeout(() => (copied.value = false), 1600)
  }
}
</script>

<template>
  <div class="page">
    <PageHeader :icon="mdiBookmarkMultipleOutline" :title="t('ruleLib.title')" :desc="t('ruleLib.desc')" />
    <div class="layout lib-layout">
      <div class="col">
        <section class="card">
          <header class="card-title">
            <h2 class="title-large">{{ t('ruleLib.sets') }}</h2>
            <span class="spacer" />
            <span class="label-large muted">{{ statsText }}</span>
          </header>

          <div class="body-small muted hint">{{ t('ruleLib.setsHint') }}</div>

          <TransitionGroup v-if="ruleSets.length" name="rs" tag="ol" class="set-list">
            <li
              v-for="(s, i) in ruleSets"
              :key="s.id"
              class="set-item"
              :class="{
                selected: s.id === activeId,
                off: !s.enabled,
                dragging: drag.from.value === i,
                over: drag.over.value === i && drag.from.value !== i,
              }"
              v-bind="drag.bind(i)"
              @click="activeId = s.id"
            >
              <span class="handle" :title="t('rules.drag')"><MIcon :path="mdiDragVertical" :size="20" /></span>
              <span class="set-info">
                <span class="title-small set-name">{{ s.name || t('ruleLib.unnamed') }}</span>
                <span class="label-small count">{{ t('rules.list', { n: countRulesInSet(s) }) }}</span>
              </span>
              <span class="set-actions" @click.stop>
                <MIconButton :icon="mdiChevronUp" :label="t('rules.moveUp')" size="sm" :disabled="i === 0" @click="moveRuleSet(i, i - 1)" />
                <MIconButton :icon="mdiChevronDown" :label="t('rules.moveDown')" size="sm" :disabled="i === ruleSets.length - 1" @click="moveRuleSet(i, i + 1)" />
                <MIconButton :icon="mdiDeleteOutline" :label="t('common.remove')" size="sm" @click="handleRemove(s.id)" />
                <MSwitch v-model="s.enabled" :aria-label="s.name || t('ruleLib.unnamed')" />
              </span>
            </li>
          </TransitionGroup>

          <div v-else class="empty-sets">
            <MIcon :path="mdiPlaylistPlus" :size="40" />
            <p class="body-medium muted">{{ t('ruleLib.empty') }}</p>
            <MButton variant="tonal" :icon="mdiPlus" @click="addSet">{{ t('ruleLib.create') }}</MButton>
          </div>

          <div class="row toolbar">
            <MButton variant="tonal" :icon="mdiPlus" @click="addSet">{{ t('ruleLib.create') }}</MButton>
            <MButton variant="text" :icon="mdiFolderOpenOutline" @click="importBackup()">{{ t('ruleLib.import') }}</MButton>
            <MButton variant="text" :icon="mdiDownload" :disabled="!ruleSets.length" @click="exportBackup">{{ t('ruleLib.export') }}</MButton>
          </div>
        </section>
      </div>

      <div class="col">
        <section v-if="current" class="card editor-card">
          <header class="card-title ed-head">
            <MTextField
              ref="nameField"
              v-model="current.name"
              dense
              :label="t('ruleLib.nameLabel')"
              :placeholder="t('ruleLib.unnamed')"
              class="name-input"
            />
            <MButton
              variant="tonal"
              size="sm"
              :icon="copied ? mdiCheck : mdiContentCopy"
              :disabled="!current.text.trim()"
              @click="copyCurrent"
            >
              {{ t('common.copy') }}
            </MButton>
          </header>
          <CustomRulesEditor
            v-model="current.text"
            v-model:mode="libraryEditorMode"
            :policies="templatePolicies"
            :proxy-label="t('groups.proxy')"
          />
        </section>
        <section v-else class="card empty-editor">
          <MIcon :path="mdiBookmarkMultipleOutline" :size="48" />
          <p class="body-large muted">{{ t('ruleLib.selectHint') }}</p>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.lib-layout { grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr); }
@media (max-width: 1100px) { .lib-layout { grid-template-columns: minmax(0, 1fr); } }
.card-title h2 { margin: 0; }
.hint { margin: 0 0 12px; }
.set-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.set-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px 8px 6px;
  border-radius: var(--md-sys-shape-lg);
  background: var(--md-sys-color-surface-container);
  box-shadow: inset 0 0 0 1px var(--md-sys-color-outline-variant);
  cursor: pointer;
  transition: background-color 150ms linear, box-shadow 150ms linear, opacity 200ms linear;
}
.set-item:hover { background: var(--md-sys-color-surface-container-high); }
.set-item.selected {
  background: color-mix(in srgb, var(--md-sys-color-secondary-container) 65%, var(--md-sys-color-surface-container));
  box-shadow: inset 0 0 0 2px var(--md-sys-color-primary);
}
.set-item.off .set-info { opacity: 0.5; }
.set-item.dragging { opacity: 0.4; }
.set-item.over { box-shadow: inset 0 0 0 2px var(--md-sys-color-primary); }
.handle { display: grid; place-items: center; cursor: grab; color: var(--md-sys-color-outline); flex: none; }
.handle:active { cursor: grabbing; }
.set-info { flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; }
.set-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--md-sys-color-on-surface); }
.count {
  flex: none;
  padding: 1px 8px;
  border-radius: var(--md-sys-shape-full);
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
}
.set-actions { display: flex; align-items: center; gap: 2px; flex: none; }
.set-actions :deep(.m-switch-row) { padding: 0; margin-left: 6px; }
.empty-sets {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 36px 16px;
  border-radius: var(--md-sys-shape-lg);
  background: var(--md-sys-color-surface-container);
  color: var(--md-sys-color-on-surface-variant);
  text-align: center;
}
.empty-sets p { margin: 0; }
.empty-sets :deep(svg) { opacity: 0.55; }
.toolbar { margin-top: 16px; }
.editor-card { --label-bg: var(--md-sys-color-surface-container-low); }
.ed-head { gap: 12px; margin-bottom: 20px; }
.name-input { flex: 1; min-width: 0; }
.empty-editor {
  min-height: 360px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: var(--md-sys-color-on-surface-variant);
}
.empty-editor :deep(svg) { opacity: 0.45; }
.empty-editor p { margin: 0; }
.rs-move { transition: transform 300ms var(--md-sys-motion-emphasized-decel); }
@media (max-width: 520px) {
  .handle { display: none; }
}
</style>
