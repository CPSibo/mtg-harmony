<template>
  <!-- A modifier's symbol: a mana-font glyph, or a Lucide icon where mana-font
       has none (Solved, #273), drawn heavier to sit with the solid glyphs. -->
  <UIcon
    v-if="symbol.startsWith('i-')"
    :name="symbol"
    class="lucide-symbol"
    aria-hidden="true"
  />
  <span
    v-else
    :class="symbol"
    aria-hidden="true"
  />
</template>

<script setup lang="ts">
// Nuxt UI's plain-Vue Icon; components/Icon.vue is the Nuxt-only variant.
import UIcon from '@nuxt/ui/runtime/vue/components/Icon.vue';

defineProps<{ symbol: string }>();
</script>

<style scoped>
/* mana-font glyphs are solid and fill their em box; Lucide's default stroke
   reads thin and small beside them. */
.lucide-symbol {
  width: 1.1em;
  height: 1.1em;
  vertical-align: -0.15em;

  :deep(path),
  :deep(polyline),
  :deep(line) {
    stroke-width: 3.5;
  }
}
</style>
