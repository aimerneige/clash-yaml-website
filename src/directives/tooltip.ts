import type { Directive } from 'vue'

/** MD3 plain tooltip：单例浮层，悬停 / 键盘聚焦时显示 */
let tip: HTMLDivElement | null = null
let timer = 0
let owner: HTMLElement | null = null

function ensure() {
  if (!tip) {
    tip = document.createElement('div')
    tip.className = 'md-tooltip'
    tip.setAttribute('role', 'tooltip')
    document.body.appendChild(tip)
  }
  return tip
}

function show(el: HTMLElement) {
  const text = (el as any).__tip as string
  if (!text) return
  clearTimeout(timer)
  timer = window.setTimeout(() => {
    const t = ensure()
    t.textContent = text
    owner = el
    t.classList.remove('visible')
    t.style.left = '0px'
    t.style.top = '0px'
    const r = el.getBoundingClientRect()
    const tr = t.getBoundingClientRect()
    let top = r.bottom + 6
    if (top + tr.height > innerHeight - 4) top = r.top - tr.height - 6
    const left = Math.min(Math.max(4, r.left + r.width / 2 - tr.width / 2), innerWidth - tr.width - 4)
    t.style.left = `${left}px`
    t.style.top = `${top}px`
    t.classList.add('visible')
  }, 450)
}

function hide() {
  clearTimeout(timer)
  tip?.classList.remove('visible')
  owner = null
}

export const vTooltip: Directive<HTMLElement, string> = {
  mounted(el, binding) {
    ;(el as any).__tip = binding.value
    if (!el.getAttribute('aria-label')) el.setAttribute('aria-label', binding.value)
    const enter = () => show(el)
    el.addEventListener('pointerenter', enter)
    el.addEventListener('focusin', () => el.matches(':focus-visible') && show(el))
    el.addEventListener('pointerleave', hide)
    el.addEventListener('focusout', hide)
    el.addEventListener('pointerdown', hide)
  },
  updated(el, binding) {
    ;(el as any).__tip = binding.value
    el.setAttribute('aria-label', binding.value)
    if (owner === el && tip) tip.textContent = binding.value
  },
  unmounted(el) {
    if (owner === el) hide()
  },
}
