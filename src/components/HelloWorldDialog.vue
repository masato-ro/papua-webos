<script setup lang="ts">
import { ref } from 'vue'
import { useDraggableDialog } from '../composables/useDraggableDialog'
import { useI18n } from '../i18n'

const props = defineProps<{
  title?: string
  inactive?: boolean
  initialOffset?: number
}>()

const emit = defineEmits<{
  close: []
  confirm: []
  focus: []
}>()

const { messages } = useI18n()
const dialogRef = ref<HTMLElement | null>(null)
const { offsetX, offsetY, isDragging, onTitleBarPointerDown } = useDraggableDialog(
  dialogRef,
  props.initialOffset ?? 0,
)
</script>

<template>
  <div
    ref="dialogRef"
    class="window hello-dialog"
    role="dialog"
    aria-labelledby="hello-dialog-title"
    :style="{ transform: `translate(${offsetX}px, ${offsetY}px)` }"
    @pointerdown="emit('focus')"
  >
    <div
      class="title-bar"
      :class="{ inactive, dragging: isDragging }"
      @pointerdown="onTitleBarPointerDown"
    >
      <div id="hello-dialog-title" class="title-bar-text">
        {{ title ?? messages.dialogTitle }}
      </div>
      <div class="title-bar-controls">
        <button type="button" aria-label="Close" @click="emit('close')"></button>
      </div>
    </div>

    <div class="window-body">
      <div class="dialog-content">
        <svg
          class="info-icon"
          width="32"
          height="32"
          viewBox="0 0 32 32"
          aria-hidden="true"
          shape-rendering="crispEdges"
        >
          <circle cx="16" cy="16" r="14" fill="#ffffff" stroke="#000000" stroke-width="2" />
          <circle cx="16" cy="16" r="12" fill="#000080" />
          <rect x="14" y="8" width="4" height="4" fill="#ffffff" />
          <rect x="14" y="14" width="4" height="10" fill="#ffffff" />
        </svg>
        <div class="dialog-message">
          <p class="greeting">{{ messages.dialogGreeting }}</p>
          <p class="subtitle">{{ messages.dialogSubtitle }}</p>
        </div>
      </div>

      <section class="field-row dialog-actions">
        <button type="button" class="default" @click="emit('confirm')">
          {{ messages.ok }}
        </button>
        <button type="button" @click="emit('close')">
          {{ messages.cancel }}
        </button>
      </section>
    </div>
  </div>
</template>

<style scoped>
.hello-dialog {
  position: absolute;
  width: 320px;
  max-width: calc(100vw - 32px);
}

.title-bar {
  cursor: grab;
  user-select: none;
}

.title-bar.dragging {
  cursor: grabbing;
}

.dialog-content {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 6px 4px 14px;
}

.info-icon {
  flex-shrink: 0;
}

.dialog-message {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.dialog-message p {
  margin: 0;
}

.greeting {
  font-weight: 700;
}

.dialog-actions {
  justify-content: flex-end;
}
</style>
