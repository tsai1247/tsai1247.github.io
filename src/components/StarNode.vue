<script setup lang="ts">
  import type { NodeProps } from '@vue-flow/core'
  import { Handle, Position } from '@vue-flow/core'
  import { PENDING_TEXT } from '@/common/graph'
  import { navigate } from '@/common/navigate'
  import { DOT_SIZE, SKY_HOVER } from '@/common/sky'

  // data: { variant: 'topic' | 'leaf' | 'bare', side: 'left' | 'right',
  //         group, order, label?, sub?, icon?, link?, pending?, tooltip? }
  const props = defineProps<NodeProps>()
  defineEmits(['updateNodeInternals'])

  const router = useRouter()
  const dot = computed(() => DOT_SIZE[props.data.variant as keyof typeof DOT_SIZE])
  const topic = computed(() => props.data.variant === 'topic')
  const hovered = inject(SKY_HOVER, ref())
  const dim = computed(() => hovered.value !== undefined && hovered.value !== props.data.group)
  // Desynchronise twinkling from the node id.
  const twinkle = computed(() => {
    let hash = 0
    for (const ch of props.id) {
      hash = (hash * 31 + ch.codePointAt(0)!) % 997
    }
    return { animationDelay: `${-(hash % 70) / 10}s`, animationDuration: `${4 + (hash % 30) / 10}s` }
  })
  // A placeholder with no name of its own shows only the status.
  const bareStatus = computed(() => props.data.pending && props.data.label === PENDING_TEXT)

  // The edge anchor is the dot's centre, whichever side the label is on.
  const handleStyle = computed(() => ({
    top: '50%',
    left: props.data.side === 'right' ? `${dot.value / 2}px` : `calc(100% - ${dot.value / 2}px)`,
  }))

  function activate () {
    if (props.data.link) {
      navigate(router, props.data.link)
    }
  }
</script>

<template>
  <div
    class="star-node sky-enter sky-fade"
    :class="[`star-${data.variant}`, `side-${data.side}`, { 'star-pending': data.pending, 'sky-dim': dim }]"
    :style="{ '--order': data.order }"
  >
    <span
      class="star-dot"
      :style="{ width: `${dot}px`, height: `${dot}px`, ...twinkle }"
    />
    <div
      v-if="data.variant !== 'bare'"
      class="star-label"
      :class="{ 'star-action': data.link, 'star-topic-label': topic }"
      :role="data.link ? 'link' : undefined"
      :tabindex="data.link || data.tooltip ? 0 : undefined"
      @click="activate"
      @keydown.enter="activate"
    >
      <v-tooltip
        v-if="data.tooltip"
        activator="parent"
        location="top"
        open-delay="150"
        :text="data.tooltip"
      />
      <v-icon
        v-if="data.icon || bareStatus"
        :color="topic ? 'primary' : undefined"
        :icon="bareStatus ? 'mdi-telescope' : data.icon"
        :size="topic ? 22 : 17"
      />
      <span class="star-text">
        <span>{{ data.label }}</span>
        <span
          v-if="data.sub"
          class="star-sub text-medium-emphasis"
        >{{ data.sub }}</span>
        <span
          v-if="data.pending && !bareStatus"
          class="star-sub star-status"
        ><v-icon
          icon="mdi-telescope"
          size="13"
        /> {{ PENDING_TEXT }}</span>
      </span>
      <v-icon
        v-if="data.link"
        class="text-medium-emphasis"
        icon="mdi-open-in-new"
        size="14"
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
  animation: shimmer 5s ease-in-out infinite;
  transition: transform 0.25s ease, box-shadow 0.25s ease;
}

.star-node:hover .star-dot {
  transform: scale(1.6);
  box-shadow: 0 0 14px 4px rgba(var(--v-theme-on-background), 0.8);
}

@keyframes shimmer {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.6; }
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
  transition: transform 0.25s ease, box-shadow 0.25s ease, background-color 0.25s ease;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 8px;
  background: rgba(var(--v-theme-surface), 0.72);
  backdrop-filter: blur(2px);
  color: rgb(var(--v-theme-on-surface));
  font-size: 16px;
  white-space: nowrap;
  text-align: left;
}

.star-topic-label {
  padding: 6px 12px;
  font-size: 19px;
  font-weight: 700;
}

.star-text {
  display: flex;
  flex-direction: column;
  line-height: 1.3;
}

.star-sub {
  font-size: 13px;
  font-weight: 400;
}

/* Placeholder: a faint, hollow, slowly twinkling star with a dashed label. */
.star-pending .star-dot {
  background: transparent;
  border: 1.5px solid rgba(var(--v-theme-on-background), 0.8);
  box-shadow: 0 0 6px 1px rgba(var(--v-theme-on-background), 0.35);
  animation: twinkle 3s ease-in-out infinite;
}

.star-pending .star-label {
  background: rgba(var(--v-theme-surface), 0.45);
  outline: 1px dashed rgba(var(--v-theme-on-surface), 0.35);
  outline-offset: -1px;
  color: rgba(var(--v-theme-on-surface), 0.7);
  font-style: italic;
  letter-spacing: 0.08em;
}

.star-status {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  opacity: 0.8;
}

@keyframes twinkle {
  0%, 100% { opacity: 0.9; }
  50% { opacity: 0.35; }
}

.star-action {
  cursor: pointer;
}

.star-node:hover .star-label {
  transform: translateY(-2px);
  background: rgba(var(--v-theme-surface), 0.9);
}

.star-action:hover,
.star-action:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px rgba(190, 246, 59, 0.7), 0 0 16px rgba(190, 246, 59, 0.35);
}

@media (prefers-reduced-motion: reduce) {
  .star-dot {
    animation: none;
  }
}
</style>
