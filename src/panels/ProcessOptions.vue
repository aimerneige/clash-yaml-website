<script setup lang="ts">
import { computed } from 'vue'
import MExpansion from '@/components/MExpansion.vue'
import MTextField from '@/components/MTextField.vue'
import MSegmented from '@/components/MSegmented.vue'
import MSelect from '@/components/MSelect.vue'
import MSwitch from '@/components/MSwitch.vue'
import MChip from '@/components/MChip.vue'
import MButton from '@/components/MButton.vue'
import MIconButton from '@/components/MIconButton.vue'
import InsecureOption from './InsecureOption.vue'
import { locale, t } from '@/i18n'
import { flagOf, isValidRegex, regionName, DEFAULT_EXCLUDE, type ProcessOptions } from '@/core'
import { mdiFilterVariant, mdiRenameOutline, mdiTune, mdiShieldLockOutline, mdiPlus, mdiDeleteOutline, mdiRestore, mdiSort, mdiArrowRight } from '@mdi/js'

const o = defineModel<ProcessOptions>({ required: true })
const props = defineProps<{
  types: string[]
  insecureNames: string[]
  placeholderCount?: number
  regionStats?: [string, number][]
  hideRename?: boolean
  hideInclude?: boolean
}>()

const dropPlaceholders = computed({
  get: () => o.value.dropPlaceholders !== false,
  set: (v: boolean) => (o.value.dropPlaceholders = v),
})
const resolveHosts = computed({
  get: () => o.value.resolveHosts !== false,
  set: (v: boolean) => (o.value.resolveHosts = v),
})

const filterSummary = computed(() => {
  const parts: string[] = []
  if (o.value.include) parts.push('+' + o.value.include)
  if (o.value.exclude) parts.push('−' + o.value.exclude)
  if (o.value.excludedRegions?.length) parts.push('−' + o.value.excludedRegions.slice(0, 3).join('/') + (o.value.excludedRegions.length > 3 ? '…' : ''))
  if (o.value.types.length) parts.push(o.value.types.join('/'))
  if (Number(o.value.maxRatio) > 0) parts.push('≤' + o.value.maxRatio + 'x')
  return parts.join(' · ')
})

function toggleRegion(code: string) {
  const set = new Set(o.value.excludedRegions ?? [])
  set.has(code) ? set.delete(code) : set.add(code)
  o.value.excludedRegions = [...set]
}

function invertRegions() {
  if (!props.regionStats?.length) return
  const cur = new Set(o.value.excludedRegions ?? [])
  o.value.excludedRegions = props.regionStats.map(([code]) => code).filter((c) => !cur.has(c))
}

const regionLabel = (code: string) => (code === 'ZZ' ? `🌐 ${t('nodes.unknownRegion')}` : `${flagOf(code)} ${regionName(code, locale.value)}`)

function toggleType(tp: string) {
  const set = new Set(o.value.types)
  set.has(tp) ? set.delete(tp) : set.add(tp)
  o.value.types = [...set]
}

const tri = computed(() => [
  { value: 'keep' as const, label: t('options.triKeep') },
  { value: 'on' as const, label: t('options.triOn') },
  { value: 'off' as const, label: t('options.triOff') },
])
const sorts = computed(() => [
  { value: 'none' as const, label: t('options.sortNone') },
  { value: 'name' as const, label: t('options.sortName') },
  { value: 'region' as const, label: t('options.sortRegion') },
  { value: 'type' as const, label: t('options.sortType') },
])
const emojis = computed(() => [
  { value: 'keep' as const, label: t('options.emojiKeep') },
  { value: 'add' as const, label: t('options.emojiAdd') },
  { value: 'remove' as const, label: t('options.emojiRemove') },
])
const allTypes = computed(() => [...new Set([...props.types, ...o.value.types])].sort())
</script>

<template>
  <div class="stack">
    <MExpansion :title="t('options.filter')" :icon="mdiFilterVariant" :summary="filterSummary" default-open>
      <MTextField
        v-if="!hideInclude"
        v-model="o.include"
        mono
        :label="t('options.include')"
        :error="!isValidRegex(o.include) && t('options.regexInvalid')"
        :supporting="t('options.regexHint')"
      />
      <MTextField v-model="o.exclude" mono :label="t('options.exclude')" :error="!isValidRegex(o.exclude) && t('options.regexInvalid')">
        <template #trailing>
          <MIconButton
            v-if="o.exclude !== DEFAULT_EXCLUDE"
            :icon="mdiRestore"
            :label="t('common.reset')"
            size="sm"
            @click.stop="o.exclude = DEFAULT_EXCLUDE"
          />
        </template>
      </MTextField>
      <div v-if="(regionStats?.length ?? 0) > 1">
        <div class="sub-bar">
          <span class="label-medium muted">{{ t('options.regions') }} · {{ t('options.regionsHint') }}</span>
          <span class="sub-actions">
            <MButton variant="text" size="sm" @click="invertRegions">{{ t('options.regionsInvert') }}</MButton>
            <MButton v-if="o.excludedRegions?.length" variant="text" size="sm" @click="o.excludedRegions = []">{{ t('common.reset') }}</MButton>
          </span>
        </div>
        <div class="row">
          <MChip
            v-for="[code, n] in regionStats"
            :key="code"
            filter
            :selected="!(o.excludedRegions ?? []).includes(code)"
            @click="toggleRegion(code)"
          >
            {{ regionLabel(code) }} <span class="count">{{ n }}</span>
          </MChip>
        </div>
      </div>
      <div v-if="allTypes.length > 1 || o.types.length">
        <div class="label-medium muted sub">{{ t('options.types') }}</div>
        <div class="row">
          <MChip filter :selected="!o.types.length" @click="o.types = []">{{ t('options.typesAll') }}</MChip>
          <MChip v-for="tp in allTypes" :key="tp" filter :selected="o.types.includes(tp)" @click="toggleType(tp)">{{ tp }}</MChip>
        </div>
      </div>
      <MTextField v-model="o.maxRatio" type="number" :min="0" :label="t('options.maxRatio')" :supporting="t('options.maxRatioHint')" />
      <MSwitch
        v-model="dropPlaceholders"
        :label="placeholderCount ? `${t('options.dropPlaceholders')} ${t('options.dropPlaceholdersCount', { n: placeholderCount })}` : t('options.dropPlaceholders')"
        :description="t('options.dropPlaceholdersDesc')"
      />
      <MSwitch v-model="o.dedupe" :label="t('options.dedupe')" :description="t('options.dedupeDesc')" />
    </MExpansion>

    <MExpansion v-if="!hideRename" :title="t('options.rename')" :icon="mdiRenameOutline" :summary="o.renames.length ? String(o.renames.length) : ''">
      <div>
        <div class="label-medium muted sub">{{ t('options.emoji') }}</div>
        <MSegmented v-model="o.emoji" :options="emojis" dense />
      </div>
      <TransitionGroup name="rule" tag="div" class="rules">
        <div v-for="(r, i) in o.renames" :key="i" class="rule">
          <MTextField v-model="r.pattern" dense mono :label="t('options.renamePattern')" :error="!isValidRegex(r.pattern) && t('options.regexInvalid')" />
          <span class="arrow"><svg width="20" height="20" viewBox="0 0 24 24"><path :d="mdiArrowRight" fill="currentColor" /></svg></span>
          <MTextField v-model="r.replace" dense mono :label="t('options.renameReplace')" />
          <MIconButton :icon="mdiDeleteOutline" :label="t('common.remove')" @click="o.renames.splice(i, 1)" />
        </div>
      </TransitionGroup>
      <div>
        <MButton variant="tonal" size="sm" :icon="mdiPlus" @click="o.renames.push({ pattern: '', replace: '' })">{{ t('options.renameAdd') }}</MButton>
      </div>
    </MExpansion>

    <MExpansion
      :title="t('options.insecure')"
      :icon="mdiShieldLockOutline"
      :summary="insecureNames.length ? String(insecureNames.length) : ''"
      :default-open="insecureNames.length > 0"
    >
      <InsecureOption v-model="o.insecure" :names="insecureNames" />
    </MExpansion>

    <MSelect v-model="o.sort" :options="sorts" :label="t('options.sort')" :icon="mdiSort" />

    <MExpansion :title="t('options.advanced')" :icon="mdiTune">
      <MSelect v-model="o.udp" :options="tri" :label="t('options.udp')" />
      <MSwitch v-model="o.tfo" :label="t('options.tfo')" />
      <MSwitch v-model="resolveHosts" :label="t('options.resolveHosts')" :description="t('options.resolveHostsDesc')" />
    </MExpansion>
  </div>
</template>

<style scoped>
.sub { margin: 0 0 8px 4px; }
.sub-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px; margin: 0 0 6px 4px; }
.sub-actions { display: flex; gap: 2px; }
.count {
  margin-left: 6px;
  padding: 0 6px;
  border-radius: 8px;
  background: color-mix(in srgb, currentColor 12%, transparent);
  font-size: 11px;
}
.rules { display: flex; flex-direction: column; gap: 8px; }
.rule { display: grid; grid-template-columns: 1fr auto 1fr auto; align-items: start; gap: 8px; }
.rule .arrow { height: 48px; display: grid; place-items: center; color: var(--md-sys-color-on-surface-variant); }
.rule > :last-child { margin-top: 4px; }
.rule-enter-active, .rule-leave-active { transition: all 300ms var(--md-sys-motion-emphasized-decel); }
.rule-enter-from, .rule-leave-to { opacity: 0; transform: translateX(-12px); }
@media (max-width: 480px) {
  .rule { grid-template-columns: 1fr auto; }
  .rule .arrow { display: none; }
  .rule > :nth-child(3) { grid-column: 1; }
  .rule > :last-child { grid-row: 1 / span 2; grid-column: 2; align-self: center; }
}
</style>
