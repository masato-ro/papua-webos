<script setup lang="ts">
import type { ResizeDirection } from '../composables/useResizableDialog'

defineProps<{
  disabled?: boolean
}>()

const emit = defineEmits<{
  resizeStart: [direction: ResizeDirection, event: PointerEvent]
}>()

const directions: ResizeDirection[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']
</script>

<template>
  <template v-if="!disabled">
    <div
      v-for="dir in directions"
      :key="dir"
      class="resize-edge"
      :class="`resize-${dir}`"
      aria-hidden="true"
      @pointerdown="emit('resizeStart', dir, $event)"
    >
      <svg
        v-if="dir === 'se'"
        class="resize-grip"
        width="12"
        height="12"
        viewBox="0 0 12 12"
        aria-hidden="true"
        shape-rendering="crispEdges"
      >
        <rect x="9" y="3" width="1" height="1" fill="#ffffff" />
        <rect x="10" y="4" width="1" height="1" fill="#808080" />
        <rect x="6" y="6" width="1" height="1" fill="#ffffff" />
        <rect x="7" y="7" width="1" height="1" fill="#808080" />
        <rect x="9" y="6" width="1" height="1" fill="#ffffff" />
        <rect x="10" y="7" width="1" height="1" fill="#808080" />
        <rect x="3" y="9" width="1" height="1" fill="#ffffff" />
        <rect x="4" y="10" width="1" height="1" fill="#808080" />
        <rect x="6" y="9" width="1" height="1" fill="#ffffff" />
        <rect x="7" y="10" width="1" height="1" fill="#808080" />
        <rect x="9" y="9" width="1" height="1" fill="#ffffff" />
        <rect x="10" y="10" width="1" height="1" fill="#808080" />
      </svg>
    </div>
  </template>
</template>

<style scoped>
.resize-edge {
  position: absolute;
  z-index: 30;
  touch-action: none;
}

.resize-n {
  top: -4px;
  left: 10px;
  right: 10px;
  height: 8px;
  cursor: ns-resize;
}

.resize-s {
  bottom: -4px;
  left: 10px;
  right: 10px;
  height: 8px;
  cursor: ns-resize;
}

.resize-e {
  top: 10px;
  bottom: 10px;
  right: -4px;
  width: 8px;
  cursor: ew-resize;
}

.resize-w {
  top: 10px;
  bottom: 10px;
  left: -4px;
  width: 8px;
  cursor: ew-resize;
}

.resize-ne {
  top: -4px;
  right: -4px;
  width: 14px;
  height: 14px;
  cursor: nesw-resize;
}

.resize-nw {
  top: -4px;
  left: -4px;
  width: 14px;
  height: 14px;
  cursor: nwse-resize;
}

.resize-se {
  bottom: 0;
  right: 0;
  width: 16px;
  height: 16px;
  cursor: nwse-resize;
  display: flex;
  align-items: flex-end;
  justify-content: flex-end;
  padding: 2px;
  box-sizing: border-box;
}

.resize-sw {
  bottom: -4px;
  left: -4px;
  width: 14px;
  height: 14px;
  cursor: nesw-resize;
}

.resize-grip {
  pointer-events: none;
}
</style>
