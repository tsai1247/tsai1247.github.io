<script setup lang="ts">
  import type { NodeProps } from '@vue-flow/core'
  import { SKY_HOVER } from '@/common/sky'

  // data: { text, group, order }
  const props = defineProps<NodeProps>()
  defineEmits(['updateNodeInternals'])

  const hovered = inject(SKY_HOVER, ref())
  const state = computed(() => hovered.value === undefined
    ? undefined
    : (hovered.value === props.data.group ? 'caption-lit' : 'sky-dim'))
</script>

<template>
  <div
    class="caption-node sky-enter sky-fade"
    :class="state"
    :style="{ '--order': data.order }"
  >
    {{ data.text }}
  </div>
</template>

<style scoped>
.caption-node {
  color: rgb(var(--v-theme-on-background));
  opacity: 0.6;
  font-size: 14px;
  letter-spacing: 0.15em;
  white-space: nowrap;
  pointer-events: none;
  transition: opacity 0.3s ease, letter-spacing 0.4s ease;
}

.caption-lit {
  opacity: 1;
  letter-spacing: 0.25em;
}

.sky-dim {
  opacity: 0.2;
}
</style>
