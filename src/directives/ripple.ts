import type { Directive } from 'vue'

/** Material 涟漪：从按下位置扩散，松开后淡出 */
function attach(el: HTMLElement) {
  const onDown = (e: PointerEvent) => {
    if (e.button !== 0 || el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') return
    const rect = el.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    const radius = Math.hypot(Math.max(x, rect.width - x), Math.max(y, rect.height - y))
    const ripple = document.createElement('span')
    ripple.className = 'md-ripple'
    ripple.style.width = ripple.style.height = `${radius * 2}px`
    ripple.style.left = `${x - radius}px`
    ripple.style.top = `${y - radius}px`
    el.appendChild(ripple)
    const start = performance.now()
    const release = () => {
      // 保证扩散动画至少播放一部分再淡出，避免快速点击时看不见
      const wait = Math.max(0, 200 - (performance.now() - start))
      setTimeout(() => {
        ripple.classList.add('out')
        setTimeout(() => ripple.remove(), 320)
      }, wait)
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
    }
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
  }
  // 键盘触发（Enter/Space）时从中心扩散
  const onKey = (e: KeyboardEvent) => {
    if (e.repeat || (e.key !== 'Enter' && e.key !== ' ')) return
    const rect = el.getBoundingClientRect()
    onDown(new PointerEvent('pointerdown', { clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2, button: 0 }))
    setTimeout(() => window.dispatchEvent(new PointerEvent('pointerup')), 120)
  }
  el.addEventListener('pointerdown', onDown)
  el.addEventListener('keydown', onKey)
  ;(el as any).__ripple = () => {
    el.removeEventListener('pointerdown', onDown)
    el.removeEventListener('keydown', onKey)
  }
}

export const vRipple: Directive<HTMLElement> = {
  mounted: attach,
  unmounted(el) {
    ;(el as any).__ripple?.()
  },
}
