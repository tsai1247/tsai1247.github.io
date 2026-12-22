<template>
  <v-app class="app-root">
    <v-btn
      :aria-label="islight ? 'Switch to dark theme' : 'Switch to light theme'"
      class="ma-2 theme-toggle"
      icon
      size="small"
      @click="switchTheme"
    >
      <v-icon
        :icon="islight ? `mdi-weather-sunny` : `mdi-weather-night`"
        size="x-large"
      />
    </v-btn>
    <router-view />
  </v-app>
</template>

<script lang="ts" setup>
  import { useTheme } from 'vuetify'

  const theme = useTheme()

  const islight = ref(localStorage.getItem('isThemelight') === 'true')

  watch(islight, value => {
    theme.change(value ? 'light' : 'dark')
  }, { immediate: true })

  function switchTheme () {
    islight.value = !islight.value
    localStorage.setItem('isThemelight', String(islight.value))
  }
</script>

<style>
.app-root {
  width: 100%;
  min-height: 100vh;
}

.theme-toggle {
  position: fixed;
  z-index: 10;
}
</style>
