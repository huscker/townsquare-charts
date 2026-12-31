<template>
  <div id="vote">
    <div class="arrows">
      <span class="nominee" :style="turn(hand)"></span>
      <span class="nominator" :style="turn(nominatorIndex)"></span>
    </div>
    <div class="overlay">
      {{
        t("vote.nominated", {
          nominator: nominator.name,
          nominee: nominee.name,
        })
      }}
      <br />
      <em class="blue">{{ t("vote.voteCount", votes) }}</em>{{ " " }}
      <em>{{ t("vote.majority", { count: nomination.majority }) }}</em>
      <template v-if="game.isStoryteller">
        <div v-if="nomination.status === 'pending'" class="button-group">
          <div
            class="button townsfolk"
            @click="game.openVote({ id: nomination.id })"
          >
            {{ t("vote.open") }}
          </div>
          <div
            class="button demon"
            @click="game.rejectNomination({ id: nomination.id })"
          >
            {{ t("vote.reject") }}
          </div>
        </div>
        <template v-else>
          <div v-if="nomination.clock.startedAt === null">
            {{ t("vote.timePerPlayer") }}
            <font-awesome-icon
              icon="circle-minus"
              :title="t('vote.faster')"
              @mousedown.prevent="setSpeed(-500)"
            />
            {{ t("vote.seconds", { seconds: nomination.clock.speed / 1000 }) }}
            <font-awesome-icon
              icon="circle-plus"
              :title="t('vote.slower')"
              @mousedown.prevent="setSpeed(500)"
            />
          </div>
          <div class="button-group">
            <template v-if="!running">
              <div
                class="button townsfolk"
                @click="game.countdown({ id: nomination.id })"
              >
                {{ t("vote.countdown") }}
              </div>
              <div
                class="button"
                @click="game.startClock({ id: nomination.id })"
              >
                {{
                  nomination.clock.startedAt === null
                    ? t("vote.start")
                    : t("vote.restart")
                }}
              </div>
            </template>
            <template v-else>
              <div
                class="button townsfolk"
                :class="{ disabled: !started }"
                @click="togglePause"
              >
                {{
                  nomination.clock.pausedAt === null
                    ? t("vote.pause")
                    : t("vote.resume")
                }}
              </div>
              <div
                class="button"
                @click="game.resetClock({ id: nomination.id })"
              >
                {{ t("vote.reset") }}
              </div>
            </template>
            <div
              class="button demon"
              @click="game.closeVote({ id: nomination.id })"
            >
              {{ t("vote.close") }}
            </div>
          </div>
          <div v-if="nomination.kind === 'execution'" class="button-group mark">
            <div
              class="button"
              :class="{ disabled: nominee.marked }"
              @click="game.mark({ seatId: nominee.id })"
            >
              {{ t("vote.markExecution") }}
            </div>
            <div class="button" @click="game.mark({ seatId: null })">
              {{ t("vote.clearMark") }}
            </div>
          </div>
        </template>
      </template>
      <div v-else-if="nomination.status === 'pending'">
        {{ t("vote.waiting") }}
      </div>
      <template v-else-if="canVote && own">
        <div v-if="!running">
          {{
            t("vote.secondsBetweenVotes", {
              seconds: nomination.clock.speed / 1000,
            })
          }}
        </div>
        <div>
          {{ own.handUp ? t("vote.ownHandUp") : t("vote.ownHandDown") }}
        </div>
        <div class="button-group">
          <div
            class="button townsfolk"
            role="button"
            :aria-pressed="!own.handUp"
            :class="{ disabled: !own.handUp }"
            @click="vote(own, false)"
          >
            {{ t("vote.handDown") }}
          </div>
          <div
            class="button demon"
            role="button"
            :aria-pressed="own.handUp"
            :class="{ disabled: own.handUp }"
            @click="vote(own, true)"
          >
            {{ t("vote.handUp") }}
          </div>
        </div>
      </template>
      <div v-else-if="!own">{{ t("vote.claimSeatToVote") }}</div>
    </div>
    <transition name="blur">
      <div v-if="countingDown" class="countdown">
        <span>3</span>
        <span>2</span>
        <span>1</span>
        <span>{{ t("vote.go") }}</span>
        <audio
          :autoplay="!ui.isMuted"
          :muted="ui.isMuted"
          :src="countdownSound"
        ></audio>
      </div>
    </transition>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { isComplete, isLocked } from "../../../server/src/clock.ts";
import countdownSound from "../assets/sounds/countdown.mp3";
import { type Nomination, type Player, useGameStore } from "../stores/game.ts";
import { useUiStore } from "../stores/ui.ts";
import {
  countedVotes,
  handPosition,
  hasStarted,
  isCountingDown,
} from "../vote.ts";

const props = defineProps<{ nomination: Nomination }>();
const ui = useUiStore();
const game = useGameStore();
const { t } = useI18n();

const nominatorIndex = computed(() =>
  game.players.findIndex(({ id }) => id === props.nomination.nominatorSeatId),
);
const nominator = computed(() => game.players[nominatorIndex.value]);
const nominee = computed(() => game.players[props.nomination.clock.nominee]);
const own = computed(() => game.players.find(({ you }) => you));
const hand = computed(() =>
  handPosition(props.nomination.clock, game.serverNow),
);
const started = computed(() =>
  hasStarted(props.nomination.clock, game.serverNow),
);
const countingDown = computed(() =>
  isCountingDown(props.nomination.clock, game.serverNow),
);
const running = computed(
  () =>
    props.nomination.clock.startedAt !== null &&
    !isComplete(props.nomination.clock, game.serverNow),
);
const votes = computed(() =>
  countedVotes(
    props.nomination.clock,
    game.players.flatMap(({ handUp, position }) => (handUp ? [position] : [])),
    game.serverNow,
  ),
);
const canVote = computed(() => {
  const seat = own.value;
  return (
    props.nomination.status === "voting" &&
    seat !== undefined &&
    !isLocked(props.nomination.clock, seat.position, game.serverNow) &&
    (props.nomination.kind === "exile" || !seat.dead || !seat.ghostVoteUsed)
  );
});

const turn = (position: number) => ({
  transform: `rotate(${Math.round((360 * position) / props.nomination.clock.seats)}deg)`,
  transitionDuration: `${props.nomination.clock.speed - 100}ms`,
});

async function setSpeed(delta: number) {
  const voteSpeedMs = props.nomination.clock.speed + delta;
  if (voteSpeedMs >= 500) await game.update({ voteSpeedMs });
}

async function togglePause() {
  if (!started.value) return;
  const id = props.nomination.id;
  await (props.nomination.clock.pausedAt === null
    ? game.pauseClock({ id })
    : game.resumeClock({ id }));
}

async function vote(seat: Player, handUp: boolean) {
  if (seat.handUp === handUp) return;
  await game.vote({
    nominationId: props.nomination.id,
    seatId: seat.id,
    handUp,
  });
}
</script>

<style lang="scss" scoped>
@use "../vars.scss" as *;

#vote {
  position: absolute;
  width: 20%;
  z-index: 30;
  display: flex;
  align-items: center;
  align-content: center;
  justify-content: center;
  background: url("../assets/demon-head.png") center center no-repeat;
  background-size: auto 75%;
  text-align: center;
  text-shadow:
    0 1px 2px #000000,
    0 -1px 2px #000000,
    1px 0 2px #000000,
    -1px 0 2px #000000;

  .mark .button {
    font-size: 75%;
    margin: 0;
  }

  &:after {
    content: " ";
    padding-bottom: 100%;
    display: block;
  }

  em {
    color: $demon;
    font-style: normal;
    font-weight: bold;
    &.blue {
      color: $townsfolk;
    }
  }

  svg {
    cursor: pointer;
    &:hover path {
      fill: url(#demon);
      stroke-width: 30px;
      stroke: white;
    }
  }
}

@keyframes arrow-cw {
  0% {
    opacity: 0;
    transform: rotate(-180deg);
  }
  100% {
    opacity: 1;
    transform: rotate(0deg);
  }
}

@keyframes arrow-ccw {
  0% {
    opacity: 0;
    transform: rotate(180deg);
  }
  100% {
    opacity: 1;
    transform: rotate(0deg);
  }
}

.arrows {
  position: absolute;
  display: flex;
  height: 150%;
  width: 25%;
  pointer-events: none;
  span {
    position: absolute;
    width: 100%;
    height: 100%;
    transition: transform 2.9s ease-in-out;
  }
  span:before {
    content: " ";
    width: 100%;
    height: 100%;
    display: block;
    background-size: auto 100%;
    background-repeat: no-repeat;
    background-position: center center;
    position: absolute;
    filter: drop-shadow(0px 0px 3px #000);
  }
  .nominator:before {
    background-image: url("../assets/clock-small.png");
    animation: arrow-ccw 1s ease-out;
  }
  .nominee:before {
    background-image: url("../assets/clock-big.png");
    animation: arrow-cw 1s ease-out;
  }
}

@keyframes countdown {
  0% {
    transform: scale(1.5);
    opacity: 0;
    filter: blur(20px);
  }
  10% {
    opacity: 1;
  }
  50% {
    transform: scale(1);
    filter: blur(0);
  }
  90% {
    color: $townsfolk;
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}

@keyframes countdown-go {
  0% {
    transform: scale(1.5);
    opacity: 0;
    filter: blur(20px);
  }
  10% {
    opacity: 1;
  }
  50% {
    transform: scale(1);
    filter: blur(0);
  }
  90% {
    color: $demon;
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}

.countdown {
  display: flex;
  position: absolute;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  audio {
    height: 0;
    width: 0;
    visibility: hidden;
  }
  span {
    position: absolute;
    font-size: 8em;
    font-weight: bold;
    opacity: 0;
  }
  span:nth-child(1) {
    animation: countdown 1100ms normal forwards;
  }
  span:nth-child(2) {
    animation: countdown 1100ms normal forwards 1000ms;
  }
  span:nth-child(3) {
    animation: countdown 1100ms normal forwards 2000ms;
  }
  span:nth-child(4) {
    animation: countdown-go 1100ms normal forwards 3000ms;
  }
}
</style>
