<script setup lang="ts">
import { computed } from 'vue'
import type { FolderNode } from '../../fs/virtualFs'

const props = defineProps<{
  folder: FolderNode
  path: string[]
  currentPath: string[]
}>()

const emit = defineEmits<{
  navigate: [path: string[]]
}>()

const isCurrent = computed(
  () =>
    props.path.length === props.currentPath.length &&
    props.path.every((segment, index) => segment === props.currentPath[index]),
)

const isDrive = computed(() => props.path.length === 1)

const childFolders = computed(() =>
  props.folder.children
    .filter((child): child is FolderNode => child.type === 'folder')
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })),
)

const displayLabel = computed(() => (isDrive.value ? `${props.folder.name}\\` : props.folder.name))
</script>

<template>
  <li>
    <button
      type="button"
      class="tree-node-btn"
      :class="{ active: isCurrent }"
      @click="emit('navigate', path)"
    >
      <svg
        v-if="isDrive"
        class="tree-icon"
        width="14"
        height="12"
        viewBox="0 0 16 14"
        aria-hidden="true"
        shape-rendering="crispEdges"
      >
        <rect x="1" y="4" width="14" height="7" fill="#c0c0c0" stroke="#000000" stroke-width="1" />
        <rect x="2" y="5" width="12" height="2" fill="#ffffff" />
        <rect x="11" y="8" width="2" height="2" fill="#008000" />
      </svg>
      <svg
        v-else
        class="tree-icon"
        width="14"
        height="12"
        viewBox="0 0 16 14"
        aria-hidden="true"
        shape-rendering="crispEdges"
      >
        <path d="M1 2h5l2 2h7v9H1V2z" fill="#ffd800" stroke="#000000" stroke-width="1" />
        <rect x="2" y="5" width="12" height="7" fill="#ffff66" />
      </svg>
      <span class="tree-label">{{ displayLabel }}</span>
    </button>

    <ul v-if="childFolders.length > 0">
      <FolderTreeNode
        v-for="child in childFolders"
        :key="child.id"
        :folder="child"
        :path="[...path, child.name]"
        :current-path="currentPath"
        @navigate="emit('navigate', $event)"
      />
    </ul>
  </li>
</template>

<style scoped>
.tree-node-btn {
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

.tree-node-btn:hover,
.tree-node-btn:focus,
.tree-node-btn:not(:disabled):active {
  background: transparent;
  box-shadow: none;
  text-shadow: none;
  outline: none;
}

.tree-node-btn.active {
  background: #000080;
  color: #ffffff;
}

.tree-node-btn.active:hover,
.tree-node-btn.active:focus,
.tree-node-btn.active:not(:disabled):active {
  background: #000080;
  color: #ffffff;
}

.tree-icon {
  flex-shrink: 0;
}

.tree-label {
  white-space: nowrap;
}
</style>
