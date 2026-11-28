import { customRef } from 'vue'
import { t } from '@/i18n'
import { toast } from './snackbar'

const MAX = 10 * 1024 * 1024

export async function readFiles(files: File[]): Promise<{ name: string; text: string }[]> {
  const out: { name: string; text: string }[] = []
  for (const f of files) {
    if (f.size > MAX) {
      toast(t('common.fileTooLarge'), { error: true })
      continue
    }
    out.push({ name: f.name, text: await f.text() })
  }
  return out
}

/** 打开系统文件选择器（系统对话框，不是页面内 UI） */
export function pickFiles(multiple = false): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.multiple = multiple
    input.accept = '.yaml,.yml,.txt,.json,.conf,text/*,application/json'
    input.style.display = 'none'
    input.addEventListener('change', () => {
      resolve(Array.from(input.files ?? []))
      input.remove()
    })
    document.body.appendChild(input)
    input.click()
  })
}

export async function copyText(text: string, okMessage = t('common.copied')): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    if (!ok) {
      toast(t('common.copyFailed'), { error: true })
      return false
    }
  }
  toast(okMessage)
  return true
}

export async function readClipboard(): Promise<string | null> {
  try {
    return await navigator.clipboard.readText()
  } catch {
    toast(t('common.pasteFailed'), { error: true })
    return null
  }
}

export function downloadText(text: string, filename: string, mime = 'text/plain') {
  const timestamp = new Date().toISOString().replace(/[-:.]/g, '')
  const extensionIndex = filename.lastIndexOf('.')
  const downloadName = extensionIndex > 0
    ? `${filename.slice(0, extensionIndex)}-${timestamp}${filename.slice(extensionIndex)}`
    : `${filename}-${timestamp}`
  const blob = new Blob([text], { type: `${mime};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = downloadName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  toast(t('common.downloaded', { name: downloadName }))
}

/** 简单防抖的 ref 值，用于大文本实时转换 */
export function debouncedRef<T>(value: T, delay = 200) {
  let timer = 0
  let v = value
  return customRef<T>((track, trigger) => ({
    get() {
      track()
      return v
    },
    set(nv) {
      clearTimeout(timer)
      timer = window.setTimeout(() => {
        v = nv
        trigger()
      }, delay)
    },
  }))
}
