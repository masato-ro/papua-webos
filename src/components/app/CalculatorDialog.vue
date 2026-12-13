<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useDraggableDialog } from '../../composables/useDraggableDialog'
import { useI18n } from '../../i18n'

type Operator = '+' | '-' | '*' | '/'
type ErrorKey = 'divZero' | 'invalid' | null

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

const display = ref('0')
const accumulator = ref<number | null>(null)
const operator = ref<Operator | null>(null)
const waitingForOperand = ref(false)
const errorKey = ref<ErrorKey>(null)

const screenText = computed(() => {
  if (errorKey.value === 'divZero') return messages.value.calcDivByZero
  if (errorKey.value === 'invalid') return messages.value.calcInvalidInput
  return display.value
})

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) {
    errorKey.value = 'invalid'
    return '0'
  }
  const rounded = Number(value.toPrecision(12))
  return String(rounded)
}

function clearAll() {
  display.value = '0'
  accumulator.value = null
  operator.value = null
  waitingForOperand.value = false
  errorKey.value = null
}

function clearEntry() {
  if (errorKey.value) {
    clearAll()
    return
  }
  display.value = '0'
}

function backspace() {
  if (errorKey.value) {
    clearAll()
    return
  }
  if (waitingForOperand.value) return
  if (display.value.length <= 1 || (display.value.length === 2 && display.value.startsWith('-'))) {
    display.value = '0'
  } else {
    display.value = display.value.slice(0, -1)
  }
}

function inputDigit(digit: string) {
  if (errorKey.value) {
    clearAll()
  }
  if (waitingForOperand.value) {
    display.value = digit
    waitingForOperand.value = false
    return
  }
  display.value = display.value === '0' ? digit : display.value + digit
}

function inputDecimal() {
  if (errorKey.value) {
    clearAll()
  }
  if (waitingForOperand.value) {
    display.value = '0.'
    waitingForOperand.value = false
    return
  }
  if (!display.value.includes('.')) {
    display.value += '.'
  }
}

function toggleSign() {
  if (errorKey.value) return
  if (display.value === '0') return
  display.value = display.value.startsWith('-') ? display.value.slice(1) : `-${display.value}`
}

function compute(left: number, right: number, op: Operator): number | null {
  switch (op) {
    case '+':
      return left + right
    case '-':
      return left - right
    case '*':
      return left * right
    case '/':
      if (right === 0) {
        errorKey.value = 'divZero'
        return null
      }
      return left / right
  }
}

function selectOperator(nextOp: Operator) {
  if (errorKey.value) return
  const current = Number(display.value)

  if (accumulator.value === null) {
    accumulator.value = current
  } else if (operator.value && !waitingForOperand.value) {
    const result = compute(accumulator.value, current, operator.value)
    if (result === null) {
      accumulator.value = null
      operator.value = null
      return
    }
    accumulator.value = result
    display.value = formatNumber(result)
  }

  operator.value = nextOp
  waitingForOperand.value = true
}

function evaluate() {
  if (errorKey.value || operator.value === null || accumulator.value === null) return
  const current = Number(display.value)
  const result = compute(accumulator.value, current, operator.value)
  if (result !== null) {
    display.value = formatNumber(result)
  }
  accumulator.value = null
  operator.value = null
  waitingForOperand.value = true
}

function applySqrt() {
  if (errorKey.value) return
  const current = Number(display.value)
  if (current < 0) {
    errorKey.value = 'invalid'
    return
  }
  display.value = formatNumber(Math.sqrt(current))
  waitingForOperand.value = true
}

function applyPercent() {
  if (errorKey.value) return
  const current = Number(display.value)
  const base = accumulator.value ?? 1
  const value = accumulator.value !== null ? (base * current) / 100 : current / 100
  display.value = formatNumber(value)
  waitingForOperand.value = true
}

function applyReciprocal() {
  if (errorKey.value) return
  const current = Number(display.value)
  if (current === 0) {
    errorKey.value = 'divZero'
    return
  }
  display.value = formatNumber(1 / current)
  waitingForOperand.value = true
}

function onKeyDown(event: KeyboardEvent) {
  if (props.inactive) return
  if (event.key >= '0' && event.key <= '9') {
    event.preventDefault()
    inputDigit(event.key)
  } else if (event.key === '.') {
    event.preventDefault()
    inputDecimal()
  } else if (event.key === '+' || event.key === '-' || event.key === '*' || event.key === '/') {
    event.preventDefault()
    selectOperator(event.key)
  } else if (event.key === 'Enter' || event.key === '=') {
    event.preventDefault()
    evaluate()
  } else if (event.key === 'Backspace') {
    event.preventDefault()
    backspace()
  } else if (event.key === 'Escape') {
    event.preventDefault()
    clearAll()
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeyDown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
})
</script>

<template>
  <div
    ref="dialogRef"
    class="window calc-dialog"
    role="dialog"
    aria-labelledby="calc-dialog-title"
    :style="{ transform: `translate(${offsetX}px, ${offsetY}px)` }"
    @pointerdown="emit('focus')"
  >
    <div
      class="title-bar"
      :class="{ inactive, dragging: isDragging }"
      @pointerdown="onTitleBarPointerDown"
    >
      <div id="calc-dialog-title" class="title-bar-text">
        {{ messages.calcTitle }}
      </div>
      <div class="title-bar-controls">
        <button type="button" aria-label="Close" @click="emit('close')"></button>
      </div>
    </div>

    <div class="window-body calc-body">
      <div class="field-border calc-screen" role="status" aria-live="polite">
        {{ screenText }}
      </div>

      <div class="calc-control-row">
        <button type="button" class="calc-btn btn-ctrl" @click="backspace">Backspace</button>
        <button type="button" class="calc-btn btn-ctrl" @click="clearEntry">CE</button>
        <button type="button" class="calc-btn btn-ctrl" @click="clearAll">C</button>
      </div>

      <div class="calc-grid">
        <button type="button" class="calc-btn btn-num" @click="inputDigit('7')">7</button>
        <button type="button" class="calc-btn btn-num" @click="inputDigit('8')">8</button>
        <button type="button" class="calc-btn btn-num" @click="inputDigit('9')">9</button>
        <button type="button" class="calc-btn btn-op" @click="selectOperator('/')">/</button>
        <button type="button" class="calc-btn btn-num" @click="applySqrt">sqrt</button>

        <button type="button" class="calc-btn btn-num" @click="inputDigit('4')">4</button>
        <button type="button" class="calc-btn btn-num" @click="inputDigit('5')">5</button>
        <button type="button" class="calc-btn btn-num" @click="inputDigit('6')">6</button>
        <button type="button" class="calc-btn btn-op" @click="selectOperator('*')">*</button>
        <button type="button" class="calc-btn btn-num" @click="applyPercent">%</button>

        <button type="button" class="calc-btn btn-num" @click="inputDigit('1')">1</button>
        <button type="button" class="calc-btn btn-num" @click="inputDigit('2')">2</button>
        <button type="button" class="calc-btn btn-num" @click="inputDigit('3')">3</button>
        <button type="button" class="calc-btn btn-op" @click="selectOperator('-')">-</button>
        <button type="button" class="calc-btn btn-num" @click="applyReciprocal">1/x</button>

        <button type="button" class="calc-btn btn-num" @click="inputDigit('0')">0</button>
        <button type="button" class="calc-btn btn-num" @click="toggleSign">+/-</button>
        <button type="button" class="calc-btn btn-num" @click="inputDecimal">.</button>
        <button type="button" class="calc-btn btn-op" @click="selectOperator('+')">+</button>
        <button type="button" class="calc-btn btn-op" @click="evaluate">=</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.calc-dialog {
  position: absolute;
  width: 260px;
  max-width: calc(100vw - 24px);
}

.title-bar {
  cursor: grab;
  user-select: none;
}

.title-bar.dragging {
  cursor: grabbing;
}

.calc-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.calc-screen {
  height: 26px;
  padding: 2px 6px;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  overflow: hidden;
  white-space: nowrap;
  font-family: 'Pixelated MS Sans Serif', Arial, sans-serif;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  color: #000;
  user-select: text;
}

.calc-control-row {
  display: grid;
  grid-template-columns: 1.5fr 1fr 1fr;
  gap: 5px;
}

.calc-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 5px;
}

.calc-btn {
  min-width: 0;
  min-height: 28px;
  padding: 0 4px;
  font-weight: 700;
}

.btn-num {
  text-shadow: 0 0 #0000ff;
}

.btn-num:not(:disabled):active {
  text-shadow: 1px 1px #0000ff;
}

.btn-op {
  text-shadow: 0 0 #ff0000;
}

.btn-op:not(:disabled):active {
  text-shadow: 1px 1px #ff0000;
}

.btn-ctrl {
  text-shadow: 0 0 #800000;
}

.btn-ctrl:not(:disabled):active {
  text-shadow: 1px 1px #800000;
}
</style>
