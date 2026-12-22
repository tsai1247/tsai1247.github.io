<script setup lang="ts">
  import type { DialogPage, DialogTarget } from '@/common/skyinfo'
  import { navigate } from '@/common/navigate'

  const props = defineProps<{ pages: DialogPage[], canGoBack: boolean }>()
  const emit = defineEmits<{ open: [target: DialogTarget], back: [] }>()
  const visible = defineModel<boolean>({ required: true })

  const router = useRouter()
  const tab = ref(0)
  // A new target starts on its first tab. The window is rebuilt too: going from two tabs to
  // one would otherwise leave it showing no page at all.
  const pagesKey = computed(() => props.pages.map(page => `${page.tab}:${page.title}`).join('|'))
  watch(pagesKey, () => (tab.value = 0))

  const TAB_ICONS: Record<DialogPage['tab'], string> = {
    個人: 'mdi-account-outline',
    星座: 'mdi-vector-polyline',
    星星: 'mdi-star-four-points-outline',
  }

  function displayLink (link: string) {
    return link.startsWith('mailto:') ? link.slice(7) : link.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')
  }
</script>

<template>
  <v-dialog
    v-model="visible"
    max-width="460"
    scrollable
  >
    <v-card
      v-if="pages.length > 0"
      class="sky-dialog"
      rounded="lg"
    >
      <div class="d-flex align-center pr-2 pt-2">
        <v-btn
          v-if="canGoBack"
          aria-label="返回"
          icon="mdi-arrow-left"
          size="small"
          variant="text"
          @click="emit('back')"
        />
        <v-tabs
          v-if="pages.length > 1"
          v-model="tab"
          density="compact"
        >
          <v-tab
            v-for="(page, i) in pages"
            :key="page.tab"
            :prepend-icon="TAB_ICONS[page.tab]"
            :value="i"
          >
            {{ page.tab }}
          </v-tab>
        </v-tabs>
        <v-spacer />
        <v-btn
          aria-label="關閉"
          icon="mdi-close"
          size="small"
          variant="text"
          @click="visible = false"
        />
      </div>

      <v-window
        :key="pagesKey"
        v-model="tab"
      >
        <v-window-item
          v-for="(page, i) in pages"
          :key="page.tab"
          :value="i"
        >
          <v-card-item>
            <v-card-title class="text-wrap">
              {{ page.title }}
            </v-card-title>
            <v-card-subtitle
              v-if="page.subtitle"
              class="text-wrap"
            >
              {{ page.subtitle }}
            </v-card-subtitle>
          </v-card-item>

          <v-card-text class="pt-1">
            <v-chip
              v-if="page.status"
              class="mb-3"
              prepend-icon="mdi-telescope"
              size="small"
              variant="tonal"
            >
              {{ page.status }}
            </v-chip>
            <p
              v-if="page.text"
              class="mb-3"
            >
              {{ page.text }}
            </p>
            <dl
              v-if="page.facts?.length"
              class="facts"
            >
              <template
                v-for="fact in page.facts"
                :key="fact.label"
              >
                <dt class="text-medium-emphasis">{{ fact.label }}</dt>
                <dd>{{ fact.value }}</dd>
              </template>
            </dl>
            <div
              v-if="page.links?.length"
              class="d-flex flex-wrap ga-2 mt-3"
            >
              <v-chip
                v-for="link in page.links"
                :key="link.text"
                append-icon="mdi-chevron-right"
                size="small"
                @click="emit('open', link.target)"
              >
                {{ link.text }}
              </v-chip>
            </div>
          </v-card-text>

          <v-card-actions v-if="page.url">
            <v-btn
              append-icon="mdi-open-in-new"
              color="primary"
              variant="tonal"
              @click="navigate(router, page.url)"
            >
              {{ displayLink(page.url) }}
            </v-btn>
          </v-card-actions>
        </v-window-item>
      </v-window>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.facts {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 6px 16px;
}

.facts dd {
  margin: 0;
}
</style>
