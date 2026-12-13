<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useDraggableDialog } from '../../composables/useDraggableDialog'
import { useI18n } from '../../i18n'

interface PerformanceMemory {
  usedJSHeapSize: number
  totalJSHeapSize: number
  jsHeapSizeLimit: number
}

interface PerformanceWithMemory extends Performance {
  memory?: PerformanceMemory
}

const props = defineProps<{
  inactive?: boolean
  initialOffset?: number
}>()

const emit = defineEmits<{
  close: []
  focus: []
}>()

const { messages } = useI18n()
const dialogRef = ref<HTMLElement | null>(null)
const { offsetX, offsetY, isDragging, onTitleBarPointerDown } = useDraggableDialog(
  dialogRef,
  props.initialOffset ?? 0,
)

const heapStats = ref<{ usedMB: string; totalMB: string; percent: string } | null>(null)
let memoryTimer: number | undefined

function readJsHeap() {
  const memory = (performance as PerformanceWithMemory).memory
  if (!memory) {
    heapStats.value = null
    return
  }

  const usedMB = (memory.usedJSHeapSize / (1024 * 1024)).toFixed(1)
  const totalMB = (memory.totalJSHeapSize / (1024 * 1024)).toFixed(1)
  const percent =
    memory.totalJSHeapSize > 0
      ? Math.round((memory.usedJSHeapSize / memory.totalJSHeapSize) * 100).toString()
      : '0'

  heapStats.value = { usedMB, totalMB, percent }
}

const heapDisplay = computed(() => {
  if (!heapStats.value) {
    return messages.value.aboutHeapUnavailable
  }
  return `${heapStats.value.usedMB} MB / ${heapStats.value.totalMB} MB (${heapStats.value.percent}%)`
})

onMounted(() => {
  readJsHeap()
  memoryTimer = window.setInterval(readJsHeap, 1000)
})

onBeforeUnmount(() => {
  if (memoryTimer !== undefined) {
    window.clearInterval(memoryTimer)
  }
})
</script>

<template>
  <div
    ref="dialogRef"
    class="window winver-dialog"
    role="dialog"
    aria-labelledby="about-papua-webos-title"
    :style="{ transform: `translate(${offsetX}px, ${offsetY}px)` }"
    @pointerdown="emit('focus')"
  >
    <div
      class="title-bar"
      :class="{ inactive, dragging: isDragging }"
      @pointerdown="onTitleBarPointerDown"
    >
      <div id="about-papua-webos-title" class="title-bar-text">
        {{ messages.aboutTitle }}
      </div>
      <div class="title-bar-controls">
        <button type="button" aria-label="Close" @click="emit('close')"></button>
      </div>
    </div>

    <div class="winver-banner" aria-hidden="true">
      <div class="banner-inner">
        <svg
          class="banner-flag"
          width="40"
          height="36"
          viewBox="0 0 20 18"
          shape-rendering="crispEdges"
        >
          <rect x="1" y="4" width="2" height="2" fill="#000000" />
          <rect x="4" y="3" width="2" height="3" fill="#000000" />
          <rect x="1" y="10" width="2" height="2" fill="#000000" />
          <rect x="4" y="9" width="2" height="3" fill="#000000" />
          <rect x="7" y="2" width="5" height="6" fill="#ff0000" />
          <rect x="13" y="3" width="5" height="6" fill="#00a800" />
          <rect x="6" y="9" width="5" height="6" fill="#0000ff" />
          <rect x="12" y="10" width="5" height="6" fill="#ffd800" />
        </svg>
        <div class="banner-wordmark">
          <span class="banner-sub">Retro Desktop</span>
          <div class="banner-main">
            <span class="banner-brand">Papua</span><span class="banner-subbrand">WebOS</span>
          </div>
        </div>
      </div>
      <div class="banner-stripe">
        <span class="stripe-red"></span>
        <span class="stripe-yellow"></span>
        <span class="stripe-green"></span>
        <span class="stripe-blue"></span>
      </div>
    </div>

    <div class="window-body winver-body">
      <div class="winver-section">
        <p class="product-line">{{ messages.aboutProduct }}</p>
        <p>{{ messages.aboutVersion }}</p>
        <p>{{ messages.aboutCopyright }}</p>
      </div>

      <div class="winver-section license-section">
        <p>{{ messages.aboutLicensedTo }}</p>
        <div class="licensee-block">
          <p>{{ messages.aboutLicenseeName }}</p>
          <p>{{ messages.aboutLicenseeOrg }}</p>
        </div>
      </div>

      <hr class="winver-divider" />

      <dl class="winver-specs">
        <dt>{{ messages.aboutUiLabel }}</dt>
        <dd>98.css v0.1.21</dd>
        <dt>{{ messages.aboutFrameworkLabel }}</dt>
        <dd>Vue 3.5 / Vite 8</dd>
        <dt>{{ messages.aboutHeapLabel }}</dt>
        <dd class="heap-value">{{ heapDisplay }}</dd>
      </dl>

      <section class="field-row winver-actions">
        <button type="button" class="default" @click="emit('close')">
          {{ messages.ok }}
        </button>
      </section>
    </div>
  </div>
</template>

<style scoped>
.winver-dialog {
  position: absolute;
  width: 420px;
  max-width: calc(100vw - 24px);
}

.title-bar {
  cursor: grab;
  user-select: none;
}

.title-bar.dragging {
  cursor: grabbing;
}

.winver-banner {
  margin: 2px 0 0;
  background: linear-gradient(135deg, #000080 0%, #1084d0 55%, #66b2e8 100%);
  user-select: none;
}

.banner-inner {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 18px 12px;
}

.banner-flag {
  flex-shrink: 0;
  filter: drop-shadow(2px 2px 0 rgba(0, 0, 0, 0.35));
}

.banner-wordmark {
  display: flex;
  flex-direction: column;
  line-height: 1;
}

.banner-sub {
  color: #e6f2ff;
  font-family: Arial, sans-serif;
  font-size: 11px;
  letter-spacing: 0.4px;
  margin-bottom: 3px;
}

.banner-main {
  font-family: Arial, sans-serif;
  font-size: 30px;
  line-height: 1;
  letter-spacing: -0.5px;
}

.banner-brand {
  color: #ffffff;
  font-weight: 700;
  text-shadow: 2px 2px 0 rgba(0, 0, 0, 0.35);
}

.banner-subbrand {
  color: #d9ecff;
  font-weight: 400;
  margin-left: 6px;
  text-shadow: 2px 2px 0 rgba(0, 0, 0, 0.35);
}

.banner-stripe {
  display: flex;
  height: 4px;
}

.banner-stripe span {
  flex: 1;
}

.stripe-red {
  background: #ff0000;
}

.stripe-yellow {
  background: #ffd800;
}

.stripe-green {
  background: #00a800;
}

.stripe-blue {
  background: #0000ff;
}

.winver-body {
  margin: 12px 16px 10px;
}

.winver-section {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.winver-section p {
  margin: 0;
}

.product-line {
  font-weight: 700;
}

.license-section {
  margin-top: 12px;
}

.licensee-block {
  padding-left: 16px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.winver-divider {
  border: 0;
  border-top: 1px solid grey;
  border-bottom: 1px solid #ffffff;
  margin: 12px 0;
}

.winver-specs {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 4px 12px;
  margin: 0 0 14px;
}

.winver-specs dt {
  margin: 0;
}

.winver-specs dd {
  margin: 0;
}

.heap-value {
  font-variant-numeric: tabular-nums;
}

.winver-actions {
  justify-content: flex-end;
}
</style>
