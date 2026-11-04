import { ref, watch, watchEffect } from 'vue'
import { Hct, MaterialDynamicColors, SchemeTonalSpot, argbFromHex, hexFromArgb } from '@material/material-color-utilities'

export type ThemeMode = 'light' | 'dark' | 'system'

const ROLES = [
  'primary', 'onPrimary', 'primaryContainer', 'onPrimaryContainer',
  'secondary', 'onSecondary', 'secondaryContainer', 'onSecondaryContainer',
  'tertiary', 'onTertiary', 'tertiaryContainer', 'onTertiaryContainer',
  'error', 'onError', 'errorContainer', 'onErrorContainer',
  'background', 'onBackground', 'surface', 'onSurface', 'surfaceVariant', 'onSurfaceVariant',
  'surfaceDim', 'surfaceBright', 'surfaceContainerLowest', 'surfaceContainerLow', 'surfaceContainer',
  'surfaceContainerHigh', 'surfaceContainerHighest', 'inverseSurface', 'inverseOnSurface', 'inversePrimary',
  'outline', 'outlineVariant', 'shadow', 'scrim', 'surfaceTint',
] as const

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())

export const SEED_COLORS = ['#6750A4', '#0B57D0', '#00639B', '#006A6A', '#386A20', '#7C5800', '#9C4146', '#8E4585']

const KEY_MODE = 'cy.theme.mode'
const KEY_SEED = 'cy.theme.seed'

export const themeMode = ref<ThemeMode>((localStorage.getItem(KEY_MODE) as ThemeMode) || 'system')
export const seedColor = ref<string>(localStorage.getItem(KEY_SEED) || SEED_COLORS[0])
export const isDark = ref(false)

const media = window.matchMedia('(prefers-color-scheme: dark)')

function apply() {
  const dark = themeMode.value === 'dark' || (themeMode.value === 'system' && media.matches)
  isDark.value = dark
  const scheme = new SchemeTonalSpot(Hct.fromInt(argbFromHex(seedColor.value)), dark, 0)
  const root = document.documentElement
  for (const role of ROLES) {
    const color = (MaterialDynamicColors as any)[role]
    if (color) root.style.setProperty(`--md-sys-color-${kebab(role)}`, hexFromArgb(color.getArgb(scheme)))
  }
  root.dataset.theme = dark ? 'dark' : 'light'
  root.style.colorScheme = dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', hexFromArgb(MaterialDynamicColors.surfaceContainer.getArgb(scheme)))
}

export function initTheme() {
  watchEffect(apply)
  media.addEventListener('change', apply)
  watch(themeMode, (v) => localStorage.setItem(KEY_MODE, v))
  watch(seedColor, (v) => localStorage.setItem(KEY_SEED, v))
}

/** 切换主题时用 View Transitions 做圆形扩散动画（浏览器不支持时直接切换） */
export function setThemeMode(mode: ThemeMode, origin?: { x: number; y: number }) {
  const doc = document as any
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!doc.startViewTransition || !origin || reduce) {
    themeMode.value = mode
    return
  }
  const r = Math.hypot(Math.max(origin.x, innerWidth - origin.x), Math.max(origin.y, innerHeight - origin.y))
  const t = doc.startViewTransition(() => {
    themeMode.value = mode
    apply()
  })
  t.ready.then(() => {
    document.documentElement.animate(
      { clipPath: [`circle(0px at ${origin.x}px ${origin.y}px)`, `circle(${r}px at ${origin.x}px ${origin.y}px)`] },
      { duration: 500, easing: 'cubic-bezier(0.2, 0, 0, 1)', pseudoElement: '::view-transition-new(root)' },
    )
  })
}
