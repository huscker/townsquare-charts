<template>
  <Modal v-if="ui.modal === 'info' && seat" @close="ui.toggleModal('info')">
    <h3 class="title">
      {{
        game.isStoryteller
          ? t("modals.info.history", { name: seat.name })
          : t("modals.info.mine")
      }}
    </h3>
    <InfoList v-bind="itemsOf(seat)" />
  </Modal>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { type Player, useGameStore } from "../../stores/game.ts";
import { useUiStore } from "../../stores/ui.ts";
import InfoList from "../InfoList.vue";
import Modal from "./Modal.vue";

const props = defineProps<{ playerIndex: number }>();
const ui = useUiStore();
const game = useGameStore();
const { t } = useI18n();

const seat = computed((): Player | undefined =>
  game.isStoryteller
    ? game.players[props.playerIndex]
    : game.players.find(({ you }) => you),
);

const itemsOf = ({ id }: Player) => ({
  prompts: game.prompts.filter(({ seatId }) => seatId === id),
  cards: game.infoCards.filter(({ seatId }) => seatId === id),
});
</script>
