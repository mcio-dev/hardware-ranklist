<script setup>
import RankingPage from './pages/RankingPage.vue'

defineProps({ kind: String, routePrefix: String })
</script>

<template>
  <RankingPage
    :initial-kind="kind"
    :route-prefix="routePrefix"
  />
</template>
