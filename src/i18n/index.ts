import { computed, ref, watch } from 'vue'
import type { MessageKey, Messages } from './types'
import en from './locales/en-US'
import zh from './locales/zh-CN'
import ja from './locales/ja-JP'

export type { MessageKey, Messages }

export interface LocaleMeta {
  code: string
  /** 语言自称，用于语言菜单 */
  name: string
  messages: Messages
}

/**
 * 语言注册表。新增语言只需：
 *   1. 在 locales/ 下新建文件，导出满足 Messages 类型的对象
 *   2. 在这里追加一项
 */
export const LOCALES: LocaleMeta[] = [
  { code: 'zh-CN', name: '简体中文', messages: zh },
  { code: 'en-US', name: 'English', messages: en },
  { code: 'ja-JP', name: '日本語', messages: ja },
]

const FALLBACK = 'en-US'
const KEY = 'cy.locale'

function detect(): string {
  const saved = localStorage.getItem(KEY)
  if (saved && LOCALES.some((l) => l.code === saved)) return saved
  for (const lang of navigator.languages ?? [navigator.language]) {
    const exact = LOCALES.find((l) => l.code.toLowerCase() === lang.toLowerCase())
    if (exact) return exact.code
    const prefix = LOCALES.find((l) => l.code.split('-')[0] === lang.split('-')[0])
    if (prefix) return prefix.code
  }
  return FALLBACK
}

export const locale = ref(detect())

const current = computed(() => LOCALES.find((l) => l.code === locale.value) ?? LOCALES[0])
const fallback = LOCALES.find((l) => l.code === FALLBACK)!

function lookup(msgs: Messages, key: string): string | undefined {
  let node: any = msgs
  for (const part of key.split('.')) {
    node = node?.[part]
    if (node === undefined) return undefined
  }
  return typeof node === 'string' ? node : undefined
}

export function t(key: MessageKey | string, params?: Record<string, string | number>): string {
  const raw = lookup(current.value.messages, key) ?? lookup(fallback.messages, key) ?? key
  if (!params) return raw
  return raw.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m))
}

/** 返回当前语言的完整消息对象（用于需要整块数据的场景） */
export const messages = computed(() => current.value.messages)

export function setLocale(code: string) {
  if (LOCALES.some((l) => l.code === code)) locale.value = code
}

export function initI18n() {
  const apply = () => {
    document.documentElement.lang = locale.value
    document.title = t('app.title')
  }
  apply()
  watch(locale, (v) => {
    localStorage.setItem(KEY, v)
    apply()
  })
}
