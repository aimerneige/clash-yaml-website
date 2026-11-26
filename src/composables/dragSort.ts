import { ref } from 'vue'

/** 列表拖动排序（HTML5 拖放）。触屏设备不支持拖放，列表里同时提供上移 / 下移按钮 */
export function useDragSort(move: (from: number, to: number) => void) {
  const from = ref<number | null>(null)
  const over = ref<number | null>(null)

  function reset() {
    from.value = null
    over.value = null
  }

  function bind(i: number) {
    return {
      draggable: true,
      onDragstart(e: DragEvent) {
        from.value = i
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move'
          e.dataTransfer.setData('text/plain', String(i))
        }
      },
      onDragover(e: DragEvent) {
        if (from.value === null) return
        e.preventDefault()
        over.value = i
      },
      onDrop(e: DragEvent) {
        if (from.value === null) return
        e.preventDefault()
        if (from.value !== i) move(from.value, i)
        reset()
      },
      onDragend: reset,
    }
  }

  return { from, over, bind }
}
