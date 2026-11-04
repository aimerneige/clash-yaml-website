import { ref, watch, type Ref } from 'vue'

/** 持久化到 localStorage 的设置（只保存选项，绝不保存订阅内容） */
export function usePersisted<T extends object>(key: string, defaults: T): Ref<T> {
  let initial = structuredClone(defaults)
  try {
    const raw = localStorage.getItem('cy.' + key)
    if (raw) initial = { ...initial, ...JSON.parse(raw) }
  } catch {
    /* ignore */
  }
  const state = ref(initial) as Ref<T>
  watch(state, (v) => localStorage.setItem('cy.' + key, JSON.stringify(v)), { deep: true })
  return state
}
