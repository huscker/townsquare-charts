<template>
  <div class="prompt-panel">
    <h3>{{ t(`prompt.${prompt.kind}`, prompt.count) }}</h3>
    <template v-if="prompt.kind === 'players'">
      <div>{{ t("prompt.clickSeats") }}</div>
      <em>{{ game.seatNames(ui.chosenSeats).join(", ") }}</em>
      <div
        class="button"
        :class="{ disabled: ui.chosenSeats.length !== prompt.count }"
        @click="answer"
      >
        {{ t("prompt.confirm") }}
      </div>
    </template>
    <div v-else class="button" @click="ui.toggleModal('prompt')">
      {{ t("prompt.open") }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { useDocumentVisibility } from "@vueuse/core";
import { watch } from "vue";
import { useI18n } from "vue-i18n";
import { type Prompt, useGameStore } from "../stores/game.ts";
import { useUiStore } from "../stores/ui.ts";

const props = defineProps<{ prompt: Prompt }>();
const ui = useUiStore();
const game = useGameStore();
const { t } = useI18n();
const visibility = useDocumentVisibility();

watch(
  [() => props.prompt.id, visibility],
  async ([id, state]) => {
    if (state === "visible" && !props.prompt.seen) {
      await game.seePrompt({ id });
    }
  },
  { immediate: true },
);

watch(
  () => props.prompt.id,
  () => {
    ui.chosenSeats = [];
    if (props.prompt.kind === "characters") ui.modal = "prompt";
  },
  { immediate: true },
);

async function answer() {
  if (ui.chosenSeats.length !== props.prompt.count) return;
  await game.answerPrompt({ id: props.prompt.id, seatIds: ui.chosenSeats });
}
</script>

<style scoped lang="scss">
@use "../vars.scss" as *;

.prompt-panel {
  position: absolute;
  width: 20%;
  z-index: 30;
  padding: 10px;
  text-align: center;
  background: rgba(0, 0, 0, 0.5);
  border: 3px solid black;
  border-radius: 10px;

  em {
    display: block;
    min-height: 1.4em;
    color: $townsfolk;
    font-style: normal;
    font-weight: bold;
  }
}
</style>
