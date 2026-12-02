<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { encode } from 'uqr'
import MDialog from '@/components/MDialog.vue'
import MButton from '@/components/MButton.vue'
import MIcon from '@/components/MIcon.vue'
import { copyText } from '@/composables/io'
import { emitProxyLink, flagOf, isInsecure, regionName, type ProcessedProxy } from '@/core'
import { locale, t } from '@/i18n'
import { mdiCheck, mdiContentCopy, mdiLinkVariant, mdiQrcode, mdiShieldAlertOutline } from '@mdi/js'

const props = defineProps<{
  open: boolean
  node: ProcessedProxy | null
  showSource?: boolean
}>()

const emit = defineEmits<{ 'update:open': [boolean] }>()

const showQr = ref(false)
const copied = ref(false)
let copyTimer = 0

watch(
  () => [props.open, props.node] as const,
  ([open]) => {
    if (!open) {
      showQr.value = false
      copied.value = false
      clearTimeout(copyTimer)
    } else {
      copied.value = false
      clearTimeout(copyTimer)
    }
  },
)

onBeforeUnmount(() => clearTimeout(copyTimer))

const shareLink = computed(() => (props.node ? emitProxyLink(props.node.proxy) : null))

const scheme = computed(() => {
  const link = shareLink.value
  if (!link) return ''
  const idx = link.indexOf('://')
  return idx > 0 ? link.slice(0, idx) : ''
})

const qrSvg = computed<{ size: number; path: string } | null>(() => {
  if (!showQr.value || !shareLink.value) return null
  try {
    const qr = encode(shareLink.value, { ecc: 'M', border: 2 })
    let path = ''
    for (let y = 0; y < qr.size; y++) {
      const row = qr.data[y]
      for (let x = 0; x < qr.size; x++) {
        if (row[x]) path += `M${x} ${y}h1v1h-1z`
      }
    }
    return { size: qr.size, path }
  } catch {
    return null
  }
})

interface DetailField {
  key: string
  value: string
  mono?: boolean
}

function flattenObject(obj: Record<string, unknown>, prefix = ''): DetailField[] {
  const out: DetailField[] = []
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null || v === '') continue
    const key = prefix ? `${prefix}.${k}` : k
    if (Array.isArray(v)) {
      if (!v.length) continue
      out.push({ key, value: v.map((item) => (typeof item === 'object' ? JSON.stringify(item) : String(item))).join(', '), mono: true })
    } else if (typeof v === 'object') {
      out.push(...flattenObject(v as Record<string, unknown>, key))
    } else {
      out.push({ key, value: String(v), mono: true })
    }
  }
  return out
}

const detailFields = computed<DetailField[]>(() => {
  if (!props.node) return []
  const { name: _name, type: _type, server, port, ...rest } = props.node.proxy
  const fields: DetailField[] = [
    { key: t('nodes.server'), value: `${server}:${port}`, mono: true },
  ]
  fields.push(...flattenObject(rest))
  return fields
})

async function copyShareLink() {
  if (!shareLink.value) return
  if (await copyText(shareLink.value)) {
    copied.value = true
    clearTimeout(copyTimer)
    copyTimer = window.setTimeout(() => (copied.value = false), 1600)
  }
}

function selectLink(e: Event) {
  const el = e.currentTarget as HTMLElement | null
  if (!el) return
  const range = document.createRange()
  range.selectNodeContents(el)
  const sel = window.getSelection()
  sel?.removeAllRanges()
  sel?.addRange(range)
}
</script>

<template>
  <MDialog :open="open" :title="node?.proxy.name ?? ''" @update:open="emit('update:open', $event)">
    <div v-if="node" class="node-detail">
      <div class="meta-row">
        <span class="type label-small">{{ node.proxy.type }}</span>
        <span class="badge label-medium">
          {{ node.region ? `${flagOf(node.region)} ${regionName(node.region, locale)}` : t('nodes.unknownRegion') }}
        </span>
        <span v-if="showSource && node.source" class="badge label-medium muted">{{ node.source }}</span>
        <span v-if="isInsecure(node.proxy)" class="badge insecure label-medium">
          <MIcon :path="mdiShieldAlertOutline" :size="15" />
          {{ t('nodes.insecure') }}
        </span>
      </div>

      <section class="section">
        <div class="section-head">
          <span class="label-large section-title">
            <MIcon :path="mdiLinkVariant" :size="16" />
            {{ shareLink ? t('nodes.shareLink', { scheme: `${scheme}://` }) : t('nodes.shareLinkPlain') }}
          </span>
        </div>

        <template v-if="shareLink">
          <div class="link-box mono" tabindex="0" :title="t('nodes.clickToSelect')" @click="selectLink">
            {{ shareLink }}
          </div>

          <Transition name="qr-reveal">
            <div v-if="showQr" class="qr-panel">
              <div v-if="qrSvg" class="qr-card">
                <svg
                  class="qr-svg"
                  :viewBox="`0 0 ${qrSvg.size} ${qrSvg.size}`"
                  shape-rendering="crispEdges"
                  role="img"
                  :aria-label="t('nodes.qrAlt', { name: node.proxy.name })"
                >
                  <rect width="100%" height="100%" fill="#ffffff" />
                  <path :d="qrSvg.path" fill="#000000" />
                </svg>
              </div>
              <p v-else class="body-small qr-error">{{ t('nodes.qrTooLong') }}</p>
              <span class="label-small muted">{{ t('nodes.qrHint', { scheme: `${scheme}://` }) }}</span>
            </div>
          </Transition>
        </template>
        <p v-else class="body-small muted no-link">{{ t('nodes.noShareLink', { type: node.proxy.type }) }}</p>
      </section>

      <section class="section">
        <div class="section-head">
          <span class="label-large section-title">{{ t('nodes.detailInfo') }}</span>
        </div>
        <dl class="kv-list">
          <div v-for="field in detailFields" :key="field.key" class="kv-row">
            <dt class="label-medium muted">{{ field.key }}</dt>
            <dd :class="field.mono ? 'mono' : 'body-medium'">{{ field.value }}</dd>
          </div>
        </dl>
      </section>
    </div>

    <template #actions>
      <MButton
        v-if="shareLink"
        variant="outlined"
        :icon="mdiQrcode"
        @click="showQr = !showQr"
      >
        {{ showQr ? t('nodes.hideQr') : t('nodes.showQr') }}
      </MButton>
      <MButton
        v-if="shareLink"
        variant="filled"
        :icon="copied ? mdiCheck : mdiContentCopy"
        @click="copyShareLink"
      >
        {{ t('nodes.copyLink', { scheme: `${scheme}://` }) }}
      </MButton>
      <MButton variant="text" @click="emit('update:open', false)">{{ t('common.close') }}</MButton>
    </template>
  </MDialog>
</template>

<style scoped>
.node-detail {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.meta-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.type {
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  border-radius: var(--md-sys-shape-sm);
  background: var(--md-sys-color-tertiary-container);
  color: var(--md-sys-color-on-tertiary-container);
  text-transform: uppercase;
}

.badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 10px;
  border-radius: var(--md-sys-shape-sm);
  background: var(--md-sys-color-surface-container);
  color: var(--md-sys-color-on-surface);
}

.badge.insecure {
  background: var(--md-sys-color-error-container);
  color: var(--md-sys-color-on-error-container);
}

.section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.section-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--md-sys-color-on-surface);
}

.link-box {
  padding: 10px 12px;
  border-radius: var(--md-sys-shape-md);
  background: var(--md-sys-color-surface-container-lowest);
  box-shadow: inset 0 0 0 1px var(--md-sys-color-outline-variant);
  color: var(--md-sys-color-on-surface);
  font-size: 12px;
  line-height: 1.5;
  word-break: break-all;
  max-height: 112px;
  overflow-y: auto;
  cursor: text;
  user-select: all;
}

.no-link {
  margin: 0;
}

.qr-panel {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 14px;
  border-radius: var(--md-sys-shape-md);
  background: var(--md-sys-color-surface-container);
}

.qr-card {
  padding: 10px;
  border-radius: var(--md-sys-shape-md);
  background: #ffffff;
  box-shadow: var(--md-elev-1);
}

.qr-svg {
  display: block;
  width: 208px;
  height: 208px;
}

.qr-error {
  margin: 0;
  color: var(--md-sys-color-error);
}

.kv-list {
  margin: 0;
  border-radius: var(--md-sys-shape-md);
  background: var(--md-sys-color-surface-container-lowest);
  box-shadow: inset 0 0 0 1px var(--md-sys-color-outline-variant);
  overflow: hidden;
}

.kv-row {
  display: grid;
  grid-template-columns: minmax(110px, 150px) minmax(0, 1fr);
  gap: 12px;
  padding: 8px 12px;
  border-bottom: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 50%, transparent);
}

.kv-row:last-child {
  border-bottom: none;
}

.kv-row dt {
  margin: 0;
  word-break: break-word;
}

.kv-row dd {
  margin: 0;
  color: var(--md-sys-color-on-surface);
  word-break: break-all;
}

.mono {
  font-family: var(--md-ref-typeface-mono);
  font-size: 12px;
}

.muted {
  color: var(--md-sys-color-on-surface-variant);
}

.qr-reveal-enter-active,
.qr-reveal-leave-active {
  transition: opacity 180ms linear, transform 220ms var(--md-sys-motion-emphasized-decel);
}

.qr-reveal-enter-from,
.qr-reveal-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

@media (max-width: 520px) {
  .kv-row {
    grid-template-columns: 1fr;
    gap: 2px;
  }
}
</style>
