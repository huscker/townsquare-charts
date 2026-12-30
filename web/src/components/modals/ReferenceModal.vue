<template>
  <Modal
    v-if="ui.modal === 'reference' && game.roles.size"
    class="characters"
    @close="ui.toggleModal('reference')"
  >
    <font-awesome-icon
      icon="cloud-moon"
      class="toggle"
      :title="t('modals.reference.showNightOrder')"
      @click="ui.toggleModal('nightOrder')"
    />
    <h3>
      {{ t("modals.reference.title") }}
      <font-awesome-icon icon="address-card" />
      {{ game.edition.name || t("modals.reference.customScript") }}
    </h3>
    <div
      v-for="(teamRoles, team) in rolesGrouped"
      :key="team"
      :class="['team', team]"
    >
      <aside>
        <h4>{{ t("teams." + team) }}</h4>
      </aside>
      <ul>
        <li v-for="role in teamRoles" :key="role.id" :class="[team]">
          <span
            class="icon"
            :style="{ backgroundImage: `url(${ui.icon(role)})` }"
          ></span>
          <div class="role">
            <span v-if="Object.keys(playersByRole).length" class="player">{{
              playersByRole[role.id]?.join(", ")
            }}</span>
            <span class="name">{{ game.localize(role, "name") }}</span>
            <span class="ability">{{ game.localize(role, "ability") }}</span>
          </div>
        </li>
        <li :class="[team]"></li>
        <li :class="[team]"></li>
      </ul>
    </div>

    <div v-if="game.jinxed.length" class="team jinxed">
      <aside>
        <h4>{{ t("modals.reference.jinxed") }}</h4>
      </aside>
      <ul>
        <li v-for="(jinx, index) in game.jinxed" :key="index">
          <span
            class="icon"
            :style="{ backgroundImage: `url(${ui.icon(jinx.first)})` }"
          ></span>
          <span
            class="icon"
            :style="{ backgroundImage: `url(${ui.icon(jinx.second)})` }"
          ></span>
          <div class="role">
            <span class="name"
              >{{ game.localize(jinx.first, "name") }} &
              {{ game.localize(jinx.second, "name") }}</span
            >
            <span class="ability">{{ jinx.reason }}</span>
          </div>
        </li>
        <li></li>
        <li></li>
      </ul>
    </div>
  </Modal>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useGameStore } from "../../stores/game.ts";
import { useUiStore } from "../../stores/ui.ts";
import Modal from "./Modal.vue";

const ui = useUiStore();
const game = useGameStore();
const { t } = useI18n();

const rolesGrouped = computed(() =>
  Object.groupBy(
    [...game.roles.values()].filter(({ team }) => team !== "traveler"),
    ({ team }) => team,
  ),
);

const playersByRole = computed(() => {
  const players: Partial<Record<string, string[]>> = {};
  for (const { name, role } of game.players) {
    if (role && role.team !== "traveler") {
      (players[role.id] ??= []).push(name);
    }
  }
  return players;
});
</script>

<style lang="scss" scoped>
@use "../../vars.scss" as *;

.toggle {
  position: absolute;
  left: 20px;
  top: 15px;
  cursor: pointer;
  &:hover {
    color: red;
  }
}

h3 {
  margin: 0 40px;
  svg {
    vertical-align: middle;
  }
}

.townsfolk {
  .name {
    color: $townsfolk;
  }
  aside {
    background: linear-gradient(-90deg, $townsfolk, transparent);
  }
}
.outsider {
  .name {
    color: $outsider;
  }
  aside {
    background: linear-gradient(-90deg, $outsider, transparent);
  }
}
.minion {
  .name {
    color: $minion;
  }
  aside {
    background: linear-gradient(-90deg, $minion, transparent);
  }
}
.demon {
  .name {
    color: $demon;
  }
  aside {
    background: linear-gradient(-90deg, $demon, transparent);
  }
}

.jinxed {
  .name {
    color: $fabled;
  }
  aside {
    background: linear-gradient(-90deg, $fabled, transparent);
  }
}

.team {
  display: flex;
  align-items: stretch;
  width: 100%;
  &:not(:last-child):after {
    content: " ";
    display: block;
    width: 25%;
    height: 1px;
    background: linear-gradient(90deg, #ffffffaa, transparent);
    position: absolute;
    left: 0;
    bottom: 0;
  }
  aside {
    width: 30px;
    display: flex;
    flex-grow: 0;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    align-content: center;
    overflow: hidden;
    text-shadow: 0 0 4px black;
  }

  h4 {
    text-transform: uppercase;
    text-align: center;
    transform: rotate(90deg);
    transform-origin: center;
    font-size: 80%;
  }

  &.jinxed {
    .icon {
      margin: 0 -5px;
    }
  }
}

ul {
  flex-grow: 1;
  display: flex;
  padding: 5px 0;

  li {
    display: flex;
    align-items: center;
    flex-grow: 1;
    width: 420px;
    .icon {
      width: 8vh;
      background-size: cover;
      background-position: 0 -5px;
      flex-shrink: 0;
      flex-grow: 0;
      &:after {
        content: " ";
        display: block;
        padding-top: 75%;
      }
    }
    .role {
      line-height: 80%;
      flex-grow: 1;
    }
    .name {
      font-weight: bold;
      font-size: 75%;
      display: block;
    }
    .player {
      color: #888;
      float: right;
      font-size: 60%;
    }
    .ability {
      font-size: 70%;
    }
  }
}

@media screen and (max-width: 1199.98px) {
  .modal {
    max-width: 60%;
  }
  ul {
    li {
      .icon {
        width: 6vh;
      }
      .role {
        line-height: 100%;
      }
      .name {
        font-size: 100%;
      }
      .player {
        font-size: 100%;
      }
      .ability {
        font-size: 90%;
      }
    }
  }
}

@media screen and (max-width: 991.98px) {
  .characters .modal.maximized ul li .icon {
    width: 5.1vh;
  }
}

#townsquare.public ~ .characters .modal .player {
  display: none;
}
</style>
