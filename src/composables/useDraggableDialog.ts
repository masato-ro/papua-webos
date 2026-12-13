import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'

export function useDraggableDialog(
  dialogRef: Ref<HTMLElement | null>,
  initialOffset = 0,
) {
  const offsetX = ref(initialOffset)
  const offsetY = ref(initialOffset)
  const isDragging = ref(false)

  let startX = 0
  let startY = 0
  let originX = 0
  let originY = 0

  function clampToDesktop(nextX: number, nextY: number): { x: number; y: number } {
    const dialog = dialogRef.value
    const container = dialog?.parentElement
    if (!dialog || !container) {
      return { x: nextX, y: nextY }
    }

    const dialogRect = dialog.getBoundingClientRect()
    const containerRect = container.getBoundingClientRect()

    const baseLeft = dialogRect.left - offsetX.value
    const baseTop = dialogRect.top - offsetY.value

    let minX = containerRect.left - baseLeft
    let maxX = containerRect.right - dialogRect.width - baseLeft
    if (minX > maxX) {
      minX = maxX = (minX + maxX) / 2
    }

    let minY = containerRect.top - baseTop
    let maxY = containerRect.bottom - dialogRect.height - baseTop
    if (minY > maxY) {
      minY = maxY = (minY + maxY) / 2
    }

    return {
      x: Math.min(maxX, Math.max(minX, nextX)),
      y: Math.min(maxY, Math.max(minY, nextY)),
    }
  }

  function onTitleBarPointerDown(event: PointerEvent) {
    if ((event.target as HTMLElement).closest('button')) {
      return
    }

    isDragging.value = true
    startX = event.clientX
    startY = event.clientY
    originX = offsetX.value
    originY = offsetY.value

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
  }

  function onPointerMove(event: PointerEvent) {
    if (!isDragging.value) return
    const clamped = clampToDesktop(
      originX + (event.clientX - startX),
      originY + (event.clientY - startY),
    )
    offsetX.value = clamped.x
    offsetY.value = clamped.y
  }

  function onPointerUp() {
    isDragging.value = false
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', onPointerUp)
  }

  function onWindowResize() {
    const clamped = clampToDesktop(offsetX.value, offsetY.value)
    offsetX.value = clamped.x
    offsetY.value = clamped.y
  }

  onMounted(() => {
    onWindowResize()
    window.addEventListener('resize', onWindowResize)
  })

  onBeforeUnmount(() => {
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', onPointerUp)
    window.removeEventListener('resize', onWindowResize)
  })

  return {
    offsetX,
    offsetY,
    isDragging,
    onTitleBarPointerDown,
  }
}
