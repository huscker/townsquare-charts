<template>
  <li :style="zoom">
    <div
      class="player"
      :class="[
        {
          dead: player.dead,
          'no-vote': player.ghostVoteUsed,
          you: player.you,
          marked: player.marked,
          'vote-yes': player.handUp,
          'vote-lock': voteLocked,
        },
        player.role?.team,
      ]"
    >
      <div
        class="shroud"
        v-bind="statusControl(false)"
        @click="toggleStatus()"
      ></div>
      <div
        class="life"
        v-bind="statusControl(true)"
        @click="toggleStatus()"
      ></div>

      <NightOrder :role="player.role" />

      <Token :role="player.role" @set-role="trigger('openRoleModal')" />
      <Token
        v-if="player.shownRole"
        class="shown"
        :role="player.shownRole"
        @set-role="trigger('openShownRoleModal')"
      />

      <button
        v-if="pick"
        class="pick"
        :aria-pressed="pick.pressed"
        @click="trigger(pick.trigger, player)"
      >
        {{ pick.label }}
      </button>

      <div class="overlay">
        <font-awesome-icon
          icon="hand"
          class="vote"
          :title="t('vote.handUp')"
          @click="trigger('vote')"
        />
        <font-awesome-icon
          icon="xmark"
          class="vote"
          :title="t('vote.handDown')"
          @click="trigger('vote')"
        />
        <font-awesome-icon icon="circle-xmark" class="cancel" />
        <font-awesome-icon icon="right-left" class="swap" />
        <font-awesome-icon icon="rotate-right" class="move" />
        <font-awesome-icon icon="hand-point-right" class="nominate" />
        <font-awesome-icon icon="hand-pointer" class="choose" />
      </div>

      <font-awesome-icon
        v-if="player.claimed"
        icon="chair"
        class="seat"
        :class="{ highlight: player.delivered }"
        :title="player.you ? t('player.yourSeat') : t('player.claimed')"
      />

      <font-awesome-icon
        v-if="player.dead && !player.ghostVoteUsed"
        icon="check-to-slot"
        class="has-vote"
        :title="t('player.ghostVote')"
        @click="game.isStoryteller && updatePlayer({ ghostVoteUsed: true })"
      />

      <div class="marked">
        <font-awesome-icon
          icon="skull"
          :title="player.marked ? t('player.marked') : undefined"
        />
      </div>

      <div v-if="latestPrompt || latestCard" class="prompt">
        <template v-if="latestPrompt">
          <PromptStatus :prompt="latestPrompt" />
          {{ answer.join(", ") }}
        </template>
        <font-awesome-icon
          v-if="latestCard"
          :icon="latestCard.seen ? 'envelope-open' : 'envelope'"
          :title="
            latestCard.seen ? t('modals.info.seen') : t('modals.info.sent')
          "
        />
      </div>

      <div
        class="name"
        :class="{ active: isMenuOpen }"
        @click="isMenuOpen = !isMenuOpen"
      >
        <span>{{ player.name }}</span>
        <font-awesome-icon v-if="player.pronouns" icon="venus-mars" />
        <div v-if="player.pronouns" class="pronouns">
          <span>{{ player.pronouns }}</span>
        </div>
      </div>

      <transition name="fold">
        <ul v-if="isMenuOpen" class="menu">
          <li v-if="game.isStoryteller || player.you" @click="changePronouns">
            <font-awesome-icon icon="venus-mars" />{{
              t("player.menu.changePronouns")
            }}
          </li>
          <template v-if="game.isStoryteller">
            <li @click="changeName">
              <font-awesome-icon icon="user-pen" />{{ t("player.menu.rename") }}
            </li>
            <li @click="trigger('movePlayer')">
              <font-awesome-icon icon="rotate-right" />
              {{ t("player.menu.move") }}
            </li>
            <li @click="trigger('swapPlayer')">
              <font-awesome-icon icon="right-left" />
              {{ t("player.menu.swap") }}
            </li>
            <li @click="trigger('removePlayer')">
              <font-awesome-icon icon="circle-xmark" />
              {{ t("player.menu.remove") }}
            </li>
            <li v-if="player.claimed" @click="trigger('emptySeat')">
              <font-awesome-icon icon="chair" />
              {{ t("player.menu.emptySeat") }}
            </li>
            <li v-if="player.role" @click="trigger('openShownRoleModal')">
              <font-awesome-icon icon="masks-theater" />
              {{ t("player.menu.shownRole") }}
            </li>
            <li v-if="canNominate" @click="trigger('nominatePlayer')">
              <font-awesome-icon icon="hand-point-right" />
              {{ t("player.menu.nomination") }}
            </li>
            <li @click="trigger('openWakeModal')">
              <font-awesome-icon icon="bell" />
              {{ t("player.menu.wake") }}
            </li>
            <li @click="trigger('openSendInfoModal')">
              <font-awesome-icon icon="envelope" />
              {{ t("player.menu.sendInfo") }}
            </li>
            <li @click="trigger('openInfoModal')">
              <font-awesome-icon icon="clock-rotate-left" />
              {{ t("player.menu.infoHistory") }}
            </li>
          </template>
          <template v-else>
            <li
              v-if="canNominate && mayNominate"
              @click="trigger('nominatePlayer', player)"
            >
              <font-awesome-icon icon="hand-point-right" />
              {{ t("player.menu.nominate") }}
            </li>
            <li
              :class="{ disabled: player.claimed && !player.you }"
              @click="trigger('claimSeat')"
            >
              <font-awesome-icon icon="chair" />
              <template v-if="!player.claimed">
                {{ t("player.menu.claimSeat") }}
              </template>
              <template v-else-if="player.you">
                {{ t("player.menu.vacateSeat") }}
              </template>
              <template v-else> {{ t("player.menu.seatOccupied") }}</template>
            </li>
          </template>
        </ul>
      </transition>
    </div>

    <div
      v-for="reminder in player.reminders"
      :key="reminder.id"
      class="reminder"
      :class="[reminder.role]"
      @click="game.removeReminder(reminder)"
    >
      <span
        class="icon"
        :style="{
          backgroundImage: `url(${ui.icon(game.role(reminder.role))})`,
        }"
      ></span>
      <span class="text">{{ game.reminderName(reminder) }}</span>
    </div>
    <div
      v-if="game.view?.audience !== 'spectator'"
      class="reminder add"
      :title="t('player.addReminder')"
      @click="trigger('openReminderModal')"
    >
      <span class="icon"></span>
    </div>
    <div class="reminderHoverTarget"></div>
  </li>
</template>

<script lang="ts">
export type Trigger =
  | "openRoleModal"
  | "openShownRoleModal"
  | "openReminderModal"
  | "openWakeModal"
  | "openSendInfoModal"
  | "openInfoModal"
  | "removePlayer"
  | "swapPlayer"
  | "movePlayer"
  | "nominatePlayer"
  | "choosePlayer"
  | "vote"
  | "cancel"
  | "claimSeat"
  | "emptySeat";

export type SeatPick = {
  trigger: Trigger;
  label: string;
  pressed?: boolean;
};
</script>

<script setup lang="ts">
import { useWindowSize } from "@vueuse/core";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { isLocked } from "../../../server/src/clock.ts";
import { type Player, useGameStore } from "../stores/game.ts";
import { useUiStore } from "../stores/ui.ts";
import NightOrder from "./NightOrder.vue";
import PromptStatus from "./PromptStatus.vue";
import Token from "./Token.vue";

const props = defineProps<{ player: Player; pick?: SeatPick }>();
const emit = defineEmits<{ trigger: [method: Trigger, to?: Player] }>();
const ui = useUiStore();
const game = useGameStore();
const { t } = useI18n();
const { width, height } = useWindowSize();
const isMenuOpen = computed({
  get: () => ui.menuSeat === props.player.id,
  set: (open) => {
    ui.menuSeat = open ? props.player.id : undefined;
  },
});

const voteLocked = computed(() => {
  const nomination = game.view?.nomination;
  return (
    nomination?.status === "voting" &&
    isLocked(nomination.clock, props.player.position, game.serverNow)
  );
});
const canNominate = computed(
  () => game.view?.phase === "day" && !game.view.nomination,
);
const mayNominate = computed(() => {
  const own = game.players.find(({ you }) => you);
  return own && (!own.dead || props.player.role?.team === "traveler");
});
const latestPrompt = computed(() =>
  game.isStoryteller
    ? game.prompts.findLast(({ seatId }) => seatId === props.player.id)
    : undefined,
);
const latestCard = computed(() =>
  game.isStoryteller
    ? game.infoCards.findLast(({ seatId }) => seatId === props.player.id)
    : undefined,
);
const answer = computed(() =>
  latestPrompt.value ? game.answerNames(latestPrompt.value) : [],
);

const zoom = computed(() => {
  const count = game.players.length;
  const size = count < 7 ? 18 : count <= 10 ? 16 : count <= 15 ? 14 : 12;
  return {
    width: `${size + ui.zoom}${width.value > height.value ? "vh" : "vw"}`,
  };
});

function trigger(method: Trigger, to?: Player) {
  isMenuOpen.value = false;
  emit("trigger", method, to);
}

function statusControl(publicFace: boolean) {
  if (!game.isStoryteller || ui.isPublic !== publicFace) return {};
  const { dead, ghostVoteUsed } = props.player;
  const action = !dead
    ? "kill"
    : publicFace && !ghostVoteUsed
      ? "useGhostVote"
      : "revive";
  return { role: "button", title: t(`player.${action}`) };
}

function updatePlayer(set: Parameters<typeof game.updateSeat>[0]["set"]) {
  return game.updateSeat({ seatId: props.player.id, set });
}

async function toggleStatus() {
  if (!game.isStoryteller) return;
  const { name, dead, ghostVoteUsed } = props.player;
  if (!dead && !confirm(t("player.confirms.kill", { name }))) return;
  if (!ui.isPublic) await updatePlayer({ dead: !dead, ghostVoteUsed: false });
  else if (!dead) await updatePlayer({ dead: true });
  else if (ghostVoteUsed) {
    await updatePlayer({ dead: false, ghostVoteUsed: false });
  } else await updatePlayer({ ghostVoteUsed: true });
}

async function changePronouns() {
  const pronouns = prompt(t("player.prompts.pronouns"), props.player.pronouns);
  if (pronouns === null) return;
  isMenuOpen.value = false;
  await game.setPronouns({ seatId: props.player.id, pronouns });
}

async function changeName() {
  const name = prompt(t("player.prompts.rename"), props.player.name);
  isMenuOpen.value = false;
  if (name) await updatePlayer({ name });
}
</script>

<style lang="scss">
@use "../vars.scss" as *;

.fold-enter-active,
.fold-leave-active {
  transition: transform 250ms ease-in-out;
  transform-origin: left center;
  transform: perspective(200px);
}
.fold-enter-from,
.fold-leave-to {
  transform: perspective(200px) rotateY(90deg);
}

.circle .player {
  margin-bottom: 10px;

  &:before {
    content: " ";
    display: block;
    padding-top: 100%;
  }

  .shroud {
    top: 0;
    left: 0;
    position: absolute;
    width: 100%;
    aspect-ratio: 20 / 9;
    transform: rotateX(0deg);
    transform-origin: top center;
    transition: transform 200ms ease-in-out;
    z-index: 2;
    filter: drop-shadow(0 0 5px rgba(0, 0, 0, 0.8));

    &:before {
      content: " ";
      background: url("../assets/shroud.png") center -10px no-repeat;
      background-size: auto 110%;
      position: absolute;
      margin-left: -50%;
      width: 100%;
      height: 124%;
      left: 50%;
      top: -30%;
      opacity: 0;
      transform: perspective(400px) scale(1.5);
      transform-origin: top center;
      transition: all 200ms;
      pointer-events: none;
    }

    #townsquare.spectator & {
      pointer-events: none;
    }

    #townsquare:not(.spectator) &:hover:before {
      opacity: 0.5;
      top: -10px;
      transform: scale(1);
    }
  }

  &.dead .shroud:before {
    opacity: 1;
    top: 0;
    transform: perspective(400px) scale(1);
  }

  #townsquare:not(.spectator) &.dead .shroud:hover:before {
    opacity: 1;
  }
}

.player {
  z-index: 2;
  .life {
    border-radius: 50%;
    width: 100%;
    background: url("../assets/life.png") center center;
    background-size: 100%;
    border: 3px solid black;
    box-shadow: 0 0 10px rgba(0, 0, 0, 0.5);
    transition: transform 200ms ease-in-out;
    transform: perspective(400px) rotateY(180deg);
    backface-visibility: hidden;
    position: absolute;
    left: 0;
    top: 0;

    &:before {
      content: " ";
      display: block;
      padding-top: 100%;
    }
  }

  &.dead {
    &.no-vote .life:after {
      display: none;
    }

    .life {
      background-image: url("../assets/death.png");

      &:after {
        content: " ";
        position: absolute;
        left: 0;
        top: 0;
        width: 100%;
        background: url("../assets/vote.png") center center no-repeat;
        background-size: 50%;
        height: 100%;
        pointer-events: none;
      }
    }
  }

  &.traveler .life {
    filter: grayscale(100%);
  }
}

#townsquare:not(.spectator):not(.public) .player .shroud,
#townsquare.public:not(.spectator) .player .life {
  cursor: pointer;
}

#townsquare.public .player {
  .shroud {
    transform: perspective(400px) rotateX(90deg);
    pointer-events: none;
  }

  .life {
    transform: perspective(400px) rotateY(0deg);
  }

  &.traveler:not(.dead) .token {
    transform: perspective(400px) scale(0.8);
    pointer-events: none;
    transition-delay: 0s;
  }

  &.traveler.dead .token {
    transition-delay: 0s;
  }
}

.player .token {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  transition: transform 200ms ease-in-out;
  transform: perspective(400px) rotateY(0deg);
  backface-visibility: hidden;

  &.shown {
    width: 40%;
    left: 65%;
    top: 60%;
    z-index: 3;
  }
}

#townsquare.public .circle .token {
  transform: perspective(400px) rotateY(-180deg);
}

.player .overlay {
  width: 100%;
  position: absolute;
  pointer-events: none;
  top: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  &:after {
    content: " ";
    display: block;
    padding-top: 100%;
  }
}
.player > .pick {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  aspect-ratio: 1;
  z-index: 4;
  overflow: hidden;
  padding: 0;
  border: 0;
  background: none;
  color: transparent;
  cursor: pointer;
}

.player > .pick:is(:hover, :focus-visible) ~ .overlay svg * {
  fill: url(#demon);
}

.player .overlay svg {
  position: absolute;
  filter: drop-shadow(0 0 3px black);
  z-index: 2;
  &.swap,
  &.move,
  &.nominate,
  &.choose,
  &.vote,
  &.cancel {
    width: 50%;
    height: 60%;
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
    transition: all 250ms;
    transform: scale(0.2);
    * {
      stroke-width: 10px;
      stroke: white;
      fill: url(#default);
    }
    &:hover *,
    &.fa-hand * {
      fill: url(#demon);
    }
    &.fa-xmark * {
      fill: url(#townsfolk);
    }
  }
}

#townsquare.vote .player.vote-yes .overlay svg.vote.fa-hand {
  opacity: 0.5;
  visibility: visible;
  transform: scale(1);
}

#townsquare.vote:not(.spectator)
  .player:not(.vote-yes):not(.vote-lock)
  .overlay
  svg.vote.fa-xmark {
  opacity: 0.25;
  visibility: visible;
  transform: scale(1);
}

#townsquare.vote .player.you.vote-yes .overlay svg.vote.fa-hand,
#townsquare.vote .player.vote-lock.vote-yes .overlay svg.vote.fa-hand,
#townsquare.vote .player.vote-lock:not(.vote-yes) .overlay svg.vote.fa-xmark {
  opacity: 1;
  visibility: visible;
  transform: scale(1);
}

#townsquare.vote:not(.spectator) .player .overlay svg.vote {
  pointer-events: all;
  cursor: pointer;
}

li.from:not(.nominate) .player .overlay svg.cancel {
  opacity: 1;
  visibility: visible;
  transform: scale(1);
}

li.swap:not(.from) .player .overlay svg.swap,
li.move:not(.from) .player .overlay svg.move,
li.nominate .player .overlay svg.nominate,
li.choose .player .overlay svg.choose {
  opacity: 1;
  visibility: visible;
  transform: scale(1);
}

li.choose:not(.chosen) .player .overlay svg.choose {
  opacity: 0.5;
}

.player .marked {
  position: absolute;
  width: 100%;
  top: 0;
  filter: drop-shadow(0px 0px 6px black);
  pointer-events: none;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: opacity 250ms;
  opacity: 0;
  &:before {
    content: " ";
    padding-top: 100%;
    display: block;
  }
  svg {
    height: 60%;
    width: 60%;
    position: absolute;
    stroke: white;
    stroke-width: 15px;
    path {
      fill: white;
    }
  }
}

.player.marked .marked {
  opacity: 0.5;
}

.player .prompt {
  position: absolute;
  left: 50%;
  top: 0;
  transform: translateX(-50%);
  z-index: 3;
  max-width: 150%;
  padding: 0 6px;
  font-size: 70%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  background: rgba(0, 0, 0, 0.7);
  border: 2px solid black;
  border-radius: 10px;
  pointer-events: none;

  #townsquare.public & {
    display: none;
  }
}

.player .has-vote {
  color: #fff;
  filter: drop-shadow(0 0 3px black);
  transition: opacity 250ms;
  z-index: 2;

  #townsquare.public & {
    opacity: 0;
    pointer-events: none;
  }
}

.has-vote {
  position: absolute;
  margin-top: -15%;
  right: 2px;
}

@mixin glow($name, $color) {
  @keyframes #{$name}-glow {
    0% {
      box-shadow: 0 0 rgba($color, 1);
      border-color: $color;
    }
    50% {
      border-color: black;
    }
    100% {
      box-shadow: 0 0 20px 16px transparent;
      border-color: $color;
    }
  }

  .player.you.#{$name} .token {
    animation: #{$name}-glow 5s ease-in-out infinite;
  }
}

@include glow("townsfolk", $townsfolk);
@include glow("outsider", $outsider);
@include glow("demon", $demon);
@include glow("minion", $minion);
@include glow("traveler", $traveler);

.player.you .token {
  animation: townsfolk-glow 5s ease-in-out infinite;
}

.player .seat {
  position: absolute;
  left: 2px;
  margin-top: -15%;
  color: #fff;
  filter: drop-shadow(0 0 3px black);
  cursor: default;
  z-index: 2;
  &.highlight {
    animation-iteration-count: 1;
    animation: redToWhite 1s normal forwards;
  }
}

@keyframes redToWhite {
  from {
    color: $demon;
  }
  to {
    color: white;
  }
}

.player.you .seat {
  color: $townsfolk;
}

.player > .name {
  right: 10%;
  display: flex;
  justify-content: center;
  font-size: 120%;
  line-height: 120%;
  cursor: pointer;
  white-space: nowrap;
  width: 120%;
  background: rgba(0, 0, 0, 0.5);
  border: 3px solid black;
  border-radius: 10px;
  top: 5px;
  box-shadow: 0 0 5px black;
  padding: 0 4px;

  svg {
    top: 3px;
    margin-right: 2px;
  }

  span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    text-align: center;
    flex-grow: 1;
  }

  #townsquare:not(.spectator) &:hover,
  &.active {
    color: red;
  }

  &:hover .pronouns {
    opacity: 1;
    color: white;
  }

  .pronouns {
    display: flex;
    position: absolute;
    right: 110%;
    max-width: 250px;
    z-index: 25;
    background: rgba(0, 0, 0, 0.5);
    border-radius: 10px;
    border: 3px solid black;
    filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.5));
    align-items: center;
    pointer-events: none;
    opacity: 0;
    transition: opacity 200ms ease-in-out;
    padding: 0 4px;
    bottom: -3px;

    &:before {
      content: " ";
      border: 10px solid transparent;
      width: 0;
      height: 0;
      border-left-color: black;
      position: absolute;
      margin-left: 2px;
      left: 100%;
    }
  }
}

.player.dead > .name {
  opacity: 0.5;
}

.player > .menu {
  position: absolute;
  left: 110%;
  bottom: -5px;
  text-align: left;
  white-space: nowrap;
  background: rgba(0, 0, 0, 0.5);
  padding: 2px 5px;
  border-radius: 10px;
  border: 3px solid #000;
  margin-left: 15px;
  cursor: pointer;
  box-shadow: 0 0 5px rgba(0, 0, 0, 0.5);

  &:before {
    content: " ";
    width: 0;
    height: 0;
    position: absolute;
    border: 10px solid transparent;
    border-right-color: black;
    right: 100%;
    bottom: 5px;
    margin-right: 2px;
  }

  li:hover {
    color: red;
  }

  li.disabled {
    cursor: not-allowed;
    opacity: 0.5;
    &:hover {
      color: white;
    }
  }

  svg {
    margin-right: 2px;
  }
}

#townsquare.public .circle .ability {
  display: none;
}
.circle .player .shroud:hover ~ .token .ability,
.circle .player .token:hover .ability {
  opacity: 1;
}

.player .night-order {
  z-index: 3;
}

.player.dead .night-order em {
  color: #ddd;
  background: linear-gradient(180deg, rgba(0, 0, 0, 1) 0%, gray 100%);
}

.circle .reminder {
  background: url("../assets/reminder.png") center center;
  background-size: 100%;
  width: 50%;
  height: 0;
  padding-bottom: 50%;
  box-sizing: content-box;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 5px 0 0 -25%;
  border-radius: 50%;
  border: 3px solid black;
  box-shadow: 0 0 10px rgba(0, 0, 0, 0.5);
  transition: all 200ms;
  cursor: pointer;

  .text {
    line-height: 90%;
    color: black;
    font-size: 50%;
    font-weight: bold;
    text-align: center;
    margin-top: 50%;
    height: 100%;
    width: 100%;
    position: absolute;
    top: 15%;
    text-shadow:
      0 1px 1px #f6dfbd,
      0 -1px 1px #f6dfbd,
      1px 0 1px #f6dfbd,
      -1px 0 1px #f6dfbd;
  }

  .icon,
  &:after {
    content: " ";
    position: absolute;
    top: 0;
    width: 90%;
    height: 90%;
    background-size: 100%;
    background-position: center 0;
    background-repeat: no-repeat;
    background-image: url("../assets/icons/plus.png");
    transition: opacity 200ms;
  }

  &:after {
    background-image: url("../assets/icons/x.png");
    opacity: 0;
    top: 5%;
  }

  &.add {
    opacity: 0;
    top: 30px;
    &:after {
      display: none;
    }
    .icon {
      top: 5%;
    }
  }

  &.custom {
    .icon {
      display: none;
    }
    .text {
      font-size: 70%;
      word-break: break-word;
      margin-top: 0;
      display: flex;
      align-items: center;
      align-content: center;
      justify-content: center;
      border-radius: 50%;
      top: 0;
    }
  }

  &:hover:before {
    opacity: 0;
  }
  &:hover:after {
    opacity: 1;
  }
}

.circle .reminderHoverTarget {
  opacity: 0;
  width: calc(50% + 8px);
  padding-top: calc(50% + 38px);
  margin-top: calc(-25% - 33px);
  margin-left: calc(-25% - 1px);
  border-radius: 0 0 999px 999px;
  pointer-events: auto;
  transform: none !important;
  z-index: -1;
}

.circle li:hover .reminder.add {
  opacity: 1;
  top: 0;
}
.circle li:hover .reminder.add:before {
  opacity: 1;
}

#townsquare.public .reminder {
  opacity: 0;
  pointer-events: none;
}
</style>
