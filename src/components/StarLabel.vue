<script setup lang="ts">
  import type { SkyLabel } from '@/common/sky'
  import { PENDING_TEXT } from '@/common/graph'
  import { navigate } from '@/common/navigate'

  const props = defineProps<{ label: SkyLabel }>()

  const router = useRouter()
  const data = computed(() => props.label.data)
  const topic = computed(() => props.label.kind === 'topic')
  // A placeholder with no name of its own shows only the status.
  const bareStatus = computed(() => data.value.pending && data.value.label === PENDING_TEXT)

  function activate () {
    if (data.value.link) {
      navigate(router, data.value.link)
    }
  }
</script>

<template>
  <div
    class="star-label"
    :class="{ 'star-action': data.link, 'star-topic-label': topic, 'star-pending': data.pending }"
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
</template>

<style scoped>
.star-label {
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
  transition: transform 0.25s ease, box-shadow 0.25s ease, background-color 0.25s ease;
}

.star-label:hover {
  transform: translateY(-2px);
  background: rgba(var(--v-theme-surface), 0.9);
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

/* Placeholder: dashed, faint, italic. */
.star-pending {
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

.star-action {
  cursor: pointer;
}

.star-action:hover,
.star-action:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px rgba(190, 246, 59, 0.7), 0 0 16px rgba(190, 246, 59, 0.35);
}
</style>
