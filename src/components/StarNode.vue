<script setup lang="ts">
import type { NodeProps } from '@vue-flow/core'
import { Handle, Position } from '@vue-flow/core'
import { navigate } from '@/common/navigate'
import { DOT_SIZE } from '@/common/sky'

// data: { variant: 'topic' | 'leaf' | 'bare', side: 'left' | 'right',
//         label?, sub?, icon?, link?, collapsed?, summary?, onToggle? }
const props = defineProps<NodeProps>()
defineEmits(['updateNodeInternals'])

const router = useRouter()
const dot = computed(() => DOT_SIZE[props.data.variant as keyof typeof DOT_SIZE])
const topic = computed(() => props.data.variant === 'topic')
const toggleable = computed(() => typeof props.data.onToggle === 'function')

// The edge anchor is the dot's centre, whichever side the label is on.
const handleStyle = computed(() => ({
  top: '50%',
  left: props.data.side === 'right' ? `${dot.value / 2}px` : `calc(100% - ${dot.value / 2}px)`,
}))

// The label follows its link; without one it toggles the branch.
function activate () {
  if (props.data.link) {
    navigate(router, props.data.link)
  } else if (toggleable.value) {
    props.data.onToggle()
  }
}
</script>

<template>
  <div
    class="star-node"
    :class="[`star-${data.variant}`, `side-${data.side}`]"
  >
    <span
      class="star-dot"
      :style="{ width: `${dot}px`, height: `${dot}px` }"
    />
    <div
      v-if="data.variant !== 'bare'"
      class="star-label"
      :class="{ 'star-action': data.link || toggleable, 'star-topic-label': topic }"
      :role="data.link ? 'link' : toggleable ? 'button' : undefined"
      :tabindex="data.link || toggleable ? 0 : undefined"
      @click="activate"
      @keydown.enter="activate"
    >
      <v-icon
        v-if="data.icon"
        :color="topic ? 'primary' : undefined"
        :icon="data.icon"
        :size="topic ? 18 : 14"
      />
      <span class="star-text">
        <span>{{ data.label }}</span>
        <span
          v-if="data.sub"
          class="star-sub text-medium-emphasis"
        >{{ data.sub }}</span>
        <span
          v-if="data.summary"
          class="star-summary text-medium-emphasis"
        >{{ data.summary }}</span>
      </span>
      <v-icon
        v-if="data.link"
        class="text-medium-emphasis"
        icon="mdi-open-in-new"
        size="12"
      />
      <v-btn
        v-if="toggleable"
        :aria-expanded="!data.collapsed"
        :aria-label="data.collapsed ? `展開${data.label}` : `收合${data.label}`"
        density="compact"
        :icon="data.collapsed ? 'mdi-plus-circle-outline' : 'mdi-minus-circle-outline'"
        size="x-small"
        variant="text"
        @click.stop="data.onToggle()"
        @keydown.enter.stop
      />
    </div>
    <Handle
      id="c"
      :position="Position.Top"
      :style="handleStyle"
      type="source"
    />
  </div>
</template>

<style scoped>
.star-node {
  display: flex;
  align-items: center;
  gap: 6px;
}

.side-left {
  flex-direction: row-reverse;
}

.star-dot {
  flex: none;
  border-radius: 50%;
  background: rgb(var(--v-theme-on-background));
  box-shadow: 0 0 6px 1px rgba(var(--v-theme-on-background), 0.7);
}

.star-topic .star-dot {
  box-shadow:
    0 0 0 3px rgba(var(--v-theme-primary), 0.35),
    0 0 12px 3px rgba(var(--v-theme-on-background), 0.6);
}

.star-bare .star-dot {
  opacity: 0.75;
}

.star-label {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 8px;
  border-radius: 8px;
  background: rgba(var(--v-theme-surface), 0.72);
  backdrop-filter: blur(2px);
  color: rgb(var(--v-theme-on-surface));
  font-size: 13px;
  white-space: nowrap;
  text-align: left;
}

.star-topic-label {
  padding: 5px 10px;
  font-size: 15px;
  font-weight: 700;
}

.star-text {
  display: flex;
  flex-direction: column;
  line-height: 1.3;
}

.star-sub {
  font-size: 11px;
  font-weight: 400;
}

.star-summary {
  max-width: 220px;
  margin-top: 1px;
  font-size: 11px;
  font-weight: 400;
  white-space: normal;
}

.star-action {
  cursor: pointer;
}

.star-action:hover,
.star-action:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px rgba(190, 246, 59, 0.7);
}
</style>
