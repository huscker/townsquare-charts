<template>
  <Modal v-if="ui.modal === 'wake' && player" @close="ui.toggleModal('wake')">
    <h3 class="title">{{ t("modals.wake.title", { name: player.name }) }}</h3>
    <div v-for="kind in kinds" :key="kind" class="button-group">
      <div
        v-for="count in [1, 2, 3]"
        :key="count"
        class="button"
        @click="wake(player, kind, count)"
      >
        {{ t(`prompt.${kind}`, count) }}
      </div>
    </div>
  </Modal>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { type Player, type Prompt, useGameStore } from "../../stores/game.ts";
import { useUiStore } from "../../stores/ui.ts";
import Modal from "./Modal.vue";

const props = defineProps<{ playerIndex: number }>();
const ui = useUiStore();
const game = useGameStore();
const { t } = useI18n();
const kinds = ["players", "characters"] as const;

const player = computed(
  (): Player | undefined => game.players[props.playerIndex],
);

async function wake(seat: Player, kind: Prompt["kind"], count: number) {
  ui.toggleModal("wake");
  await game.wake({ seatId: seat.id, kind, count });
}
</script>

<style scoped lang="scss">
.button-group {
  flex-wrap: wrap;
}
</style>
