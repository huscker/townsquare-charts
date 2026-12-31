<template>
  <Modal v-if="card" @close="dismiss(card)">
    <h3 class="title">{{ t("modals.info.new") }}</h3>
    <InfoList :prompts="[]" :cards="[card]" />
    <div class="button-group">
      <div class="button" @click="dismiss(card)">
        {{ t("modals.info.ok") }}
      </div>
    </div>
  </Modal>
</template>

<script setup lang="ts">
import { onKeyStroke, useStorage } from "@vueuse/core";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { type InfoCard, useGameStore } from "../../stores/game.ts";
import InfoList from "../InfoList.vue";
import Modal from "./Modal.vue";

const game = useGameStore();
const { t } = useI18n();
const seen = useStorage<Record<string, number>>("seenInfoCards", {});

const card = computed(() =>
  game.view?.audience === "player"
    ? game.view.infoCards.find(({ id }) => id > (seen.value[game.code] ?? 0))
    : undefined,
);

function dismiss({ id }: InfoCard) {
  seen.value[game.code] = id;
}

onKeyStroke(
  "Escape",
  () => {
    if (card.value) dismiss(card.value);
  },
  { eventName: "keyup" },
);
</script>
