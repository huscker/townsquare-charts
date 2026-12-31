<template>
  <ul class="info">
    <li
      class="edition"
      :class="['edition-' + game.edition.id]"
      :title="game.edition.name ?? t('modals.edition.customScript')"
      :style="{
        backgroundImage: `url(${
          game.edition.logo && ui.isImageOptIn
            ? game.edition.logo
            : editionLogos[game.edition.id]
        })`,
      }"
    ></li>
    <li v-if="game.players.length - teams.traveler < 5">
      {{ t("townInfo.addMorePlayers") }}
    </li>
    <li>
      <span v-if="!game.edition.isOfficial" class="meta">
        {{ game.edition.name }}
        {{
          game.edition.author
            ? t("townInfo.by", { author: game.edition.author })
            : ""
        }}
      </span>
      <span>
        {{ game.players.length }}
        <font-awesome-icon
          class="players"
          icon="users"
          :title="t('townInfo.players')"
        />
      </span>
      <span>
        {{ teams.alive }}
        <font-awesome-icon
          class="alive"
          icon="heart-pulse"
          :title="t('townInfo.alive')"
        />
      </span>
      <span>
        {{ teams.votes }}
        <font-awesome-icon
          class="votes"
          icon="check-to-slot"
          :title="t('townInfo.votes')"
        />
      </span>
    </li>
    <li v-if="game.players.length - teams.traveler >= 5">
      <span>
        {{ teams.townsfolk }}
        <font-awesome-icon
          class="townsfolk"
          icon="user-group"
          :title="t('teams.townsfolk')"
        />
      </span>
      <span>
        {{ teams.outsider }}
        <font-awesome-icon
          class="outsider"
          :icon="teams.outsider > 1 ? 'user-group' : 'user'"
          :title="t('teams.outsider')"
        />
      </span>
      <span>
        {{ teams.minion }}
        <font-awesome-icon
          class="minion"
          :icon="teams.minion > 1 ? 'user-group' : 'user'"
          :title="t('teams.minion')"
        />
      </span>
      <span>
        {{ teams.demon }}
        <font-awesome-icon
          class="demon"
          :icon="teams.demon > 1 ? 'user-group' : 'user'"
          :title="t('teams.demon')"
        />
      </span>
      <span v-if="teams.traveler">
        {{ teams.traveler }}
        <font-awesome-icon
          class="traveler"
          :icon="teams.traveler > 1 ? 'user-group' : 'user'"
          :title="t('teams.traveler')"
        />
      </span>
    </li>
    <li v-if="game.view?.winner">
      <span>
        <font-awesome-icon icon="trophy" />
        {{ t(`townInfo.wins.${game.view.winner}`) }}
      </span>
    </li>
    <li v-else-if="game.view?.phase === 'night' || game.view?.phase === 'day'">
      <span>
        <font-awesome-icon
          :icon="game.view.phase === 'night' ? 'cloud-moon' : 'sun'"
        />
        {{ t(`townInfo.${game.view.phase}`, { day: game.view.day }) }}
      </span>
    </li>
    <li v-if="canNominate" class="nominate">
      <div class="button" @click="emit('nominate')">
        <font-awesome-icon icon="hand-point-right" />
        {{ t("townInfo.nominate") }}
      </div>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import gameJson from "../../../data/game.json";
import { editionLogos } from "../assets.ts";
import { useGameStore } from "../stores/game.ts";
import { useUiStore } from "../stores/ui.ts";

const emit = defineEmits<{ nominate: [] }>();
const ui = useUiStore();
const game = useGameStore();
const { t } = useI18n();
const canNominate = computed(
  () =>
    game.view?.phase === "day" &&
    game.players.some(({ you, dead }) => you && !dead),
);

const teams = computed(() => {
  const alive = game.players.filter(({ dead }) => !dead).length;
  return {
    ...gameJson[game.nonTravelers - 5],
    traveler: game.players.length - game.nonTravelers,
    alive,
    votes:
      alive +
      game.players.filter(({ dead, ghostVoteUsed }) => dead && !ghostVoteUsed)
        .length,
  };
});
</script>

<style lang="scss" scoped>
@use "../vars.scss" as *;

.info {
  position: absolute;
  display: flex;
  width: 20%;
  height: 20%;
  padding: 50px 0 0;
  align-items: center;
  align-content: center;
  justify-content: center;
  flex-wrap: wrap;
  background: url("../assets/demon-head.png") center center no-repeat;
  background-size: auto 100%;

  li {
    font-weight: bold;
    width: 100%;
    filter: drop-shadow(0 0 2px rgba(0, 0, 0, 0.7));
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    text-shadow:
      0 2px 1px black,
      0 -2px 1px black,
      2px 0 1px black,
      -2px 0 1px black;

    span {
      white-space: nowrap;
    }

    &.nominate {
      position: relative;
      z-index: 30;
    }

    .meta {
      text-align: center;
      flex-basis: 100%;
      font-family: PiratesBay, sans-serif;
      font-weight: normal;
    }

    svg {
      margin-right: 10px;
    }

    .players {
      color: #00f700;
    }
    .alive {
      color: #ff4a50;
    }
    .votes {
      color: #fff;
    }
    .townsfolk {
      color: $townsfolk;
    }
    .outsider {
      color: $outsider;
    }
    .minion {
      color: $minion;
    }
    .demon {
      color: $demon;
    }
    .traveler {
      color: $traveler;
    }
  }

  li.edition {
    width: 220px;
    height: 200px;
    max-width: 100%;
    max-height: 100%;
    background-position: 0 center;
    background-repeat: no-repeat;
    background-size: 100% auto;
    position: absolute;
    top: -25%;
  }
}
</style>
