<template>
  <div id="controls">
    <span
      v-if="game.code"
      class="session"
      :class="{
        spectator: !game.isStoryteller,
        reconnecting: game.isReconnecting,
      }"
      :title="t('menu.tooltips.sessionPlayers', game.view?.otherPlayers ?? 0)"
      @click="openSession"
    >
      <font-awesome-icon icon="tower-broadcast" />
      {{ game.view?.otherPlayers }}
    </span>
    <div class="menu" :class="{ open: ui.isMenuOpen }">
      <font-awesome-icon
        icon="gear"
        :title="t('intro.menu')"
        @click="ui.isMenuOpen = !ui.isMenuOpen"
      />
      <ul>
        <li class="tabs" :class="tab">
          <font-awesome-icon
            icon="book-open"
            :title="t('menu.grimoire.title')"
            @click="tab = 'grimoire'"
          />
          <font-awesome-icon
            icon="tower-broadcast"
            :title="t('menu.session.title')"
            @click="tab = 'session'"
          />
          <font-awesome-icon
            v-if="game.isStoryteller"
            icon="users"
            :title="t('menu.players.title')"
            @click="tab = 'players'"
          />
          <font-awesome-icon
            icon="masks-theater"
            :title="t('menu.characters.title')"
            @click="tab = 'characters'"
          />
          <font-awesome-icon
            icon="question"
            :title="t('menu.help.title')"
            @click="tab = 'help'"
          />
        </li>

        <template v-if="tab === 'grimoire'">
          <li class="headline">{{ t("menu.grimoire.title") }}</li>
          <li v-if="game.players.length" @click="ui.isPublic = !ui.isPublic">
            {{
              ui.isPublic ? t("menu.grimoire.show") : t("menu.grimoire.hide")
            }}
            <em>[G]</em>
          </li>
          <li
            v-if="game.players.length"
            @click="ui.isNightOrder = !ui.isNightOrder"
          >
            {{ t("menu.grimoire.nightOrder") }}
            <em>
              <font-awesome-icon
                :icon="['fas', ui.isNightOrder ? 'square-check' : 'square']"
              />
            </em>
          </li>
          <li v-if="game.players.length">
            {{ t("menu.grimoire.zoom") }}
            <em>
              <font-awesome-icon
                icon="magnifying-glass-minus"
                @click="ui.zoom--"
              />
              {{ Math.round(100 + ui.zoom * 10) }}%
              <font-awesome-icon
                icon="magnifying-glass-plus"
                @click="ui.zoom++"
              />
            </em>
          </li>
          <li @click="setBackground">
            {{ t("menu.grimoire.backgroundImage") }}
            <em><font-awesome-icon icon="image" /></em>
          </li>
          <li v-if="!game.edition.isOfficial" @click="imageOptIn">
            <small>{{ t("menu.grimoire.showCustomImages") }}</small>
            <em
              ><font-awesome-icon
                :icon="['fas', ui.isImageOptIn ? 'square-check' : 'square']"
            /></em>
          </li>
          <li @click="ui.isStatic = !ui.isStatic">
            {{ t("menu.grimoire.disableAnimations") }}
            <em
              ><font-awesome-icon
                :icon="['fas', ui.isStatic ? 'square-check' : 'square']"
            /></em>
          </li>
          <li @click="ui.isMuted = !ui.isMuted">
            {{ t("menu.grimoire.muteSounds") }}
            <em
              ><font-awesome-icon
                :icon="['fas', ui.isMuted ? 'volume-xmark' : 'volume-high']"
            /></em>
          </li>
          <li>
            {{ t("menu.grimoire.language") }}
            <em>
              <span
                :style="{
                  fontWeight: ui.language === 'en' ? 'bold' : 'normal',
                  cursor: 'pointer',
                }"
                @click="ui.language = 'en'"
                >EN</span
              >
              /
              <span
                :style="{
                  fontWeight: ui.language === 'ru' ? 'bold' : 'normal',
                  cursor: 'pointer',
                }"
                @click="ui.language = 'ru'"
                >RU</span
              >
            </em>
          </li>
        </template>

        <template v-if="tab === 'session'">
          <li v-if="game.code" class="headline">
            {{
              game.isStoryteller
                ? t("menu.session.hosting")
                : t("menu.session.playing")
            }}
          </li>
          <li v-else class="headline">{{ t("menu.session.title") }}</li>
          <template v-if="!game.code">
            <li @click="hostSession">
              {{ t("menu.session.hostST") }}<em>[H]</em>
            </li>
            <li @click="joinSession">
              {{ t("menu.session.joinPlayer") }}<em>[J]</em>
            </li>
          </template>
          <template v-else>
            <li @click="copy(link())">
              {{ t("menu.session.copyPlayerLink") }}
              <em><font-awesome-icon icon="copy" /></em>
            </li>
            <template v-if="game.isStoryteller">
              <li @click="copy(link(`?storyteller=${playerId}`))">
                {{ t("menu.session.copyStorytellerLink") }}
                <em><font-awesome-icon icon="copy" /></em>
              </li>
              <li @click="distributeRoles">
                {{ t("menu.session.sendCharacters") }}
                <em><font-awesome-icon icon="masks-theater" /></em>
              </li>
              <li v-if="game.view?.phase === 'setup'" @click="startGame">
                {{ t("menu.session.startGame") }}
                <em><font-awesome-icon icon="moon" /></em>
              </li>
              <template v-if="isRunning">
                <li @click="switchPhase">
                  {{
                    game.view?.phase === "night"
                      ? t("menu.session.switchToDay")
                      : t("menu.session.switchToNight")
                  }}
                  <em>[S]</em>
                </li>
                <li
                  v-for="winner in ['good', 'evil'] as const"
                  :key="winner"
                  @click="endGame(winner)"
                >
                  {{
                    t("menu.session.endGame", {
                      winner: t(`townInfo.wins.${winner}`),
                    })
                  }}
                  <em><font-awesome-icon icon="trophy" /></em>
                </li>
              </template>
              <li
                v-if="game.view?.phase === 'ended' && !game.view.revealed"
                @click="reveal"
              >
                {{ t("menu.session.reveal") }}
                <em><font-awesome-icon icon="eye" /></em>
              </li>
              <li @click="newGame">
                {{ t("menu.session.newGame") }}
                <em><font-awesome-icon icon="arrow-rotate-left" /></em>
              </li>
              <li
                @click="
                  game.update({
                    voteHistoryVisible: !game.view?.voteHistoryVisible,
                  })
                "
              >
                {{ t("menu.session.allowVoteHistory") }}
                <em>
                  <font-awesome-icon
                    :icon="[
                      'fas',
                      game.view?.voteHistoryVisible ? 'square-check' : 'square',
                    ]"
                  />
                </em>
              </li>
              <li @click="clearVoteHistory">
                {{ t("menu.session.clearVoteHistory") }}
                <em><font-awesome-icon icon="trash-can" /></em>
              </li>
            </template>
            <li
              v-if="game.isVoteHistoryVisible"
              @click="ui.toggleModal('voteHistory')"
            >
              {{ t("modals.voteHistory.title") }}<em>[V]</em>
            </li>
            <li
              v-if="game.view?.audience === 'player'"
              @click="ui.toggleModal('info')"
            >
              {{ t("modals.info.mine") }}
              <em><font-awesome-icon icon="envelope" /></em>
            </li>
            <li @click="leaveSession">
              {{ t("menu.session.leaveSession") }}
              <em>{{ game.code }}</em>
            </li>
          </template>
        </template>

        <template v-if="tab === 'players' && game.isStoryteller">
          <li class="headline">{{ t("menu.players.title") }}</li>
          <li v-if="game.players.length < maxSeats" @click="addPlayer">
            {{ t("menu.players.add") }}<em>[A]</em>
          </li>
          <li v-if="game.players.length > 2" @click="randomizeSeatings">
            {{ t("menu.players.randomize") }}
            <em><font-awesome-icon icon="dice" /></em>
          </li>
          <li v-if="game.players.length" @click="clearPlayers">
            {{ t("menu.players.removeAll") }}
            <em><font-awesome-icon icon="trash-can" /></em>
          </li>
        </template>

        <template v-if="tab === 'characters'">
          <li class="headline">{{ t("menu.characters.title") }}</li>
          <template v-if="game.isStoryteller">
            <li @click="ui.toggleModal('edition')">
              {{ t("menu.characters.selectEdition") }}
              <em>[E]</em>
            </li>
            <li v-if="game.players.length > 4" @click="ui.toggleModal('roles')">
              {{ t("menu.characters.chooseAssign") }}
              <em>[C]</em>
            </li>
            <li @click="ui.toggleModal('fabled')">
              {{ t("menu.characters.addFabled") }}
              <em><font-awesome-icon icon="dragon" /></em>
            </li>
          </template>
          <li
            v-if="game.players.length && game.view?.audience !== 'spectator'"
            @click="clearRoles"
          >
            {{ t("menu.characters.removeAll") }}
            <em><font-awesome-icon icon="trash-can" /></em>
          </li>
        </template>

        <template v-if="tab === 'help'">
          <li class="headline">{{ t("menu.help.title") }}</li>
          <li @click="ui.toggleModal('reference')">
            {{ t("menu.help.referenceSheet") }}
            <em>[R]</em>
          </li>
          <li @click="ui.toggleModal('nightOrder')">
            {{ t("menu.help.nightOrderSheet") }}
            <em>[N]</em>
          </li>
          <li @click="ui.toggleModal('gameState')">
            {{ t("menu.help.gameStateJson") }}
            <em><font-awesome-icon icon="file-code" /></em>
          </li>
          <li>
            <a href="https://discord.gg/Gd7ybwWbFk" target="_blank">
              {{ t("menu.help.joinDiscord") }}
            </a>
            <em>
              <a href="https://discord.gg/Gd7ybwWbFk" target="_blank">
                <font-awesome-icon :icon="['fab', 'discord']" />
              </a>
            </em>
          </li>
          <li>
            <a href="https://github.com/bra1n/townsquare" target="_blank">
              {{ t("menu.help.sourceCode") }}
            </a>
            <em>
              <a href="https://github.com/bra1n/townsquare" target="_blank">
                <font-awesome-icon :icon="['fab', 'github']" />
              </a>
            </em>
          </li>
        </template>
      </ul>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useClipboard } from "@vueuse/core";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { maxSeats } from "../../../server/src/data.ts";
import { useGameStore } from "../stores/game.ts";
import { useUiStore } from "../stores/ui.ts";
import { playerId } from "../trpc.ts";

const ui = useUiStore();
const game = useGameStore();
const { t } = useI18n();
const { copy } = useClipboard();
const tab = ref("grimoire");
const isRunning = computed(
  () => game.view?.phase === "night" || game.view?.phase === "day",
);

const link = (query = "") =>
  `${location.origin}${location.pathname}${query}#${game.code}`;

function setBackground() {
  const background = prompt(t("menu.prompts.backgroundUrl"));
  if (background !== null) ui.background = background;
}

async function hostSession() {
  if (game.code) return;
  await game.host();
  await copy(link());
}

const confirmed =
  (key: string, action: () => Promise<unknown>, named = {}) =>
  async () => {
    if (confirm(t(key, named))) await action();
  };

const distributeRoles = confirmed("menu.confirms.distributeRoles", () =>
  game.sendCharacters({}),
);
const startGame = confirmed("menu.confirms.startGame", () =>
  game.startGame({}),
);
const reveal = confirmed("menu.confirms.reveal", () => game.reveal({}));
const newGame = confirmed("menu.confirms.newGame", () => game.newGame({}));
const clearVoteHistory = confirmed("menu.confirms.clearVoteHistory", () =>
  game.clearHistory({}),
);
const randomizeSeatings = confirmed("menu.confirms.randomizeSeats", () =>
  game.randomize({}),
);
const clearPlayers = confirmed("menu.confirms.removePlayers", () =>
  game.removeAll({}),
);
const clearRoles = confirmed("menu.confirms.removeRoles", () =>
  game.clearRoles(),
);

const endGame = (winner: "good" | "evil") =>
  confirmed("menu.confirms.endGame", () => game.end({ winner }), {
    winner: t(`townInfo.wins.${winner}`),
  })();

async function switchPhase() {
  if (game.isStoryteller && isRunning.value) await game.nextPhase({});
}

function imageOptIn() {
  if (ui.isImageOptIn || confirm(t("menu.confirms.customImages"))) {
    ui.isImageOptIn = !ui.isImageOptIn;
  }
}

function joinSession() {
  if (game.code) return leaveSession();
  const input = prompt(t("menu.prompts.joinSession"));
  const code = input?.match(/^https?:\/\//i)
    ? new URL(input).hash.slice(1)
    : input;
  if (code) game.join(code);
}

function openSession() {
  tab.value = "session";
  ui.isMenuOpen = true;
}

function leaveSession() {
  if (confirm(t("menu.confirms.leaveSession"))) game.leave();
}

async function addPlayer() {
  if (!game.isStoryteller || game.players.length >= maxSeats) return;
  const name = prompt(t("menu.prompts.playerName"));
  if (name) await game.addSeat({ name });
}

defineExpose({ addPlayer, hostSession, joinSession, switchPhase });
</script>

<style scoped lang="scss">
@use "../vars.scss" as *;

@keyframes greenToWhite {
  from {
    color: green;
  }
  to {
    color: white;
  }
}

#controls {
  position: absolute;
  right: 3px;
  top: 3px;
  text-align: right;
  padding-right: 50px;
  z-index: 75;

  svg {
    filter: drop-shadow(0 0 5px rgba(0, 0, 0, 1));
    &.success {
      animation: greenToWhite 1s normal forwards;
      animation-iteration-count: 1;
    }
  }

  > span {
    display: inline-block;
    cursor: pointer;
    z-index: 5;
    margin-top: 7px;
    margin-left: 10px;
  }

  span.session {
    color: $demon;
    &.spectator {
      color: $townsfolk;
    }
    &.reconnecting {
      animation: blink 1s infinite;
    }
  }
}

@keyframes blink {
  50% {
    opacity: 0.5;
    color: gray;
  }
}

.menu {
  width: 220px;
  transform-origin: 200px 22px;
  transition: transform 500ms cubic-bezier(0.68, -0.55, 0.27, 1.55);
  transform: rotate(-90deg);
  position: absolute;
  right: 0;
  top: 0;

  &.open {
    transform: rotate(0deg);
  }

  > ul {
    visibility: hidden;
    transition: visibility 0s 500ms;
  }

  &.open > ul {
    visibility: visible;
    transition-delay: 0s;
  }

  > svg {
    cursor: pointer;
    background: rgba(0, 0, 0, 0.5);
    border: 3px solid black;
    width: 40px;
    height: 50px;
    margin-bottom: -8px;
    border-bottom: 0;
    border-radius: 10px 10px 0 0;
    padding: 5px 5px 15px;
  }

  a {
    color: white;
    text-decoration: none;
    &:hover {
      color: red;
    }
  }

  ul {
    display: flex;
    list-style-type: none;
    padding: 0;
    margin: 0;
    flex-direction: column;
    max-height: calc(100dvh - 85px);
    overflow-x: hidden;
    overflow-y: auto;
    box-shadow: 0 0 10px black;
    border: 3px solid black;
    border-radius: 10px 0 10px 10px;

    li {
      flex-shrink: 0;
      padding: 2px 5px;
      color: white;
      text-align: left;
      background: rgba(0, 0, 0, 0.7);
      display: flex;
      align-items: center;
      justify-content: space-between;
      min-height: 30px;

      &.tabs {
        display: flex;
        padding: 0;
        svg {
          flex-grow: 1;
          flex-shrink: 0;
          height: 35px;
          border-bottom: 3px solid black;
          border-right: 3px solid black;
          padding: 5px 0;
          cursor: pointer;
          transition: color 250ms;
          &:hover {
            color: red;
          }
          &:last-child {
            border-right: 0;
          }
        }
        &.grimoire .fa-book-open,
        &.players .fa-users,
        &.characters .fa-masks-theater,
        &.session .fa-tower-broadcast,
        &.help .fa-question {
          background: linear-gradient(
            to bottom,
            $townsfolk 0%,
            rgba(0, 0, 0, 0.5) 100%
          );
        }
      }

      &:not(.headline):not(.tabs):hover {
        cursor: pointer;
        color: red;
      }

      em {
        flex-grow: 0;
        font-style: normal;
        margin-left: 10px;
        font-size: 80%;
      }
    }

    .headline {
      font-family: PiratesBay, sans-serif;
      letter-spacing: 1px;
      padding: 0 10px;
      text-align: center;
      justify-content: center;
      background: linear-gradient(
        to right,
        $townsfolk 0%,
        rgba(0, 0, 0, 0.5) 20%,
        rgba(0, 0, 0, 0.5) 80%,
        $demon 100%
      );
    }
  }
}
</style>
