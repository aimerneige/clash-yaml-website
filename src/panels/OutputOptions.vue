<script setup lang="ts">
import { computed } from 'vue'
import MSegmented from '@/components/MSegmented.vue'
import MSelect from '@/components/MSelect.vue'
import MSwitch from '@/components/MSwitch.vue'
import MTextField from '@/components/MTextField.vue'
import MExpansion from '@/components/MExpansion.vue'
import CustomRulesEditor from './CustomRulesEditor.vue'
import RulePriority from './RulePriority.vue'
import { messages, t } from '@/i18n'
import type { OutputSettings } from '@/composables/output'
import { BUILTIN_LABEL_MAP, ruleSets } from '@/composables/ruleStore'
import { mergeRuleSets, normalizeRuleSettings, parseCustomRules, type ClashTemplate, type OutputFormat, type RegionGroupType } from '@/core'
import { mdiCogOutline, mdiFileTreeOutline, mdiFormatListBulleted, mdiLinkVariant, mdiCodeBraces, mdiLayersOutline, mdiPackageVariantClosed, mdiRoutes, mdiContentSaveOutline, mdiPlaylistEdit, mdiSortVariant } from '@mdi/js'

const s = defineModel<OutputSettings>({ required: true })
const props = defineProps<{ allowOriginal?: boolean; policies?: string[]; sourceRules?: unknown[]; hasEntryDns?: boolean }>()

const formats = computed<{ value: OutputFormat; label: string; icon: string }[]>(() => [
  { value: 'clash', label: t('format.clash'), icon: mdiFileTreeOutline },
  { value: 'singbox', label: t('format.singbox'), icon: mdiCodeBraces },
  { value: 'uri', label: t('format.uri'), icon: mdiLinkVariant },
  { value: 'base64', label: t('format.base64'), icon: mdiFormatListBulleted },
])

const templates = computed(() => {
  const list: { value: ClashTemplate; label: string; description: string; icon: string }[] = [
    { value: 'proxies', label: t('options.tpl.proxies'), description: t('options.tpl.proxiesDesc'), icon: mdiPackageVariantClosed },
    { value: 'basic', label: t('options.tpl.basic'), description: t('options.tpl.basicDesc'), icon: mdiLayersOutline },
    { value: 'full', label: t('options.tpl.full'), description: t('options.tpl.fullDesc'), icon: mdiRoutes },
  ]
  if (props.allowOriginal && s.value.format === 'clash')
    list.push({ value: 'original', label: t('options.tpl.original'), description: t('options.tpl.originalDesc'), icon: mdiContentSaveOutline })
  return list
})

const regionTypes = computed<{ value: RegionGroupType; label: string }[]>(() => [
  { value: 'url-test', label: t('options.rgUrlTest') },
  { value: 'load-balance', label: t('options.rgLoadBalance') },
  { value: 'fallback', label: t('options.rgFallback') },
  { value: 'select', label: t('options.rgSelect') },
])

const ruleCount = computed(() => {
  const merged = mergeRuleSets(ruleSets.value, s.value.customRules ?? '', {
    template: s.value.template,
    labels: messages.value.groups,
    builtinLabelMap: BUILTIN_LABEL_MAP,
    ruleSettings: s.value.ruleSettings,
    autoGroups: s.value.autoGroups !== false,
  })
  return parseCustomRules(merged).rules.length
})
const enabledCount = computed(() => {
  const list = normalizeRuleSettings(s.value.ruleSettings).filter((x) => x.id !== 'custom')
  return t('rules.enabled', { n: list.filter((x) => x.enabled).length, total: list.length })
})
const showPriority = computed(() => s.value.format === 'clash' && templateModel.value === 'full')

const showTemplate = computed(() => s.value.format === 'clash' || s.value.format === 'singbox')
const showGeneral = computed(() => showTemplate.value && s.value.template !== 'proxies' && s.value.template !== 'original')
const showRules = computed(() => s.value.format === 'clash' && templateModel.value !== 'proxies')
const templateModel = computed({
  get: () => (templates.value.some((x) => x.value === s.value.template) ? s.value.template : 'full'),
  set: (v: ClashTemplate) => (s.value.template = v),
})
</script>

<template>
  <div class="stack">
    <div class="field-block">
      <div class="label-large muted block-label">{{ t('options.outputFormat') }}</div>
      <MSegmented v-model="s.format" :options="formats" :label="t('options.outputFormat')" class="formats" />
    </div>
    <Transition name="slide">
      <MSelect v-if="showTemplate" v-model="templateModel" :options="templates" :label="t('options.template')" />
    </Transition>
    <Transition name="slide">
      <MSwitch
        v-if="s.format === 'clash'"
        v-model="s.supportX25519Mlkem768"
        :label="t('options.supportX25519Mlkem768')"
        :description="t('options.supportX25519Mlkem768Desc')"
      />
    </Transition>
    <Transition name="slide">
      <MSwitch
        v-if="showGeneral && s.template === 'full'"
        v-model="s.regionGroups"
        :label="t('options.regionGroups')"
        :description="t('options.regionGroupsDesc')"
      />
    </Transition>
    <Transition name="slide">
      <MSelect
        v-if="showGeneral && s.template === 'full' && s.regionGroups"
        v-model="s.regionGroupType"
        :options="regionTypes"
        :label="t('options.regionGroupType')"
      />
    </Transition>
    <Transition name="slide">
      <MSwitch
        v-if="showGeneral && s.format === 'clash'"
        v-model="s.autoGroups"
        :label="t('options.autoGroups')"
        :description="t('options.autoGroupsDesc')"
      />
    </Transition>
    <Transition name="slide">
      <MExpansion v-if="showPriority" :title="t('rules.priority')" :icon="mdiSortVariant" :summary="enabledCount">
        <RulePriority v-model="s.ruleSettings" :final-label="t('groups.final')" :custom-count="ruleCount" />
      </MExpansion>
    </Transition>
    <Transition name="slide">
      <MExpansion v-if="showRules" :title="t('options.customRules')" :icon="mdiPlaylistEdit" :summary="ruleCount ? String(ruleCount) : ''">
        <CustomRulesEditor
          v-model="s.customRules"
          v-model:mode="s.rulesEditor"
          :policies="policies"
          :proxy-label="t('groups.proxy')"
          :source-rules="templateModel !== 'original' ? sourceRules : undefined"
          :labels="messages.groups"
          enable-presets
        />
      </MExpansion>
    </Transition>
    <Transition name="slide">
      <MExpansion v-if="showGeneral" :title="t('options.general')" :icon="mdiCogOutline" :summary="`:${s.mixedPort}${s.dns ? ' · DNS' : ''}`">
        <div class="grid2">
          <MTextField v-model="s.mixedPort" type="number" :label="t('options.mixedPort')" />
          <MTextField v-model="s.interval" type="number" :label="t('options.interval')" />
        </div>
        <MTextField v-model="s.testUrl" type="url" mono :label="t('options.testUrl')" />
        <div v-if="s.format === 'clash'">
          <MSwitch v-model="s.allowLan" :label="t('options.allowLan')" />
          <MSwitch v-model="s.ipv6" :label="t('options.ipv6')" />
          <MSwitch v-model="s.sniffer" :label="t('options.sniffer')" :description="t('options.snifferDesc')" />
          <MSwitch v-model="s.dns" :label="t('options.dns')" :description="t('options.dnsDesc')" />
          <MSwitch
            v-if="s.dns"
            v-model="s.preserveEntryDns"
            :label="t('options.entryDns')"
            :description="hasEntryDns ? `${t('options.entryDnsDetected')} · ${t('options.entryDnsDesc')}` : t('options.entryDnsDesc')"
          />
        </div>
      </MExpansion>
    </Transition>
  </div>
</template>

<style scoped>
.block-label { margin: 0 0 8px 4px; }
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.formats :deep(.seg) { padding: 0 6px; }
@media (max-width: 520px) {
  .formats { flex-wrap: wrap; border-radius: 20px; }
  .formats :deep(.seg) { flex-basis: 50%; border-radius: 0 !important; }
  .formats :deep(.seg:nth-child(1)) { border-top-left-radius: 20px !important; }
  .formats :deep(.seg:nth-child(2)) { border-top-right-radius: 20px !important; }
  .formats :deep(.seg:nth-child(3)) { border-bottom-left-radius: 20px !important; border-left: none; border-top: 1px solid var(--md-sys-color-outline); }
  .formats :deep(.seg:nth-child(4)) { border-bottom-right-radius: 20px !important; border-top: 1px solid var(--md-sys-color-outline); }
}
.slide-enter-active, .slide-leave-active { transition: opacity 200ms linear, transform 300ms var(--md-sys-motion-emphasized-decel); }
.slide-enter-from, .slide-leave-to { opacity: 0; transform: translateY(-8px); }
</style>
