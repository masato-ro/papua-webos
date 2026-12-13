<script setup lang="ts">
import { computed, ref } from 'vue'
import type { RegKeyNode } from '../../system/registry'

const props = defineProps<{
  node: RegKeyNode
  path: string[]
  selectedPath: string[]
}>()

const emit = defineEmits<{
  select: [path: string[]]
}>()

const isSelected = computed(
  () =>
    props.path.length === props.selectedPath.length &&
    props.path.every((seg, idx) => seg === props.selectedPath[idx]),
)

const childEntries = computed(() =>
  Object.entries(props.node.subkeys).sort(([a], [b]) =>
    a.localeCompare(b, undefined, { sensitivity: 'base' }),
  ),
)

const hasChildren = computed(() => childEntries.value.length > 0)
const isExpanded = ref(false)

function toggleExpand() {
  if (!hasChildren.value) return
  isExpanded.value = !isExpanded.value
}
</script>

<template>
  <li>
    <div class="reg-tree-row">
      <button
        v-if="hasChildren"
        type="button"
        class="reg-toggle-btn"
        :aria-expanded="isExpanded"
        :aria-label="isExpanded ? 'Collapse' : 'Expand'"
        @click.stop="toggleExpand"
      >
        {{ isExpanded ? '-' : '+' }}
      </button>
      <span v-else class="reg-toggle-spacer" aria-hidden="true"></span>

      <button
        type="button"
        class="reg-tree-btn"
        :class="{ active: isSelected }"
        @click="emit('select', path)"
        @dblclick="toggleExpand"
      >
        <svg
          class="reg-folder-icon"
          width="14"
          height="12"
          viewBox="0 0 16 14"
          aria-hidden="true"
          shape-rendering="crispEdges"
        >
          <path d="M1 2h5l2 2h7v9H1V2z" fill="#ffd800" stroke="#000000" stroke-width="1" />
          <rect x="2" y="5" width="12" height="7" fill="#ffff66" />
        </svg>
        <span class="reg-tree-label">{{ node.name }}</span>
      </button>
    </div>

    <ul v-if="hasChildren && isExpanded">
      <RegeditTreeNode
        v-for="[childName, childNode] in childEntries"
        :key="childName"
        :node="childNode"
        :path="[...path, childName]"
        :selected-path="selectedPath"
        @select="emit('select', $event)"
      />
    </ul>
  </li>
</template>

<style scoped>
.reg-tree-row {
  display: flex;
  align-items: center;
  gap: 3px;
}

.reg-toggle-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 11px;
  height: 11px;
  min-width: 11px;
  min-height: 11px;
  padding: 0;
  background: #ffffff;
  border: 1px solid #808080;
  box-shadow: none;
  text-shadow: none;
  color: #000000;
  font-family: 'Courier New', Courier, monospace;
  font-size: 10px;
  line-height: 9px;
  cursor: pointer;
  flex-shrink: 0;
}

.reg-toggle-btn:hover,
.reg-toggle-btn:focus,
.reg-toggle-btn:not(:disabled):active {
  background: #ffffff;
  box-shadow: none;
  text-shadow: none;
  outline: none;
}

.reg-toggle-spacer {
  display: inline-block;
  width: 11px;
  flex-shrink: 0;
}

.reg-tree-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  min-height: 0;
  padding: 1px 4px;
  background: transparent;
  box-shadow: none;
  text-shadow: none;
  color: #000000;
  cursor: pointer;
}

.reg-tree-btn:hover,
.reg-tree-btn:focus,
.reg-tree-btn:not(:disabled):active {
  background: transparent;
  box-shadow: none;
  text-shadow: none;
  outline: none;
}

.reg-tree-btn.active,
.reg-tree-btn.active:hover,
.reg-tree-btn.active:focus,
.reg-tree-btn.active:not(:disabled):active {
  background: #000080;
  color: #ffffff;
}

.reg-folder-icon {
  flex-shrink: 0;
}

.reg-tree-label {
  white-space: nowrap;
}
</style>
