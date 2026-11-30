<template>
  <!-- A modifier's symbol: a mana-font glyph, or a Lucide icon where mana-font
       has none (Solved, #273), drawn heavier to sit with the solid glyphs. -->
  <AppIcon
    v-if="symbol.startsWith('i-')"
    :name="symbol"
    class="lucide-symbol icon-heavy"
  />
  <span
    v-else
    :class="symbol"
    aria-hidden="true"
  />
</template>

<script setup lang="ts">
import AppIcon from '~/components/shared/AppIcon';

defineProps<{ symbol: string }>();
</script>

<style scoped>
/* mana-font glyphs are solid and fill their em box; Lucide's default stroke
   reads thin and small beside them, so it's larger here, and `icon-heavy`
   draws it with a thicker stroke (scripts/icons/lucide.mjs). */
.lucide-symbol {
  width: 1.1em;
  height: 1.1em;
  vertical-align: -0.15em;
}
</style>
