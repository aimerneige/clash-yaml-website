import { ref } from 'vue'

export interface SnackItem {
  id: number
  text: string
  action?: { label: string; run: () => void }
  error?: boolean
  duration: number
}

export const snacks = ref<SnackItem[]>([])
let seq = 0

/** 替代浏览器原生 alert 的全局消息条 */
export function toast(text: string, opts: { action?: SnackItem['action']; error?: boolean; duration?: number } = {}) {
  const item: SnackItem = { id: ++seq, text, duration: opts.duration ?? (opts.action ? 6000 : 3000), ...opts }
  // MD3 规定同一时间只显示一条：新消息替换旧消息
  snacks.value = [item]
  setTimeout(() => dismiss(item.id), item.duration)
}

export function dismiss(id: number) {
  snacks.value = snacks.value.filter((s) => s.id !== id)
}
