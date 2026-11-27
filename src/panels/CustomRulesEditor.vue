<script setup lang="ts">
import { computed, ref } from 'vue'
import MSegmented from '@/components/MSegmented.vue'
import MSelect from '@/components/MSelect.vue'
import MTextField from '@/components/MTextField.vue'
import MButton from '@/components/MButton.vue'
import MChip from '@/components/MChip.vue'
import MSwitch from '@/components/MSwitch.vue'
import MIcon from '@/components/MIcon.vue'
import MIconButton from '@/components/MIconButton.vue'
import MDialog from '@/components/MDialog.vue'
import CodeEditor from '@/components/CodeEditor.vue'
import { t } from '@/i18n'
import { toast } from '@/composables/snackbar'
import { useDragSort } from '@/composables/dragSort'
import { appendToRuleSet, countRulesInSet, createRuleSet, navigateToRules, ruleSets } from '@/composables/ruleStore'
import {
  RULE_KINDS, appendRules, extractSpecialRules, makeRule, moveLine, removeLine, replaceLine, ruleLines, splitRule, splitValues,
  type BuildError, type GroupLabels, type RuleKind,
} from '@/core'
import {
  mdiWeb, mdiIpNetworkOutline, mdiApplicationOutline, mdiCancel, mdiAirplane, mdiPlus, mdiContentSaveOutline, mdiClose,
  mdiDeleteOutline, mdiPencilOutline, mdiChevronUp, mdiChevronDown, mdiDragVertical, mdiArrowRight, mdiAlertCircleOutline,
  mdiGestureTapButton, mdiTextBoxOutline, mdiFileImportOutline, mdiCheck, mdiBookmarkMultipleOutline, mdiContentSavePlusOutline,
} from '@mdi/js'

const text = defineModel<string>({ required: true })
const mode = defineModel<'visual' | 'text'>('mode', { default: 'visual' })
const props = defineProps<{
  /** 当前配置中存在的策略组名称；为空时（例如还没有输入）退回到 proxyLabel */
  policies?: string[]
  proxyLabel: string
  /** 原配置中的内联规则列表，用于一键提取特殊规则 */
  sourceRules?: unknown[]
  labels?: GroupLabels
  /** 是否展示本地规则集勾选栏与“存入规则库”操作（在转换/标准化页开启，在规则库页自身关闭） */
  enablePresets?: boolean
}>()

const BUILTIN = ['DIRECT', 'REJECT', 'REJECT-DROP', 'PASS', 'COMPATIBLE', 'GLOBAL']

const groupNames = computed(() => {
  const list = (props.policies ?? []).filter((n) => !BUILTIN.includes(n))
  return list.length ? [...new Set(list)] : [props.proxyLabel]
})
const known = computed(() => new Set([...BUILTIN, ...groupNames.value]))

const targets = computed(() => [
  { value: 'DIRECT', label: t('rules.direct') },
  { value: 'REJECT', label: t('rules.reject') },
  { value: 'REJECT-DROP', label: t('rules.rejectDrop') },
  ...groupNames.value.map((n) => ({ value: n, label: n })),
])
const kinds = computed(() => RULE_KINDS.map((k) => ({ value: k, label: t(`rules.kinds.${k}`) })))
const modes = computed(() => [
  { value: 'visual' as const, label: t('rules.visual'), icon: mdiGestureTapButton },
  { value: 'text' as const, label: t('rules.text'), icon: mdiTextBoxOutline },
])

const kind = ref<RuleKind>('auto')
const value = ref('')
const target = ref('DIRECT')
const editing = ref<number | null>(null)
const error = ref('')
const field = ref<InstanceType<typeof MTextField>>()

function proxyTarget() {
  return groupNames.value.includes(props.proxyLabel) ? props.proxyLabel : groupNames.value[0]
}

const presets = computed(() => [
  { key: 'directSite', icon: mdiWeb, kind: 'auto' as RuleKind, target: 'DIRECT' },
  { key: 'proxySite', icon: mdiAirplane, kind: 'auto' as RuleKind, target: proxyTarget() },
  { key: 'blockSite', icon: mdiCancel, kind: 'DOMAIN-SUFFIX' as RuleKind, target: 'REJECT' },
  { key: 'directIp', icon: mdiIpNetworkOutline, kind: 'IP-CIDR' as RuleKind, target: 'DIRECT' },
  { key: 'directApp', icon: mdiApplicationOutline, kind: 'PROCESS-NAME' as RuleKind, target: 'DIRECT' },
])
const activePreset = computed(() => presets.value.find((p) => p.kind === kind.value && p.target === target.value)?.key)

function usePreset(p: (typeof presets.value)[number]) {
  kind.value = p.kind
  target.value = p.target
  error.value = ''
  field.value?.input?.focus()
}

function errorText(code: BuildError, v: string) {
  return t(`rules.error.${code}`, { v })
}

function submit() {
  error.value = ''
  // 程序名可能包含空格，只按换行和逗号分隔
  const values = kind.value === 'PROCESS-NAME' ? value.value.split(/[\n,，;；]+/).map((x) => x.trim()).filter(Boolean) : splitValues(value.value)
  if (!values.length) {
    error.value = errorText('empty', '')
    return
  }
  const ok: string[] = []
  const bad: string[] = []
  for (const v of values) {
    const r = makeRule(kind.value, v, target.value)
    if ('rule' in r) ok.push(r.rule)
    else {
      if (!bad.length) error.value = errorText(r.error, v)
      bad.push(v)
    }
  }
  if (editing.value !== null) {
    if (bad.length || !ok.length) return
    // defineModel 在父组件回传前仍是旧值，所以先在本地算好再一次性写回
    text.value = appendRules(replaceLine(text.value, editing.value, ok[0]), ok.slice(1)).text
    toast(t('rules.updated'))
    cancelEdit()
    return
  }
  if (ok.length) {
    const r = appendRules(text.value, ok)
    text.value = r.text
    toast(r.added ? t('rules.added', { n: r.added }) : t('rules.duplicate'))
  }
  value.value = bad.join(' ')
}

const rows = computed(() =>
  ruleLines(text.value)
    .filter((l) => l.rule || l.invalid)
    .map((l) => {
      if (!l.rule) return { ...l, title: l.raw.trim(), sub: t('rules.invalid'), target: '', editable: false, unknown: false }
      const p = splitRule(l.rule)
      const v = p.type === 'MATCH' ? '' : p.value
      const key = /^(AND|OR|NOT)$/.test(p.type) ? 'logic' : p.type
      const msg = t(`rules.desc.${key}`, { v, type: p.type })
      const title = msg === `rules.desc.${key}` ? `${p.type} ${v}` : msg
      const editable = (RULE_KINDS as string[]).includes(p.type === 'IP-CIDR6' ? 'IP-CIDR' : p.type)
      const unknown = !!p.target && !known.value.has(p.target) && !!props.policies?.length
      return { ...l, title, sub: l.rule, target: p.target, editable, unknown }
    }),
)

function targetLabel(v: string) {
  if (v === 'DIRECT') return t('rules.directShort')
  if (v === 'REJECT') return t('rules.reject')
  if (v === 'REJECT-DROP') return t('rules.rejectDrop')
  return v
}

function move(from: number, to: number) {
  if (to < 0 || to >= rows.value.length) return
  text.value = moveLine(text.value, rows.value[from].index, rows.value[to].index)
  cancelEdit()
}
const drag = useDragSort(move)

function remove(i: number) {
  const before = text.value
  text.value = removeLine(text.value, rows.value[i].index)
  cancelEdit()
  toast(t('rules.removed'), { action: { label: t('common.undo'), run: () => (text.value = before) } })
}

function edit(i: number) {
  const row = rows.value[i]
  if (!row.rule || !row.editable) return
  const p = splitRule(row.rule)
  kind.value = (p.type === 'IP-CIDR6' ? 'IP-CIDR' : p.type) as RuleKind
  value.value = p.value
  target.value = p.target
  editing.value = row.index
  error.value = ''
  field.value?.input?.focus()
}

function cancelEdit() {
  editing.value = null
  value.value = ''
  error.value = ''
}

/* ---------------- 从原订阅提取特殊规则 ---------------- */
const importOpen = ref(false)
const importFilter = ref<'all' | 'top' | 'process'>('all')
const selectedRules = ref<Set<string>>(new Set())

const candidates = computed(() =>
  props.sourceRules?.length && props.labels ? extractSpecialRules(props.sourceRules, props.labels, props.policies) : [],
)
const topCount = computed(() => candidates.value.filter((c) => c.category === 'top').length)
const procCount = computed(() => candidates.value.filter((c) => c.category === 'process').length)
const existingSet = computed(() => new Set(ruleLines(text.value).map((l) => l.rule).filter((r): r is string => !!r)))
const shownCandidates = computed(() =>
  candidates.value.filter((c) => importFilter.value === 'all' || c.category === importFilter.value),
)
const selectedCount = computed(() =>
  candidates.value.filter((c) => selectedRules.value.has(c.rule) && !existingSet.value.has(c.rule)).length,
)

function openImport() {
  selectedRules.value = new Set(candidates.value.filter((c) => !existingSet.value.has(c.rule)).map((c) => c.rule))
  importFilter.value = 'all'
  importOpen.value = true
}

function toggleCandidate(rule: string) {
  if (existingSet.value.has(rule)) return
  const next = new Set(selectedRules.value)
  next.has(rule) ? next.delete(rule) : next.add(rule)
  selectedRules.value = next
}

function selectShown() {
  const next = new Set(selectedRules.value)
  for (const c of shownCandidates.value) if (!existingSet.value.has(c.rule)) next.add(c.rule)
  selectedRules.value = next
}

function clearSelection() {
  const next = new Set(selectedRules.value)
  for (const c of shownCandidates.value) next.delete(c.rule)
  selectedRules.value = next
}

function confirmImport() {
  const list = candidates.value.filter((c) => selectedRules.value.has(c.rule) && !existingSet.value.has(c.rule)).map((c) => c.rule)
  if (!list.length) {
    importOpen.value = false
    return
  }
  const r = appendRules(text.value, list)
  text.value = r.text
  importOpen.value = false
  toast(r.added ? t('rules.added', { n: r.added }) : t('rules.duplicate'))
}

/* ---------------- 本地规则库联动：勾选复用 & 一键另存 ---------------- */
const validInlineRules = computed(() => rows.value.filter((r) => r.rule).map((r) => r.rule!))
const saveOpen = ref(false)
const saveMode = ref<'new' | 'append'>('new')
const saveName = ref('')
const saveTargetId = ref('')
const clearAfterSave = ref(true)

const saveModes = computed(() => [
  { value: 'new' as const, label: t('ruleLib.saveNew') },
  { value: 'append' as const, label: t('ruleLib.saveAppend') },
])
const setOptions = computed(() =>
  ruleSets.value.map((s) => ({ value: s.id, label: `${s.name || t('ruleLib.unnamed')} (${countRulesInSet(s)})` })),
)

function openSaveDialog() {
  if (!validInlineRules.value.length) return
  saveMode.value = 'new'
  saveName.value = t('ruleLib.defaultName', { n: ruleSets.value.length + 1 })
  saveTargetId.value = ruleSets.value[0]?.id ?? ''
  clearAfterSave.value = true
  saveOpen.value = true
}

function confirmSaveToLibrary() {
  const rulesText = validInlineRules.value.join('\n')
  if (!rulesText) return
  if (saveMode.value === 'append' && saveTargetId.value) {
    const targetSet = ruleSets.value.find((s) => s.id === saveTargetId.value)
    if (!targetSet) return
    const added = appendToRuleSet(targetSet.id, rulesText)
    targetSet.enabled = true
    if (clearAfterSave.value) text.value = ''
    saveOpen.value = false
    toast(added ? t('ruleLib.savedAppend', { name: targetSet.name || t('ruleLib.unnamed'), n: added }) : t('rules.duplicate'))
    return
  }
  const finalName = saveName.value.trim() || t('ruleLib.defaultName', { n: ruleSets.value.length + 1 })
  createRuleSet(finalName, rulesText, true)
  if (clearAfterSave.value) text.value = ''
  saveOpen.value = false
  toast(t('ruleLib.savedNew', { name: finalName, n: validInlineRules.value.length }))
}
</script>

<template>
  <div class="cre">
    <div v-if="enablePresets" class="preset-box">
      <div class="preset-head">
        <span class="label-medium muted preset-lbl">
          <MIcon :path="mdiBookmarkMultipleOutline" :size="16" />
          {{ t('ruleLib.presets') }}
        </span>
        <MButton variant="text" size="sm" @click="navigateToRules">{{ t('ruleLib.manage') }}</MButton>
      </div>
      <div v-if="ruleSets.length" class="chips">
        <MChip
          v-for="rs in ruleSets"
          :key="rs.id"
          filter
          :selected="rs.enabled"
          @click="rs.enabled = !rs.enabled"
        >
          {{ rs.name || t('ruleLib.unnamed') }} <span class="p-cnt">{{ countRulesInSet(rs) }}</span>
        </MChip>
      </div>
      <div v-else class="body-small muted">{{ t('ruleLib.presetsEmpty') }}</div>
    </div>

    <div class="top">
      <MSegmented v-model="mode" :options="modes" :label="t('rules.editorMode')" dense class="mode-seg" />
      <div v-if="candidates.length || (enablePresets && validInlineRules.length)" class="top-actions">
        <MButton v-if="candidates.length" variant="tonal" size="sm" :icon="mdiFileImportOutline" @click="openImport">
          {{ t('rules.extractBtn', { n: candidates.length }) }}
        </MButton>
        <MButton v-if="enablePresets && validInlineRules.length" variant="tonal" size="sm" :icon="mdiContentSavePlusOutline" @click="openSaveDialog">
          {{ t('ruleLib.saveBtn') }}
        </MButton>
      </div>
    </div>

    <template v-if="mode === 'visual'">
      <div class="body-small muted">{{ t('rules.intro') }}</div>
      <div>
        <div class="label-medium muted sub">{{ t('rules.quick') }}</div>
        <div class="chips">
          <MChip v-for="p in presets" :key="p.key" :icon="p.icon" :selected="activePreset === p.key" @click="usePreset(p)">
            {{ t(`rules.preset.${p.key}`) }}
          </MChip>
        </div>
      </div>

      <form class="form" :class="{ editing: editing !== null }" @submit.prevent="submit">
        <div class="grid2">
          <MSelect v-model="kind" :options="kinds" :label="t('rules.kind')" />
          <MSelect v-model="target" :options="targets" :label="t('rules.target')" />
        </div>
        <MTextField
          ref="field"
          v-model="value"
          mono
          :label="t('rules.value')"
          :placeholder="t(`rules.placeholder.${kind}`)"
          :error="error || false"
          :supporting="t('rules.valueHint')"
        />
        <div class="form-actions">
          <MButton v-if="editing !== null" variant="text" size="sm" :icon="mdiClose" @click="cancelEdit">{{ t('common.cancel') }}</MButton>
          <MButton variant="tonal" size="sm" :icon="editing !== null ? mdiContentSaveOutline : mdiPlus" @click="submit">
            {{ editing !== null ? t('rules.save') : t('rules.add') }}
          </MButton>
        </div>
      </form>

      <div>
        <div v-if="rows.length" class="label-medium muted sub">{{ t('rules.list', { n: rows.filter((r) => r.rule).length }) }}</div>
        <div v-else class="body-small muted none">{{ t('rules.none') }}</div>
        <TransitionGroup name="cr" tag="ol" class="list">
          <li
            v-for="(r, i) in rows"
            :key="r.index + ':' + r.raw"
            class="crow"
            :class="{
              invalid: r.invalid || r.unknown,
              active: editing === r.index,
              dragging: drag.from.value === i,
              over: drag.over.value === i && drag.from.value !== i,
            }"
            v-bind="drag.bind(i)"
          >
            <span class="handle" :title="t('rules.drag')"><MIcon :path="mdiDragVertical" :size="20" /></span>
            <span class="text">
              <span class="body-medium line1">
                <MIcon v-if="r.invalid || r.unknown" :path="mdiAlertCircleOutline" :size="16" class="warn" />
                <span class="ttl">{{ r.title }}</span>
                <template v-if="r.target">
                  <MIcon :path="mdiArrowRight" :size="16" class="arrow" />
                  <span class="tgt label-medium" :class="r.target.toLowerCase()">{{ targetLabel(r.target) }}</span>
                </template>
              </span>
              <span class="body-small muted mono sub2">{{ r.sub }}</span>
            </span>
            <span class="actions">
              <MIconButton :icon="mdiChevronUp" :label="t('rules.moveUp')" size="sm" :disabled="i === 0" @click="move(i, i - 1)" />
              <MIconButton :icon="mdiChevronDown" :label="t('rules.moveDown')" size="sm" :disabled="i === rows.length - 1" @click="move(i, i + 1)" />
              <MIconButton :icon="mdiPencilOutline" :label="r.editable ? t('rules.edit') : t('rules.noEdit')" size="sm" :disabled="!r.editable" @click="edit(i)" />
              <MIconButton :icon="mdiDeleteOutline" :label="t('common.remove')" size="sm" @click="remove(i)" />
            </span>
          </li>
        </TransitionGroup>
      </div>
    </template>

    <template v-else>
      <div class="body-small muted">{{ t('options.customRulesHint') }}</div>
      <CodeEditor v-model="text" :label="t('options.customRules')" min-height="160px" :placeholder="'DOMAIN-SUFFIX,example.com,DIRECT\nIP-CIDR,192.168.50.0/24,DIRECT,no-resolve\nDOMAIN-KEYWORD,openai,' + proxyLabel" />
    </template>

    <MDialog v-model:open="importOpen" :title="t('rules.extractTitle')" wide>
      <div class="imp-body">
        <p class="body-small muted imp-desc">{{ t('rules.extractDesc') }}</p>
        <div class="imp-bar">
          <div class="chips">
            <MChip filter :selected="importFilter === 'all'" @click="importFilter = 'all'">
              {{ t('rules.extractAll', { n: candidates.length }) }}
            </MChip>
            <MChip v-if="topCount" filter :selected="importFilter === 'top'" @click="importFilter = 'top'">
              {{ t('rules.extractTop', { n: topCount }) }}
            </MChip>
            <MChip v-if="procCount" filter :selected="importFilter === 'process'" @click="importFilter = 'process'">
              {{ t('rules.extractProcess', { n: procCount }) }}
            </MChip>
          </div>
          <div class="imp-sel">
            <MButton variant="text" size="sm" @click="selectShown">{{ t('rules.extractSelectAll') }}</MButton>
            <MButton variant="text" size="sm" @click="clearSelection">{{ t('rules.extractSelectNone') }}</MButton>
          </div>
        </div>
        <div class="imp-list">
          <button
            v-for="c in shownCandidates"
            :key="c.rule"
            type="button"
            class="imp-row"
            :class="{ checked: selectedRules.has(c.rule) || existingSet.has(c.rule), exists: existingSet.has(c.rule) }"
            :disabled="existingSet.has(c.rule)"
            @click="toggleCandidate(c.rule)"
          >
            <span class="chk" :class="{ on: selectedRules.has(c.rule) || existingSet.has(c.rule) }">
              <MIcon v-if="selectedRules.has(c.rule) || existingSet.has(c.rule)" :path="mdiCheck" :size="16" />
            </span>
            <span class="imp-main mono body-small">{{ c.rule }}</span>
            <span v-if="existingSet.has(c.rule)" class="imp-badge label-small">{{ t('rules.extractExists') }}</span>
            <span v-else-if="c.originalTarget !== c.mappedTarget" class="imp-map label-small">
              {{ c.originalTarget }} → {{ targetLabel(c.mappedTarget) }}
            </span>
          </button>
        </div>
      </div>
      <template #actions>
        <MButton variant="text" @click="importOpen = false">{{ t('common.cancel') }}</MButton>
        <MButton :disabled="!selectedCount" @click="confirmImport">{{ t('rules.extractConfirm', { n: selectedCount }) }}</MButton>
      </template>
    </MDialog>

    <MDialog v-model:open="saveOpen" :title="t('ruleLib.saveTitle')">
      <div class="save-body">
        <MSegmented v-if="ruleSets.length" v-model="saveMode" :options="saveModes" dense />
        <MTextField
          v-if="saveMode === 'new' || !ruleSets.length"
          v-model="saveName"
          :label="t('ruleLib.nameLabel')"
          :placeholder="t('ruleLib.unnamed')"
        />
        <MSelect v-else v-model="saveTargetId" :options="setOptions" :label="t('ruleLib.saveTarget')" />
        <MSwitch v-model="clearAfterSave" :label="t('ruleLib.saveClear')" />
      </div>
      <template #actions>
        <MButton variant="text" @click="saveOpen = false">{{ t('common.cancel') }}</MButton>
        <MButton @click="confirmSaveToLibrary">{{ t('common.confirm') }}</MButton>
      </template>
    </MDialog>
  </div>
</template>

<style scoped>
.cre { display: flex; flex-direction: column; gap: 16px; }
.preset-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px 12px;
  border-radius: var(--md-sys-shape-md);
  background: var(--md-sys-color-surface-container-low);
  box-shadow: inset 0 0 0 1px var(--md-sys-color-outline-variant);
}
.preset-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.preset-lbl { display: inline-flex; align-items: center; gap: 6px; }
.p-cnt {
  margin-left: 4px;
  padding: 0 6px;
  border-radius: 8px;
  background: color-mix(in srgb, currentColor 12%, transparent);
  font-size: 11px;
}
.top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.mode-seg { flex: 1 1 180px; }
.top-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.save-body { display: flex; flex-direction: column; gap: 16px; padding-top: 4px; --label-bg: var(--md-sys-color-surface-container-high); }
.imp-body { display: flex; flex-direction: column; gap: 12px; }
.imp-desc { margin: 0; }
.imp-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.imp-sel { display: flex; gap: 4px; }
.imp-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 360px;
  overflow-y: auto;
  padding: 4px;
  border-radius: var(--md-sys-shape-md);
  background: var(--md-sys-color-surface-container-low);
  box-shadow: inset 0 0 0 1px var(--md-sys-color-outline-variant);
}
.imp-row {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 8px 10px;
  border: none;
  border-radius: var(--md-sys-shape-sm);
  background: transparent;
  color: var(--md-sys-color-on-surface);
  text-align: left;
  cursor: pointer;
}
.imp-row:hover:not(:disabled) { background: color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent); }
.imp-row.exists { opacity: 0.55; cursor: default; }
.chk {
  flex: none;
  width: 18px;
  height: 18px;
  display: grid;
  place-items: center;
  border-radius: 4px;
  box-shadow: inset 0 0 0 2px var(--md-sys-color-outline);
}
.chk.on { background: var(--md-sys-color-primary); color: var(--md-sys-color-on-primary); box-shadow: none; }
.imp-main { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.imp-map, .imp-badge {
  flex: none;
  padding: 1px 8px;
  border-radius: var(--md-sys-shape-full);
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
}
.sub { margin: 0 0 8px 4px; }
.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.form { display: flex; flex-direction: column; gap: 12px; padding: 16px 12px 12px; border-radius: var(--md-sys-shape-md); background: var(--md-sys-color-surface-container-low); --label-bg: var(--md-sys-color-surface-container-low); transition: box-shadow 150ms linear; }
.form.editing { box-shadow: inset 0 0 0 2px var(--md-sys-color-primary); }
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.form-actions { display: flex; justify-content: flex-end; gap: 8px; }
.none { padding: 4px; }
.list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.crow {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 4px;
  border-radius: var(--md-sys-shape-md);
  background: var(--md-sys-color-surface-container-low);
  box-shadow: inset 0 0 0 1px var(--md-sys-color-outline-variant);
  transition: opacity 200ms linear, box-shadow 150ms linear;
}
.crow.invalid { box-shadow: inset 0 0 0 1px var(--md-sys-color-error); }
.crow.active { box-shadow: inset 0 0 0 2px var(--md-sys-color-primary); }
.crow.dragging { opacity: 0.4; }
.crow.over { box-shadow: inset 0 0 0 2px var(--md-sys-color-primary); }
.handle { display: grid; place-items: center; cursor: grab; color: var(--md-sys-color-outline); }
.text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.line1 { display: flex; align-items: center; gap: 6px; min-width: 0; color: var(--md-sys-color-on-surface); }
.ttl { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.arrow { color: var(--md-sys-color-on-surface-variant); flex: none; }
.warn { color: var(--md-sys-color-error); flex: none; }
.tgt { flex: none; padding: 1px 8px; border-radius: var(--md-sys-shape-full); background: var(--md-sys-color-secondary-container); color: var(--md-sys-color-on-secondary-container); max-width: 50%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tgt.direct { background: var(--md-sys-color-tertiary-container); color: var(--md-sys-color-on-tertiary-container); }
.tgt.reject, .tgt.reject-drop { background: var(--md-sys-color-error-container); color: var(--md-sys-color-on-error-container); }
.sub2 { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mono { font-family: var(--md-ref-typeface-mono); font-size: 12px; }
.actions { display: flex; align-items: center; flex: none; }
.cr-move { transition: transform 300ms var(--md-sys-motion-emphasized-decel); }
.cr-enter-active, .cr-leave-active { transition: all 250ms var(--md-sys-motion-emphasized-decel); }
.cr-enter-from, .cr-leave-to { opacity: 0; transform: translateX(-12px); }
.cr-leave-active { position: absolute; visibility: hidden; }
@media (max-width: 520px) {
  .grid2 { grid-template-columns: 1fr; }
  .handle { display: none; }
}
</style>
