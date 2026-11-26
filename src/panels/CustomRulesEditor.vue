<script setup lang="ts">
import { computed, ref } from 'vue'
import MSegmented from '@/components/MSegmented.vue'
import MSelect from '@/components/MSelect.vue'
import MTextField from '@/components/MTextField.vue'
import MButton from '@/components/MButton.vue'
import MChip from '@/components/MChip.vue'
import MIcon from '@/components/MIcon.vue'
import MIconButton from '@/components/MIconButton.vue'
import CodeEditor from '@/components/CodeEditor.vue'
import { t } from '@/i18n'
import { toast } from '@/composables/snackbar'
import { useDragSort } from '@/composables/dragSort'
import {
  RULE_KINDS, appendRules, makeRule, moveLine, removeLine, replaceLine, ruleLines, splitRule, splitValues,
  type BuildError, type RuleKind,
} from '@/core'
import {
  mdiWeb, mdiIpNetworkOutline, mdiApplicationOutline, mdiCancel, mdiAirplane, mdiPlus, mdiContentSaveOutline, mdiClose,
  mdiDeleteOutline, mdiPencilOutline, mdiChevronUp, mdiChevronDown, mdiDragVertical, mdiArrowRight, mdiAlertCircleOutline,
  mdiGestureTapButton, mdiTextBoxOutline,
} from '@mdi/js'

const text = defineModel<string>({ required: true })
const mode = defineModel<'visual' | 'text'>('mode', { default: 'visual' })
const props = defineProps<{
  /** 当前配置中存在的策略组名称；为空时（例如还没有输入）退回到 proxyLabel */
  policies?: string[]
  proxyLabel: string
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
</script>

<template>
  <div class="cre">
    <div class="top">
      <MSegmented v-model="mode" :options="modes" :label="t('rules.editorMode')" dense />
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
  </div>
</template>

<style scoped>
.cre { display: flex; flex-direction: column; gap: 16px; }
.top { display: flex; }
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
