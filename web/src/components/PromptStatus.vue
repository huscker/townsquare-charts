<template>
  <font-awesome-icon
    :icon="icons[status]"
    :title="t(`prompt.status.${status}`)"
  />
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { type Prompt, useGameStore } from "../stores/game.ts";

const props = defineProps<{ prompt: Prompt }>();
const game = useGameStore();
const { t } = useI18n();
const icons = { sent: "hourglass-half", seen: "eye", answered: "check" };
const status = computed(() => game.promptStatus(props.prompt));
</script>
