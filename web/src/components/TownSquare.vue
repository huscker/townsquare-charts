<template>
  <div
    id="townsquare"
    class="square"
    :class="{
      public: ui.isPublic,
      spectator: !game.isStoryteller,
    }"
  >
    <ul class="circle" :class="['size-' + game.players.length]">
      <Player
        v-for="(player, index) in game.players"
        :key="player.id"
        :player="player"
        :class="{
          from: Math.max(swap, move) === index,
          swap: swap > -1,
          move: move > -1,
        }"
        @trigger="(method, to) => handleTrigger(index, method, to)"
      ></Player>
    </ul>

    <div
      v-if="game.players.length && game.view?.audience !== 'spectator'"
      class="bluffs"
      :class="{ closed: !isBluffsOpen }"
    >
      <h3>
        <span v-if="game.isStoryteller">{{ t("townSquare.demonBluffs") }}</span>
        <span v-else>{{ t("townSquare.otherCharacters") }}</span>
        <font-awesome-icon
          icon="circle-xmark"
          @click.stop="isBluffsOpen = !isBluffsOpen"
        />
        <font-awesome-icon
          icon="circle-plus"
          @click.stop="isBluffsOpen = !isBluffsOpen"
        />
      </h3>
      <ul>
        <li
          v-for="(role, index) in game.bluffs"
          :key="index"
          @click="openRoleModal(-index - 1)"
        >
          <Token :role="role"></Token>
        </li>
      </ul>
    </div>

    <div
      v-if="game.fabled.length"
      class="fabled"
      :class="{ closed: !isFabledOpen }"
    >
      <h3>
        <span>{{ t("townSquare.fabled") }}</span>
        <font-awesome-icon
          icon="circle-xmark"
          @click.stop="isFabledOpen = !isFabledOpen"
        />
        <font-awesome-icon
          icon="circle-plus"
          @click.stop="isFabledOpen = !isFabledOpen"
        />
      </h3>
      <ul>
        <li
          v-for="(role, index) in game.fabled"
          :key="index"
          @click="removeFabled(index)"
        >
          <NightOrder :role="role" />
          <Token :role="role"></Token>
        </li>
      </ul>
    </div>

    <ReminderModal :player-index="selectedPlayer"></ReminderModal>
    <RoleModal
      :player-index="selectedPlayer"
      :is-shown-role="isShownRole"
    ></RoleModal>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import { type Player as PlayerModel, useGameStore } from "../stores/game.ts";
import { useUiStore } from "../stores/ui.ts";
import ReminderModal from "./modals/ReminderModal.vue";
import RoleModal from "./modals/RoleModal.vue";
import NightOrder from "./NightOrder.vue";
import Player, { type Trigger } from "./Player.vue";
import Token from "./Token.vue";

const ui = useUiStore();
const game = useGameStore();
const { t } = useI18n();
const selectedPlayer = ref(0);
const isShownRole = ref(false);
const swap = ref(-1);
const move = ref(-1);
const isBluffsOpen = ref(true);
const isFabledOpen = ref(true);

async function removeFabled(index: number) {
  if (!game.isStoryteller) return;
  await game.update({
    set: {
      fabled: game.fabled.filter((_, i) => i !== index).map(({ id }) => id),
    },
  });
}

async function claimSeat(index: number) {
  if (game.isStoryteller) return;
  const player = game.players[index];
  if (player.you) await game.vacate({ seatId: player.id });
  else if (!player.claimed) await game.claim({ seatId: player.id });
}

function openReminderModal(index: number) {
  selectedPlayer.value = index;
  ui.toggleModal("reminder");
}

function openRoleModal(index: number, isShown = false) {
  const player: PlayerModel | undefined = game.players[index];
  if (
    game.view?.audience === "spectator" ||
    (!game.isStoryteller && (player?.you || player?.role?.team === "traveler"))
  ) {
    return;
  }
  selectedPlayer.value = index;
  isShownRole.value = isShown;
  ui.toggleModal("role");
}

async function removePlayer(index: number) {
  if (!game.isStoryteller) return;
  const { id, name } = game.players[index];
  if (confirm(t("townSquare.confirms.removePlayer", { name }))) {
    await game.removeSeat({ seatId: id });
  }
}

async function swapPlayer(index: number, to?: PlayerModel) {
  if (!game.isStoryteller) return;
  const from = game.players[swap.value];
  cancel();
  if (!to) swap.value = index;
  else await game.swapSeats({ seatId: from.id, otherSeatId: to.id });
}

async function movePlayer(index: number, to?: PlayerModel) {
  if (!game.isStoryteller) return;
  const from = game.players[move.value];
  cancel();
  if (!to) move.value = index;
  else await game.moveSeat({ seatId: from.id, position: index });
}

function cancel() {
  move.value = -1;
  swap.value = -1;
}

const triggers: Record<Trigger, (index: number, to?: PlayerModel) => unknown> =
  {
    openRoleModal: (index) => openRoleModal(index),
    openShownRoleModal: (index) => openRoleModal(index, true),
    openReminderModal,
    removePlayer,
    swapPlayer,
    movePlayer,
    cancel,
    claimSeat,
  };

function handleTrigger(index: number, method: Trigger, to?: PlayerModel) {
  return triggers[method](index, to);
}
</script>

<style lang="scss">
@use "sass:math";
@use "../vars.scss" as *;

#townsquare {
  width: 100%;
  height: 100%;
  padding: 20px;
  display: flex;
  align-items: center;
  align-content: center;
  justify-content: center;
}

.circle {
  padding: 0;
  width: 100%;
  height: 100%;
  list-style: none;
  margin: 0;

  > li {
    position: absolute;
    left: 50%;
    height: 50%;
    transform-origin: 0 100%;
    pointer-events: none;

    &:hover {
      z-index: 25 !important;
    }

    > .player {
      margin-left: -50%;
      width: 100%;
      pointer-events: all;
    }
    > .reminder {
      margin-left: -25%;
      width: 50%;
      pointer-events: all;
    }
  }
}

@mixin on-circle($item-count) {
  $angle: math.div(360, $item-count);
  $rot: 0;

  @for $i from 1 through $item-count {
    &:nth-child(#{$i}) {
      transform: rotate($rot * 1deg);
      @if $i - 1 <= math.div($item-count, 2) {
        z-index: $item-count - $i + 1;
        .player > .menu {
          left: auto;
          right: 110%;
          margin-right: 15px;
          &:before {
            border-left-color: black;
            border-right-color: transparent;
            right: auto;
            left: 100%;
          }
        }
        .fold-enter-active,
        .fold-leave-active {
          transform-origin: right center;
        }
        .fold-enter-from,
        .fold-leave-to {
          transform: perspective(200px) rotateY(-90deg);
        }
        .ability {
          right: 120%;
          left: auto;
          &:before {
            border-right-color: transparent;
            border-left-color: black;
            right: auto;
            left: 100%;
          }
        }
        .pronouns {
          left: 110%;
          right: auto;
          &:before {
            border-left-color: transparent;
            border-right-color: black;
            left: auto;
            right: 100%;
          }
        }
      } @else {
        z-index: $i - 1;
      }

      > * {
        transform: rotate($rot * -1deg);
      }

      .life,
      .token,
      .shroud,
      .night-order,
      .seat {
        animation-delay: ($i - 1) * 50ms;
        transition-delay: ($i - 1) * 50ms;
      }

      $q: math.div($item-count, 4);
      $x: $i - 1;
      @if $x < $q or ($x >= math.div($item-count, 2) and $x < $q * 3) {
        .player {
          margin-bottom: -10% + 20% * (1 - math.div($x % $q, $q));
        }
      } @else {
        .player {
          margin-bottom: -10% + 20% * math.div($x % $q, $q);
        }
      }
    }
    $rot: $rot + $angle;
  }
}

@for $i from 1 through 20 {
  .circle.size-#{$i} > li {
    @include on-circle($item-count: $i);
  }
}

#townsquare > .bluffs,
#townsquare > .fabled {
  position: absolute;
  &.bluffs {
    bottom: 10px;
  }
  &.fabled {
    top: 10px;
  }
  left: 10px;
  background: rgba(0, 0, 0, 0.5);
  border-radius: 10px;
  border: 3px solid black;
  filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.5));
  transform-origin: bottom left;
  transform: scale(1);
  opacity: 1;
  transition: all 200ms ease-in-out;
  z-index: 50;

  > svg {
    position: absolute;
    top: 10px;
    right: 10px;
    cursor: pointer;
    &:hover {
      color: red;
    }
  }
  h3 {
    margin: 5px 1vh 0;
    display: flex;
    align-items: center;
    align-content: center;
    justify-content: center;
    span {
      flex-grow: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    svg {
      cursor: pointer;
      flex-grow: 0;
      &.fa-times-circle {
        margin-left: 1vh;
      }
      &.fa-plus-circle {
        margin-left: 1vh;
        display: none;
      }
      &:hover path {
        fill: url(#demon);
        stroke-width: 30px;
        stroke: white;
      }
    }
  }
  ul {
    display: flex;
    align-items: center;
    justify-content: center;
    li {
      width: 14vh;
      height: 14vh;
      margin: 0 0.5%;
      display: inline-block;
      transition: all 250ms;
    }
  }
  &.closed {
    svg.fa-times-circle {
      display: none;
    }
    svg.fa-plus-circle {
      display: block;
    }
    ul li {
      width: 0;
      height: 0;
      .night-order {
        opacity: 0;
      }
      .token {
        border-width: 0;
      }
    }
  }
}

#townsquare.public > .bluffs {
  opacity: 0;
  transform: scale(0.1);
}

.fabled ul li .token:before {
  content: " ";
  opacity: 0;
  transition: opacity 250ms;
  background-image: url("../assets/icons/x.png");
  z-index: 2;
}

.night-order {
  position: absolute;
  width: 100%;
  cursor: pointer;
  opacity: 1;
  transition: opacity 200ms;
  display: flex;
  top: 0;
  align-items: center;
  pointer-events: none;

  &:after {
    content: " ";
    display: block;
    padding-top: 100%;
  }

  #townsquare.public & {
    opacity: 0;
    pointer-events: none;
  }

  &:hover ~ .token .ability {
    opacity: 0;
  }

  span {
    display: flex;
    position: absolute;
    padding: 5px 10px 5px 30px;
    width: 350px;
    z-index: 25;
    font-size: 70%;
    background: rgba(0, 0, 0, 0.5);
    border-radius: 10px;
    border: 3px solid black;
    filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.5));
    text-align: left;
    align-items: center;
    opacity: 0;
    transition: opacity 200ms ease-in-out;

    &:before {
      transform: rotate(-90deg);
      transform-origin: center top;
      left: -98px;
      top: 50%;
      font-size: 100%;
      position: absolute;
      font-weight: bold;
      text-align: center;
      width: 200px;
    }

    &:after {
      content: " ";
      border: 10px solid transparent;
      width: 0;
      height: 0;
      position: absolute;
    }
  }

  &.first span {
    right: 120%;
    background: linear-gradient(
      to right,
      $townsfolk 0%,
      rgba(0, 0, 0, 0.5) 20%
    );
    &:before {
      content: attr(data-night);
    }
    &:after {
      border-left-color: $townsfolk;
      margin-left: 3px;
      left: 100%;
    }
  }

  &.other span {
    left: 120%;
    background: linear-gradient(to right, $demon 0%, rgba(0, 0, 0, 0.5) 20%);
    &:before {
      content: attr(data-night);
    }
    &:after {
      right: 100%;
      margin-right: 3px;
      border-right-color: $demon;
    }
  }

  em {
    font-style: normal;
    position: absolute;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    border: 3px solid black;
    filter: drop-shadow(0 0 6px rgba(0, 0, 0, 0.5));
    font-weight: bold;
    opacity: 1;
    pointer-events: all;
    transition: opacity 200ms;
    display: flex;
    justify-content: center;
    align-items: center;
    z-index: 3;
  }

  &.first em {
    left: -10%;
    background: linear-gradient(180deg, rgba(0, 0, 0, 1) 0%, $townsfolk 100%);
  }

  &.other em {
    right: -10%;
    background: linear-gradient(180deg, rgba(0, 0, 0, 1) 0%, $demon 100%);
  }

  em:hover + span {
    opacity: 1;
  }

  .fabled &.first {
    span {
      right: auto;
      left: 40px;
      &:after {
        left: auto;
        right: 100%;
        margin-left: 0;
        margin-right: 3px;
        border-left-color: transparent;
        border-right-color: $townsfolk;
      }
    }
  }
}

#townsquare:not(.spectator) .fabled ul li:hover .token:before {
  opacity: 1;
}
</style>
