<template>
  <Modal v-if="player" class="characters" @close="ui.toggleModal('sendInfo')">
    <h3 class="title">
      {{ t("modals.sendInfo.title", { name: player.name }) }}
    </h3>
    <textarea
      v-model="text"
      :placeholder="t('modals.sendInfo.text')"
      @keyup.stop
    ></textarea>
    <h4>{{ t("modals.sendInfo.players") }}</h4>
    <ul class="seats">
      <li
        v-for="seat in game.players"
        :key="seat.id"
        role="button"
        :aria-pressed="seatIds.includes(seat.id)"
        :class="{ selected: seatIds.includes(seat.id) }"
        @click="seatIds = toggled(seatIds, seat.id)"
      >
        {{ seat.name }}
      </li>
    </ul>
    <h4>{{ t("modals.sendInfo.characters") }}</h4>
    <RolePicker v-model="roles" :limit="game.roles.size" />
    <div class="details">
      <label>
        {{ t("modals.sendInfo.number") }}
        <input v-model="number" type="number" step="1" @keyup.stop />
      </label>
      <div class="button-group">
        <div
          class="button"
          role="button"
          :aria-pressed="yes === true"
          :class="{ townsfolk: yes === true }"
          @click="yes = yes === true ? undefined : true"
        >
          {{ t("modals.info.yes") }}
        </div>
        <div
          class="button"
          role="button"
          :aria-pressed="yes === false"
          :class="{ demon: yes === false }"
          @click="yes = yes === false ? undefined : false"
        >
          {{ t("modals.info.no") }}
        </div>
      </div>
    </div>
    <div class="button-group">
      <div
        class="button"
        :class="{ disabled: !card || isLoading }"
        @click="send(player)"
      >
        <font-awesome-icon icon="envelope" />
        {{ t("modals.sendInfo.send") }}
      </div>
    </div>
  </Modal>
</template>

<script setup lang="ts">
import { useAsyncState } from "@vueuse/core";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { type Player, useGameStore } from "../../stores/game.ts";
import { toggled, useUiStore } from "../../stores/ui.ts";
import RolePicker from "../RolePicker.vue";
import Modal from "./Modal.vue";

const props = defineProps<{ playerIndex: number }>();
const ui = useUiStore();
const game = useGameStore();
const { t } = useI18n();
const text = ref("");
const seatIds = ref<number[]>([]);
const roles = ref<string[]>([]);
const number = ref<number | "">("");
const yes = ref<boolean>();

const player = computed(
  (): Player | undefined => game.players[props.playerIndex],
);
const card = computed(() => {
  if (number.value !== "" && !Number.isInteger(number.value)) return;
  const parts = {
    text: text.value.trim() || undefined,
    seatIds: seatIds.value.length ? seatIds.value : undefined,
    roles: roles.value.length ? roles.value : undefined,
    number: number.value === "" ? undefined : number.value,
    yes: yes.value,
  };
  return Object.values(parts).some((part) => part !== undefined)
    ? parts
    : undefined;
});

const { isLoading, executeImmediate } = useAsyncState(
  async (seat: Player, parts: NonNullable<typeof card.value>) => {
    await game.sendInfo({ seatId: seat.id, ...parts });
    ui.closeModal("sendInfo");
  },
  undefined,
  { immediate: false },
);

async function send(seat: Player) {
  if (!card.value || isLoading.value) return;
  await executeImmediate(seat, card.value);
}
</script>

<style scoped lang="scss">
@use "../../vars.scss" as *;

h4 {
  margin-top: 10px;
}

textarea {
  background: transparent;
  color: white;
  border: 1px solid rgba(255, 255, 255, 0.5);
  width: 100%;
  height: 4em;
}

ul.seats li {
  padding: 2px 10px;
  margin: 3px;
  border: 2px solid black;
  border-radius: 10px;
  background: rgba(0, 0, 0, 0.5);
  cursor: pointer;
  &:hover {
    color: red;
  }
  &.selected {
    background: $townsfolk;
  }
}

.details {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 20px;
  margin-top: 10px;

  input {
    width: 5em;
    background: transparent;
    color: white;
    border: 1px solid rgba(255, 255, 255, 0.5);
    &:invalid {
      border-color: $demon;
    }
  }

  .button {
    padding: 0 10px;
  }
}
</style>
