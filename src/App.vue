<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import ConvertView from '@/views/ConvertView.vue'
import NormalizeView from '@/views/NormalizeView.vue'
import RulesView from '@/views/RulesView.vue'
import SanitizeView from '@/views/SanitizeView.vue'
import MIcon from '@/components/MIcon.vue'
import MIconButton from '@/components/MIconButton.vue'
import MMenu from '@/components/MMenu.vue'
import MMenuItem from '@/components/MMenuItem.vue'
import MDialog from '@/components/MDialog.vue'
import MButton from '@/components/MButton.vue'
import MSnackbar from '@/components/MSnackbar.vue'
import { vRipple } from '@/directives/ripple'
import { vTooltip } from '@/directives/tooltip'
import { LOCALES, locale, setLocale, t } from '@/i18n'
import { SEED_COLORS, isDark, seedColor, setThemeMode, themeMode, type ThemeMode } from '@/theme/theme'
import {
  mdiSwapHorizontal, mdiCallMerge, mdiShieldLockOutline, mdiShieldLock, mdiGithub, mdiTranslate, mdiWeatherSunny, mdiWeatherNight,
  mdiThemeLightDark, mdiInformationOutline, mdiCheck, mdiMenuDown, mdiSwapHorizontalBold, mdiCallSplit, mdiLanConnect, mdiWifiOff,
  mdiBookmarkMultipleOutline, mdiBookmarkMultiple,
} from '@mdi/js'

const REPO = 'https://github.com/aimerneige/clash-yaml-website'

type Route = 'convert' | 'normalize' | 'rules' | 'sanitize'
const routes: { id: Route; icon: string; activeIcon: string }[] = [
  { id: 'convert', icon: mdiSwapHorizontal, activeIcon: mdiSwapHorizontalBold },
  { id: 'normalize', icon: mdiCallMerge, activeIcon: mdiCallSplit },
  { id: 'rules', icon: mdiBookmarkMultipleOutline, activeIcon: mdiBookmarkMultiple },
  { id: 'sanitize', icon: mdiShieldLockOutline, activeIcon: mdiShieldLock },
]

function fromHash(): Route {
  const h = location.hash.replace(/^#\/?/, '') as Route
  return routes.some((r) => r.id === h) ? h : 'convert'
}
const route = ref<Route>(fromHash())
const views = { convert: ConvertView, normalize: NormalizeView, rules: RulesView, sanitize: SanitizeView }

function go(r: Route) {
  if (route.value === r) return
  route.value = r
  history.replaceState(null, '', `#/${r}`)
  window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
}
const onHash = () => {
  route.value = fromHash()
  window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
}

/* 顶栏滚动时提升色调（MD3 on-scroll 状态） */
const scrolled = ref(false)
const onScroll = () => (scrolled.value = window.scrollY > 4)
onMounted(() => {
  window.addEventListener('hashchange', onHash)
  window.addEventListener('scroll', onScroll, { passive: true })
})
onBeforeUnmount(() => {
  window.removeEventListener('hashchange', onHash)
  window.removeEventListener('scroll', onScroll)
})

/* 菜单 */
const langBtn = ref<HTMLElement>()
const themeBtn = ref<HTMLElement>()
const langOpen = ref(false)
const themeOpen = ref(false)
const aboutOpen = ref(false)
const currentLang = computed(() => LOCALES.find((l) => l.code === locale.value)?.name ?? '')

const themeIcon = computed(() => (themeMode.value === 'system' ? mdiThemeLightDark : isDark.value ? mdiWeatherNight : mdiWeatherSunny))
const themeModes = computed<{ id: ThemeMode; label: string; icon: string }[]>(() => [
  { id: 'light', label: t('theme.light'), icon: mdiWeatherSunny },
  { id: 'dark', label: t('theme.dark'), icon: mdiWeatherNight },
  { id: 'system', label: t('theme.system'), icon: mdiThemeLightDark },
])

function pickTheme(mode: ThemeMode) {
  themeOpen.value = false
  const r = themeBtn.value?.getBoundingClientRect()
  setThemeMode(mode, r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : undefined)
}

const PROTOCOLS = 'Shadowsocks (SIP002 / SIP003 plugins), ShadowsocksR, VMess, VLESS (Reality / Vision), Trojan, Hysteria, Hysteria2, TUIC v5, AnyTLS, SOCKS5, HTTP(S), WireGuard'
</script>

<template>
  <div class="shell">
    <!-- 顶部应用栏 -->
    <header class="top-bar" :class="{ scrolled }">
      <div class="brand">
        <div class="logo"><MIcon :path="mdiLanConnect" :size="22" /></div>
        <span class="title-large app-title full">{{ t('app.title') }}</span>
        <span class="title-large app-title short">{{ t('app.short') }}</span>
        <span class="offline label-medium" v-tooltip="t('about.privacy')"><MIcon :path="mdiWifiOff" :size="14" />{{ t('app.badge') }}</span>
      </div>
      <span class="spacer" />
      <button
        ref="langBtn"
        v-ripple
        v-tooltip="t('app.language')"
        type="button"
        class="lang-btn state-layer label-large"
        :aria-expanded="langOpen"
        @click="langOpen = !langOpen"
      >
        <MIcon :path="mdiTranslate" :size="20" />
        <span class="lang-name">{{ currentLang }}</span>
        <MIcon :path="mdiMenuDown" :size="20" class="caret" :class="{ open: langOpen }" />
      </button>
      <span ref="themeBtn" class="anchor">
        <MIconButton :icon="themeIcon" :label="t('app.theme')" @click="themeOpen = !themeOpen" />
      </span>
      <MIconButton :icon="mdiInformationOutline" :label="t('app.about')" @click="aboutOpen = true" />
      <MIconButton :icon="mdiGithub" :label="t('app.github')" :href="REPO" />
    </header>

    <MMenu v-model:open="langOpen" :anchor="langBtn" align="end" :min-width="180">
      <MMenuItem
        v-for="l in LOCALES"
        :key="l.code"
        role="menuitemradio"
        :selected="l.code === locale"
        check
        @select="setLocale(l.code); langOpen = false"
      >
        {{ l.name }}
      </MMenuItem>
    </MMenu>

    <MMenu v-model:open="themeOpen" :anchor="themeBtn" align="end" :min-width="240">
      <MMenuItem
        v-for="m in themeModes"
        :key="m.id"
        role="menuitemradio"
        :icon="m.icon"
        :selected="themeMode === m.id"
        check
        @select="pickTheme(m.id)"
      >
        {{ m.label }}
      </MMenuItem>
      <div class="menu-divider" />
      <div class="label-medium menu-sub">{{ t('theme.color') }}</div>
      <div class="swatches">
        <button
          v-for="c in SEED_COLORS"
          :key="c"
          v-ripple
          type="button"
          role="menuitemradio"
          class="swatch"
          :class="{ on: c === seedColor }"
          :style="{ '--c': c }"
          :aria-checked="c === seedColor"
          :aria-label="c"
          tabindex="-1"
          @click="seedColor = c"
        >
          <Transition name="sw"><MIcon v-if="c === seedColor" :path="mdiCheck" :size="18" /></Transition>
        </button>
      </div>
    </MMenu>

    <!-- 导航：宽屏为侧边导航栏，窄屏为底部导航栏 -->
    <nav class="nav" :aria-label="t('app.title')">
      <button
        v-for="r in routes"
        :key="r.id"
        v-ripple
        type="button"
        class="nav-item"
        :class="{ active: route === r.id }"
        :aria-current="route === r.id ? 'page' : undefined"
        @click="go(r.id)"
      >
        <span class="indicator state-layer">
          <MIcon :path="route === r.id ? r.activeIcon : r.icon" />
        </span>
        <span class="label-medium nav-label">{{ t('nav.' + r.id) }}</span>
      </button>
      <span class="nav-spacer" />
    </nav>

    <main class="main">
      <KeepAlive>
        <component :is="views[route]" :key="route" />
      </KeepAlive>
    </main>

    <MDialog v-model:open="aboutOpen" :title="t('about.title')" :icon="mdiShieldLockOutline">
      <div class="about">
        <h3 class="title-small">{{ t('about.privacy') }}</h3>
        <p>{{ t('about.body') }}</p>
        <h3 class="title-small">{{ t('about.protocols') }}</h3>
        <p>{{ PROTOCOLS }}</p>
        <h3 class="title-small">{{ t('about.shortcuts') }}</h3>
        <p>{{ t('about.shortcutsBody') }}</p>
        <p class="muted">{{ t('about.license') }}</p>
      </div>
      <template #actions>
        <MButton variant="text" :icon="mdiGithub" :href="REPO" target="_blank" rel="noopener noreferrer">GitHub</MButton>
        <MButton variant="text" @click="aboutOpen = false">{{ t('common.close') }}</MButton>
      </template>
    </MDialog>

    <MSnackbar />
  </div>
</template>

<style scoped>
.shell { --rail: 96px; --bar: 64px; min-height: 100vh; }

/* top app bar */
.top-bar {
  position: sticky;
  top: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  gap: 4px;
  height: var(--bar);
  padding: 0 12px 0 calc(var(--rail) + 8px);
  background: var(--md-sys-color-surface);
  transition: background-color 250ms linear, box-shadow 250ms linear;
}
.top-bar.scrolled { background: var(--md-sys-color-surface-container); }
.brand { display: flex; align-items: center; gap: 12px; min-width: 0; }
.logo {
  width: 36px;
  height: 36px;
  display: none;
  place-items: center;
  border-radius: var(--md-sys-shape-md);
  background: var(--md-sys-color-primary);
  color: var(--md-sys-color-on-primary);
  flex: none;
}
.app-title { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.app-title.short { display: none; }
.offline {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 10px 2px 8px;
  border-radius: var(--md-sys-shape-sm);
  background: var(--md-sys-color-tertiary-container);
  color: var(--md-sys-color-on-tertiary-container);
  white-space: nowrap;
}
.lang-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 40px;
  padding: 0 8px 0 12px;
  border: none;
  border-radius: var(--md-sys-shape-full);
  background: transparent;
  color: var(--md-sys-color-on-surface-variant);
  cursor: pointer;
  transition: border-radius 350ms var(--md-sys-motion-spring), transform 350ms var(--md-sys-motion-spring);
}
.lang-btn:active { border-radius: var(--md-sys-shape-md); transform: scale(0.95); transition-duration: 120ms; }
.lang-btn:focus-visible { outline: 3px solid var(--md-sys-color-secondary); }
.caret { transition: transform 300ms var(--md-sys-motion-spring); }
.caret.open { transform: rotate(180deg); }
.anchor { display: inline-flex; }

.menu-divider { height: 1px; margin: 8px 0; background: var(--md-sys-color-outline-variant); }
.menu-sub { padding: 4px 16px 8px; color: var(--md-sys-color-on-surface-variant); }
.swatches { display: grid; grid-template-columns: repeat(4, 40px); gap: 12px; padding: 4px 16px 12px; justify-content: space-between; }
.swatch {
  position: relative;
  width: 40px;
  height: 40px;
  border: none;
  border-radius: 50%;
  background: var(--c);
  color: #fff;
  display: grid;
  place-items: center;
  cursor: pointer;
  overflow: hidden;
  isolation: isolate;
  transition: border-radius 350ms var(--md-sys-motion-spring), transform 350ms var(--md-sys-motion-spring), box-shadow 200ms linear;
}
.swatch:hover { transform: scale(1.08); }
.swatch:active { transform: scale(0.9); }
.swatch.on { border-radius: 12px; box-shadow: 0 0 0 3px var(--md-sys-color-surface-container), 0 0 0 5px var(--c); }
.swatch:focus-visible { box-shadow: 0 0 0 3px var(--md-sys-color-surface-container), 0 0 0 5px var(--md-sys-color-secondary); }
.sw-enter-active, .sw-leave-active { transition: transform 300ms var(--md-sys-motion-spring), opacity 150ms; }
.sw-enter-from, .sw-leave-to { transform: scale(0) rotate(-90deg); opacity: 0; }

/* navigation rail */
.nav {
  position: fixed;
  z-index: 60;
  top: 0;
  left: 0;
  bottom: 0;
  width: var(--rail);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 88px 0 24px;
  background: var(--md-sys-color-surface);
}
.nav-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  width: 80px;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--md-sys-color-on-surface-variant);
  cursor: pointer;
  outline: none;
  position: relative;
  overflow: visible;
}
.nav-item :deep(.md-ripple) { display: none; }
.indicator {
  position: relative;
  width: 56px;
  height: 32px;
  display: grid;
  place-items: center;
  border-radius: 16px;
  color: var(--md-sys-color-on-surface-variant);
  transition: transform 300ms var(--md-sys-motion-spring);
}
.indicator::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: var(--md-sys-color-secondary-container);
  transform: scaleX(0.3);
  opacity: 0;
  transition: transform 400ms var(--md-sys-motion-spring), opacity 150ms linear;
  z-index: -2;
}
.nav-item:hover .indicator::before { opacity: var(--md-state-hover); }
.nav-item:active .indicator { transform: scale(0.92); }
.nav-item:focus-visible .indicator { outline: 3px solid var(--md-sys-color-secondary); outline-offset: 2px; }
.nav-item.active .indicator { color: var(--md-sys-color-on-secondary-container); }
.nav-item.active .indicator::after { transform: scaleX(1); opacity: 1; }
.nav-item.active .nav-label { color: var(--md-sys-color-on-surface); font-weight: 700; }
.nav-label { transition: color 200ms linear; text-align: center; }
.nav-spacer { flex: 1; }

.main { padding-left: var(--rail); padding-bottom: env(safe-area-inset-bottom); }

.about h3 { margin: 16px 0 4px; color: var(--md-sys-color-on-surface); }
.about h3:first-child { margin-top: 0; }
.about p { margin: 0 0 8px; }

@media (max-width: 840px) {
  .shell { --rail: 0px; }
  .top-bar { padding: 0 4px 0 16px; }
  .logo { display: grid; }
  .nav {
    top: auto;
    right: 0;
    width: auto;
    height: calc(80px + env(safe-area-inset-bottom));
    flex-direction: row;
    justify-content: space-around;
    padding: 12px 0 calc(16px + env(safe-area-inset-bottom));
    background: var(--md-sys-color-surface-container);
    gap: 0;
  }
  .nav-spacer { display: none; }
  .nav-item { flex: 1; }
  .main { padding-bottom: calc(88px + env(safe-area-inset-bottom)); }
}
@media (max-width: 600px) {
  .app-title { font-size: 18px; }
  .app-title.full { display: none; }
  .app-title.short { display: block; }
  .lang-name, .offline { display: none; }
  .brand { gap: 10px; }
}
@media (max-width: 380px) {
  .app-title { display: none; }
}
</style>
