<script setup lang="ts">
import type { NodeProps } from '@vue-flow/core'
import images from '@/common/images'
import { navigate } from '@/common/navigate'

// data: { label, link?, background? (image key in src/assets) | icon? (mdi icon) }
const props = defineProps<NodeProps>()
defineEmits(['updateNodeInternals'])

const router = useRouter()
const assetsImages = images.assetsImages

const src = computed(() => props.data.background ? assetsImages[props.data.background] : undefined)
</script>

<template>
  <component
    :is="data.link ? 'button' : 'div'"
    :aria-label="data.label"
    class="process-node"
    :class="{ 'highlight-node': data.link }"
    @click="navigate(router, data.link)"
  >
    <v-img
      v-if="src"
      class="rounded-circle"
      cover
      eager
      height="100"
      :src="src"
      width="100"
    />
    <v-avatar
      v-else
      color="surface"
      size="100%"
    >
      <v-icon
        :icon="data.icon"
        size="48"
      />
    </v-avatar>
  </component>
  <NodeHandles />
</template>

<style scoped>
.process-node {
  border-radius: 99px;
  width: 100px;
  height: 100px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.highlight-node {
  cursor: pointer;
}

.highlight-node:hover,
.highlight-node:focus-visible {
  outline: none;
  animation: pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
}

@keyframes pulse {
  0%, 100% {
    box-shadow: 0 0 0 2px rgba(190, 246, 59, 0.5);
  }
  50% {
    box-shadow: 0 0 0 4px rgba(190, 246, 59, 0.8);
  }
}
</style>
