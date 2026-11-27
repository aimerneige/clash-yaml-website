import { computed } from 'vue'
import { LOCALES } from '@/i18n'
import en from '@/i18n/locales/en-US'
import zh from '@/i18n/locales/zh-CN'
import ja from '@/i18n/locales/ja-JP'
import { appendRules, parseCustomRules, type GroupLabels, type RuleSet } from '@/core'
import { usePersisted } from './persist'

function makeId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
}

interface RuleLibraryState {
  sets: RuleSet[]
  editorMode: 'visual' | 'text'
}

const library = usePersisted<RuleLibraryState>('ruleLibrary', {
  sets: [],
  editorMode: 'visual',
})

/** 跨页面共享的本地自定义规则集列表（保存在 localStorage 的 cy.ruleLibrary） */
export const ruleSets = computed({
  get: () => (Array.isArray(library.value.sets) ? library.value.sets : []),
  set: (v: RuleSet[]) => {
    library.value.sets = v
  },
})

export const libraryEditorMode = computed({
  get: () => library.value.editorMode ?? 'visual',
  set: (v: 'visual' | 'text') => {
    library.value.editorMode = v
  },
})

/** 全部语言包中内置策略组名称到键名的映射，切换界面语言后规则集仍能自动对齐 */
export const BUILTIN_LABEL_MAP = (() => {
  const map = new Map<string, keyof GroupLabels>()
  void LOCALES
  for (const dict of [en.groups, zh.groups, ja.groups]) {
    for (const [k, v] of Object.entries(dict) as [keyof GroupLabels, string][]) {
      map.set(v, k)
    }
  }
  return map
})()

export const enabledRuleCount = computed(() => {
  const seen = new Set<string>()
  for (const s of ruleSets.value) {
    if (!s.enabled) continue
    for (const r of parseCustomRules(s.text).rules) seen.add(r)
  }
  return seen.size
})

export function countRulesInSet(s: RuleSet): number {
  return parseCustomRules(s.text).rules.length
}

export function createRuleSet(name: string, text = '', enabled = true): RuleSet {
  const item: RuleSet = { id: makeId(), name: name.trim(), text: text.trim(), enabled }
  ruleSets.value = [...ruleSets.value, item]
  return item
}

export function appendToRuleSet(id: string, rulesText: string): number {
  const target = ruleSets.value.find((s) => s.id === id)
  if (!target) return 0
  const incoming = parseCustomRules(rulesText).rules
  const res = appendRules(target.text, incoming)
  target.text = res.text
  return res.added
}

export function removeRuleSet(id: string): { item: RuleSet; index: number } | null {
  const index = ruleSets.value.findIndex((s) => s.id === id)
  if (index < 0) return null
  const item = ruleSets.value[index]
  const next = [...ruleSets.value]
  next.splice(index, 1)
  ruleSets.value = next
  return { item, index }
}

export function restoreRuleSet(item: RuleSet, index: number) {
  const next = [...ruleSets.value]
  next.splice(Math.min(index, next.length), 0, item)
  ruleSets.value = next
}

export function moveRuleSet(from: number, to: number) {
  if (to < 0 || to >= ruleSets.value.length || from === to) return
  const next = [...ruleSets.value]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  ruleSets.value = next
}

export function navigateToRules() {
  location.hash = '#/rules'
}
