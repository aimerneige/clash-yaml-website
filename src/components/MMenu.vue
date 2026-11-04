<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    open: boolean
    anchor: HTMLElement | null | undefined
    align?: 'start' | 'end'
    matchWidth?: boolean
    minWidth?: number
    id?: string
  }>(),
  { align: 'start', minWidth: 112 },
)
const emit = defineEmits<{ 'update:open': [boolean] }>()

const menu = ref<HTMLElement>()
const style = ref<Record<string, string>>({})
const placeUp = ref(false)
let returnFocus: HTMLElement | null = null

function position() {
  const a = props.anchor
  const m = menu.value
  if (!a || !m) return
  const r = a.getBoundingClientRect()
  const gap = 4
  const below = innerHeight - r.bottom - gap - 8
  const above = r.top - gap - 8
  const natural = m.scrollHeight
  placeUp.value = natural > below && above > below
  const maxH = Math.max(120, placeUp.value ? above : below)
  const width = props.matchWidth ? r.width : undefined
  const w = Math.max(width ?? 0, props.minWidth, m.offsetWidth)
  let left = props.align === 'end' ? r.right - w : r.left
  left = Math.min(Math.max(8, left), innerWidth - w - 8)
  style.value = {
    left: `${left}px`,
    top: placeUp.value ? 'auto' : `${r.bottom + gap}px`,
    bottom: placeUp.value ? `${innerHeight - r.top + gap}px` : 'auto',
    maxHeight: `${maxH}px`,
    minWidth: `${Math.max(width ?? 0, props.minWidth)}px`,
    ...(props.matchWidth ? { width: `${r.width}px` } : {}),
  }
}

function items() {
  return Array.from(menu.value?.querySelectorAll<HTMLElement>('[role="menuitem"],[role="option"],[role="menuitemradio"]') ?? []).filter(
    (el) => !el.hasAttribute('disabled'),
  )
}

function close(restore = true) {
  emit('update:open', false)
  if (restore) returnFocus?.focus?.()
}

function onKey(e: KeyboardEvent) {
  const list = items()
  const idx = list.indexOf(document.activeElement as HTMLElement)
  if (e.key === 'Escape') {
    e.preventDefault()
    close()
  } else if (e.key === 'ArrowDown') {
    e.preventDefault()
    list[(idx + 1) % list.length]?.focus()
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    list[(idx - 1 + list.length) % list.length]?.focus()
  } else if (e.key === 'Home') {
    e.preventDefault()
    list[0]?.focus()
  } else if (e.key === 'End') {
    e.preventDefault()
    list[list.length - 1]?.focus()
  } else if (e.key === 'Tab') {
    close(false)
  }
}

function onOutside(e: PointerEvent) {
  const t = e.target as Node
  if (menu.value?.contains(t) || props.anchor?.contains(t)) return
  close(false)
}

const onReflow = () => position()

watch(
  () => props.open,
  async (open) => {
    if (open) {
      returnFocus = (document.activeElement as HTMLElement) ?? null
      await nextTick()
      position()
      const list = items()
      const sel = list.find((el) => el.getAttribute('aria-selected') === 'true' || el.getAttribute('aria-checked') === 'true')
      ;(sel ?? list[0])?.focus({ preventScroll: true })
      sel?.scrollIntoView({ block: 'nearest' })
      document.addEventListener('pointerdown', onOutside, true)
      window.addEventListener('resize', onReflow)
      window.addEventListener('scroll', onReflow, true)
    } else {
      document.removeEventListener('pointerdown', onOutside, true)
      window.removeEventListener('resize', onReflow)
      window.removeEventListener('scroll', onReflow, true)
    }
  },
)

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onOutside, true)
  window.removeEventListener('resize', onReflow)
  window.removeEventListener('scroll', onReflow, true)
})

defineExpose({ close })
</script>

<template>
  <Teleport to="body">
    <Transition name="menu">
      <div
        v-if="open"
        :id="id"
        ref="menu"
        class="m-menu"
        :class="{ up: placeUp }"
        :style="style"
        role="menu"
        tabindex="-1"
        @keydown="onKey"
      >
        <slot :close="close" />
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.m-menu {
  position: fixed;
  z-index: 1000;
  padding: 8px 0;
  overflow-y: auto;
  background: var(--md-sys-color-surface-container);
  color: var(--md-sys-color-on-surface);
  border-radius: var(--md-sys-shape-xs);
  box-shadow: var(--md-elev-2);
  transform-origin: top center;
  outline: none;
  overscroll-behavior: contain;
  border-radius: var(--md-sys-shape-lg);
}
.m-menu.up { transform-origin: bottom center; }
.menu-enter-active { transition: transform 280ms var(--md-sys-motion-emphasized-decel), opacity 120ms linear, clip-path 280ms var(--md-sys-motion-emphasized-decel); }
.menu-leave-active { transition: transform 150ms var(--md-sys-motion-emphasized-accel), opacity 150ms linear; }
.menu-enter-from { transform: scaleY(0.6); opacity: 0; clip-path: inset(0 0 60% 0 round 16px); }
.m-menu.up.menu-enter-from { clip-path: inset(60% 0 0 0 round 16px); }
.menu-leave-to { opacity: 0; transform: scaleY(0.9); }
</style>
