import { computed, onBeforeUnmount, onMounted, ref, type Ref } from 'vue'

export type ResizeDirection = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

export interface ResizableDialogOptions {
  initialWidth: number
  initialHeight: number
  minWidth?: number
  minHeight?: number
  initialOffset?: number
}

export function useResizableDialog(
  dialogRef: Ref<HTMLElement | null>,
  options: ResizableDialogOptions,
) {
  const minWidth = options.minWidth ?? 260
  const minHeight = options.minHeight ?? 180

  const width = ref(options.initialWidth)
  const height = ref(options.initialHeight)
  const offsetX = ref(options.initialOffset ?? 0)
  const offsetY = ref(options.initialOffset ?? 0)
  const isDragging = ref(false)
  const isResizing = ref(false)
  const isMaximized = ref(false)

  let startX = 0
  let startY = 0
  let originX = 0
  let originY = 0
  let originW = options.initialWidth
  let originH = options.initialHeight
  let activeDirection: ResizeDirection | null = null
  let startRect: DOMRect | null = null
  let containerRect: DOMRect | null = null

  function clampToDesktop(
    nextX: number,
    nextY: number,
    w = width.value,
    h = height.value,
  ): { x: number; y: number } {
    const dialog = dialogRef.value
    const container = dialog?.parentElement
    if (!dialog || !container) {
      return { x: nextX, y: nextY }
    }

    const rect = container.getBoundingClientRect()
    const clampedW = Math.min(w, rect.width)
    const clampedH = Math.min(h, rect.height)

    const maxX = Math.max(0, (rect.width - clampedW) / 2)
    const maxY = Math.max(0, (rect.height - clampedH) / 2)

    return {
      x: Math.min(maxX, Math.max(-maxX, nextX)),
      y: Math.min(maxY, Math.max(-maxY, nextY)),
    }
  }

  function onTitleBarPointerDown(event: PointerEvent) {
    if (isMaximized.value) return
    if ((event.target as HTMLElement).closest('button')) return

    isDragging.value = true
    startX = event.clientX
    startY = event.clientY
    originX = offsetX.value
    originY = offsetY.value
    document.body.style.userSelect = 'none'

    window.addEventListener('pointermove', onDragMove)
    window.addEventListener('pointerup', onDragUp)
    window.addEventListener('pointercancel', onDragUp)
  }

  function onDragMove(event: PointerEvent) {
    if (!isDragging.value) return
    const clamped = clampToDesktop(
      originX + (event.clientX - startX),
      originY + (event.clientY - startY),
    )
    offsetX.value = clamped.x
    offsetY.value = clamped.y
  }

  function onDragUp() {
    isDragging.value = false
    document.body.style.userSelect = ''
    window.removeEventListener('pointermove', onDragMove)
    window.removeEventListener('pointerup', onDragUp)
    window.removeEventListener('pointercancel', onDragUp)
  }

  function onResizePointerDown(direction: ResizeDirection, event: PointerEvent) {
    if (isMaximized.value) return
    const dialog = dialogRef.value
    const container = dialog?.parentElement
    if (!dialog || !container) return

    event.preventDefault()

    isResizing.value = true
    activeDirection = direction
    startX = event.clientX
    startY = event.clientY
    originX = offsetX.value
    originY = offsetY.value
    originW = width.value
    originH = height.value
    startRect = dialog.getBoundingClientRect()
    containerRect = container.getBoundingClientRect()
    document.body.style.userSelect = 'none'

    window.addEventListener('pointermove', onResizeMove)
    window.addEventListener('pointerup', onResizeUp)
    window.addEventListener('pointercancel', onResizeUp)
  }

  function onResizeMove(event: PointerEvent) {
    if (!isResizing.value || !activeDirection || !startRect || !containerRect) return

    const dx = event.clientX - startX
    const dy = event.clientY - startY

    let nextW = originW
    let nextH = originH
    let nextX = originX
    let nextY = originY

    if (activeDirection.includes('e')) {
      const maxAdd = containerRect.right - startRect.right
      const deltaW = Math.min(maxAdd, Math.max(minWidth - originW, dx))
      nextW = originW + deltaW
      nextX = originX + deltaW / 2
    } else if (activeDirection.includes('w')) {
      const maxAdd = startRect.left - containerRect.left
      const deltaW = Math.min(maxAdd, Math.max(minWidth - originW, -dx))
      nextW = originW + deltaW
      nextX = originX - deltaW / 2
    }

    if (activeDirection.includes('s')) {
      const maxAdd = containerRect.bottom - startRect.bottom
      const deltaH = Math.min(maxAdd, Math.max(minHeight - originH, dy))
      nextH = originH + deltaH
      nextY = originY + deltaH / 2
    } else if (activeDirection.includes('n')) {
      const maxAdd = startRect.top - containerRect.top
      const deltaH = Math.min(maxAdd, Math.max(minHeight - originH, -dy))
      nextH = originH + deltaH
      nextY = originY - deltaH / 2
    }

    width.value = nextW
    height.value = nextH
    offsetX.value = nextX
    offsetY.value = nextY
  }

  function onResizeUp() {
    isResizing.value = false
    activeDirection = null
    startRect = null
    containerRect = null
    document.body.style.userSelect = ''
    window.removeEventListener('pointermove', onResizeMove)
    window.removeEventListener('pointerup', onResizeUp)
    window.removeEventListener('pointercancel', onResizeUp)
  }

  function toggleMaximize() {
    isMaximized.value = !isMaximized.value
  }

  function handleTitleBarDoubleClick(event: MouseEvent) {
    if ((event.target as HTMLElement).closest('button')) return
    toggleMaximize()
  }

  function onWindowResize() {
    const container = dialogRef.value?.parentElement
    if (container) {
      const rect = container.getBoundingClientRect()
      if (rect.width > 0 && width.value > rect.width) {
        width.value = Math.max(minWidth, rect.width)
      }
      if (rect.height > 0 && height.value > rect.height) {
        height.value = Math.max(minHeight, rect.height)
      }
    }
    const clamped = clampToDesktop(offsetX.value, offsetY.value)
    offsetX.value = clamped.x
    offsetY.value = clamped.y
  }

  const windowStyle = computed(() => {
    if (isMaximized.value) return undefined
    return {
      width: `${width.value}px`,
      height: `${height.value}px`,
      transform: `translate(${offsetX.value}px, ${offsetY.value}px)`,
    }
  })

  onMounted(() => {
    onWindowResize()
    window.addEventListener('resize', onWindowResize)
  })

  onBeforeUnmount(() => {
    document.body.style.userSelect = ''
    window.removeEventListener('pointermove', onDragMove)
    window.removeEventListener('pointerup', onDragUp)
    window.removeEventListener('pointercancel', onDragUp)
    window.removeEventListener('pointermove', onResizeMove)
    window.removeEventListener('pointerup', onResizeUp)
    window.removeEventListener('pointercancel', onResizeUp)
    window.removeEventListener('resize', onWindowResize)
  })

  return {
    isDragging,
    isResizing,
    isMaximized,
    windowStyle,
    toggleMaximize,
    onTitleBarPointerDown,
    handleTitleBarDoubleClick,
    onResizePointerDown,
  }
}
