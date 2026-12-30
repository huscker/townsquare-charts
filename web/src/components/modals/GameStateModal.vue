<template>
  <Modal
    v-if="ui.modal === 'gameState'"
    class="game-state"
    @close="ui.toggleModal('gameState')"
  >
    <h3>{{ t("modals.gameState.title") }}</h3>
    <textarea
      :value="gamestate"
      @input.stop="input = ($event.target as HTMLTextAreaElement).value"
      @click="($event.target as HTMLTextAreaElement).select()"
      @keyup.stop
    ></textarea>
    <div class="button-group">
      <div class="button townsfolk" @click="copy(input || gamestate)">
        <font-awesome-icon icon="copy" /> {{ t("modals.gameState.copyJson") }}
      </div>
      <div v-if="game.isStoryteller" class="button demon" @click="load">
        <font-awesome-icon icon="gear" /> {{ t("modals.gameState.loadState") }}
      </div>
    </div>
  </Modal>
</template>

<script setup lang="ts">
import { useClipboard } from "@vueuse/core";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import type { z } from "zod";
import { gameState, maxSeats } from "../../../../server/src/data.ts";
import { alertInvalid, useGameStore } from "../../stores/game.ts";
import { useUiStore } from "../../stores/ui.ts";
import Modal from "./Modal.vue";

const ui = useUiStore();
const game = useGameStore();
const { t } = useI18n();
const { copy } = useClipboard();
const input = ref("");

const gamestate = computed(() => {
  const view = game.view;
  return JSON.stringify(
    view?.audience === "storyteller"
      ? ({
          edition: view.edition,
          script: view.script,
          fabled: view.fabled,
          bluffs: view.bluffs,
          seats: view.seats.map((seat) => ({
            name: seat.name,
            pronouns: seat.pronouns,
            role: seat.role,
            shownRole: seat.shownRole,
            dead: seat.dead,
            ghostVoteUsed: seat.ghostVoteUsed,
            reminders: seat.reminders.map(({ role, name }) => ({ role, name })),
          })),
        } satisfies z.input<typeof gameState>)
      : (view ?? null),
  );
});

async function load() {
  await alertInvalid(
    t("modals.gameState.errors.parseJson"),
    t("modals.gameState.errors.invalid", { max: maxSeats }),
    async () => {
      await game.importState({
        state: gameState.parse(JSON.parse(input.value || gamestate.value)),
      });
      ui.toggleModal("gameState");
    },
  );
}
</script>

<style lang="scss" scoped>
h3 {
  margin: 0 40px;
}

textarea {
  background: transparent;
  color: white;
  white-space: pre-wrap;
  word-break: break-all;
  border: 1px solid rgba(255, 255, 255, 0.5);
  width: 60vw;
  height: 30vh;
  max-width: 100%;
  margin: 5px 0;
}
</style>
