<template>
  <template v-if="ui.isNightOrder">
    <div v-if="order.first" class="night-order first">
      <em>{{ order.first }}.</em>
      <span
        v-if="role?.firstNightReminder"
        :data-night="t('modals.nightOrder.firstNight')"
        >{{ role.firstNightReminder }}</span
      >
    </div>
    <div v-if="order.other" class="night-order other">
      <em>{{ order.other }}.</em>
      <span
        v-if="role?.otherNightReminder"
        :data-night="t('modals.nightOrder.otherNights')"
        >{{ role.otherNightReminder }}</span
      >
    </div>
  </template>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { type Role, useGameStore } from "../stores/game.ts";
import { useUiStore } from "../stores/ui.ts";

const props = defineProps<{ role?: Role }>();
const ui = useUiStore();
const game = useGameStore();
const { t } = useI18n();
const order = computed(() => game.nightOrder(props.role));
</script>
