<template>
  <Modal v-if="ui.modal === 'role' && availableRoles.length" @close="close">
    <h3>{{ title }}</h3>
    <ul
      v-if="tab === 'editionRoles' || !game.otherTravelers.size"
      class="tokens"
    >
      <li
        v-for="role in availableRoles"
        :key="role?.id"
        :class="[role?.team]"
        @click="setRole(role)"
      >
        <Token :role="role" />
      </li>
    </ul>
    <ul
      v-if="tab === 'otherTravelers' && game.otherTravelers.size"
      class="tokens"
    >
      <li
        v-for="role in game.otherTravelers.values()"
        :key="role.id"
        :class="[role.team]"
        @click="setRole(role)"
      >
        <Token :role="role" />
      </li>
    </ul>
    <div
      v-if="playerIndex >= 0 && game.otherTravelers.size && game.isStoryteller"
      class="button-group"
    >
      <span
        class="button"
        :class="{ townsfolk: tab === 'editionRoles' }"
        @click="tab = 'editionRoles'"
        >{{ t("modals.role.editionRoles") }}</span
      >
      <span
        class="button"
        :class="{ townsfolk: tab === 'otherTravelers' }"
        @click="tab = 'otherTravelers'"
        >{{ t("modals.role.otherTravelers") }}</span
      >
    </div>
  </Modal>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { type Player, type Role, useGameStore } from "../../stores/game.ts";
import { useUiStore } from "../../stores/ui.ts";
import Token from "../Token.vue";
import Modal from "./Modal.vue";

const props = defineProps<{ playerIndex: number; isShownRole: boolean }>();
const ui = useUiStore();
const game = useGameStore();
const { t } = useI18n();
const tab = ref("editionRoles");

const player = computed(
  (): Player | undefined => game.players[props.playerIndex],
);
const title = computed(() =>
  player.value
    ? t(
        props.isShownRole
          ? "modals.role.chooseShownForPlayer"
          : "modals.role.chooseForPlayer",
        { name: player.value.name },
      )
    : t("modals.role.chooseForBluff"),
);
const good = new Set(["townsfolk", "outsider"]);
const bluffable = ({ team }: Role) =>
  game.isStoryteller ? good.has(team) : team !== "traveler";
const availableRoles = computed(() => [
  ...[...game.roles.values()].filter(
    (role) =>
      props.playerIndex >= 0 ||
      (bluffable(role) &&
        !game.players.some((seat) => seat.role?.id === role.id)),
  ),
  undefined,
]);

function close() {
  tab.value = "editionRoles";
  ui.toggleModal("role");
}

async function setRole(role?: Role) {
  const seat = player.value;
  if (!seat) {
    close();
    await game.setBluff(-props.playerIndex - 1, role);
  } else if (props.isShownRole) {
    close();
    await game.updateSeat({
      seatId: seat.id,
      set: { shownRole: role?.id ?? null },
    });
  } else if (game.isStoryteller || role?.team !== "traveler") {
    close();
    await game.setRole(seat, role);
  }
}
</script>

<style scoped lang="scss">
@use "../../vars.scss" as *;

ul.tokens li {
  border-radius: 50%;
  width: 6vw;
  margin: 1%;
  transition: transform 500ms ease;

  &.townsfolk {
    box-shadow:
      0 0 10px $townsfolk,
      0 0 10px #004cff;
  }
  &.outsider {
    box-shadow:
      0 0 10px $outsider,
      0 0 10px $outsider;
  }
  &.minion {
    box-shadow:
      0 0 10px $minion,
      0 0 10px $minion;
  }
  &.demon {
    box-shadow:
      0 0 10px $demon,
      0 0 10px $demon;
  }
  &.traveler {
    box-shadow:
      0 0 10px $traveler,
      0 0 10px $traveler;
  }
  &:hover {
    transform: scale(1.2);
    z-index: 10;
  }
}

#townsquare.spectator ul.tokens li.traveler {
  display: none;
}
</style>
