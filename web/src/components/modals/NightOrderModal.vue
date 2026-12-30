<template>
  <Modal
    v-if="ui.modal === 'nightOrder' && game.roles.size"
    class="night-reference"
    @close="ui.toggleModal('nightOrder')"
  >
    <font-awesome-icon
      icon="address-card"
      class="toggle"
      :title="t('modals.nightOrder.showReference')"
      @click="ui.toggleModal('reference')"
    />
    <h3>
      {{ t("modals.nightOrder.title") }}
      <font-awesome-icon icon="cloud-moon" />
      {{ game.edition.name || t("modals.nightOrder.customScript") }}
    </h3>
    <div class="night">
      <ul v-for="night in nights" :key="night.name" :class="night.name">
        <li class="headline">{{ night.title }}</li>
        <li v-for="role in night.roles" :key="role.name" :class="[role.team]">
          <span class="name">
            {{ game.localize(role, "name") }}
            <span v-if="role.players.length" class="player">
              <br />
              <small
                v-for="(player, index) in role.players"
                :key="index"
                :class="{ dead: player.dead }"
                >{{
                  player.name + (role.players.length > index + 1 ? "," : "")
                }}</small
              >
            </span>
          </span>
          <span
            class="icon"
            :style="{ backgroundImage: `url(${ui.icon(role)})` }"
          ></span>
          <span v-if="role.reminder" class="reminder">
            {{ role.reminder }}
          </span>
        </li>
      </ul>
    </div>
  </Modal>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { type Player, type Role, useGameStore } from "../../stores/game.ts";
import { useUiStore } from "../../stores/ui.ts";
import Modal from "./Modal.vue";

type Night = "firstNight" | "otherNight";

const ui = useUiStore();
const game = useGameStore();
const { t } = useI18n();

const playersWith = (matches: (role: Role) => boolean) =>
  game.players.filter(({ role }) => role && matches(role));

function info(team: "minion" | "demon", firstNight: number) {
  return {
    id: "evil",
    team,
    firstNight,
    name: t(`modals.nightOrder.${team}Info`),
    firstNightReminder: t(`modals.nightOrder.${team}InfoText`),
    ability: "",
    reminders: [],
    players: playersWith((role) => role.team === team),
  };
}

function byNight(night: Night, extra: (Role & { players: Player[] })[]) {
  return [
    ...extra,
    ...[...game.roles.values()]
      .map((role) => ({
        ...role,
        players: playersWith(({ id }) => id === role.id),
      }))
      .filter(
        (role) =>
          role[night] && (role.team !== "traveler" || role.players.length),
      ),
    ...game.fabled
      .filter((role) => role[night])
      .map((role) => ({ ...role, players: [] })),
  ]
    .toSorted((a, b) => (a[night] ?? 0) - (b[night] ?? 0))
    .map((role) => ({ ...role, reminder: role[`${night}Reminder` as const] }));
}

const nights = computed(() => [
  {
    name: "first",
    title: t("modals.nightOrder.firstNight"),
    roles: byNight(
      "firstNight",
      game.players.length > 6 ? [info("minion", 5), info("demon", 8)] : [],
    ),
  },
  {
    name: "other",
    title: t("modals.nightOrder.otherNights"),
    roles: byNight("otherNight", []),
  },
]);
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

h4 {
  text-transform: capitalize;
  display: flex;
  align-items: center;
  height: 20px;
  &:before,
  &:after {
    content: " ";
    width: 100%;
    height: 1px;
    border-radius: 2px;
  }
  &:before {
    margin-right: 15px;
  }
  &:after {
    margin-left: 15px;
  }
}

.fabled {
  .name {
    background: linear-gradient(90deg, $fabled, transparent 35%);
    .night .other & {
      background: linear-gradient(-90deg, $fabled, transparent 35%);
    }
  }
}
.townsfolk {
  .name {
    background: linear-gradient(90deg, $townsfolk, transparent 35%);
    .night .other & {
      background: linear-gradient(-90deg, $townsfolk, transparent 35%);
    }
  }
}
.outsider {
  .name {
    background: linear-gradient(90deg, $outsider, transparent 35%);
    .night .other & {
      background: linear-gradient(-90deg, $outsider, transparent 35%);
    }
  }
}
.minion {
  .name {
    background: linear-gradient(90deg, $minion, transparent 35%);
    .night .other & {
      background: linear-gradient(-90deg, $minion, transparent 35%);
    }
  }
}
.demon {
  .name {
    background: linear-gradient(90deg, $demon, transparent 35%);
    .night .other & {
      background: linear-gradient(-90deg, $demon, transparent 35%);
    }
  }
}
ul {
  li {
    display: flex;
    width: 100%;
    margin-bottom: 3px;
    .icon {
      width: 6vh;
      background-size: cover;
      background-position: 0 0;
      flex-grow: 0;
      flex-shrink: 0;
      text-align: center;
      margin: 0 2px;
      &:after {
        content: " ";
        display: block;
        padding-top: 66%;
      }
    }
    .name {
      flex-grow: 0;
      flex-shrink: 0;
      width: 15%;
      text-align: right;
      font-size: 110%;
      padding: 5px;
      border-left: 1px solid rgba(255, 255, 255, 0.4);
      border-right: 1px solid rgba(255, 255, 255, 0.4);
      small {
        color: #888;
        margin-right: 5px;
        &.dead {
          text-decoration: line-through;
        }
      }
    }
    .reminder {
      position: fixed;
      padding: 5px 10px;
      left: 50%;
      bottom: 10%;
      width: 500px;
      z-index: 25;
      background: rgba(0, 0, 0, 0.75);
      border-radius: 10px;
      border: 3px solid black;
      filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.5));
      text-align: left;
      pointer-events: none;
      opacity: 0;
      transition: opacity 200ms ease-in-out;
      margin-left: -250px;
    }
    &:hover .reminder {
      opacity: 1;
    }
  }
  &.legend {
    font-weight: bold;
    height: 20px;
    margin-top: 10px;
    li span {
      background: none;
      height: auto;
      font-family: inherit;
      font-size: inherit;
    }
    .icon:after {
      padding-top: 0;
    }
  }
}

.night {
  display: flex;
  align-items: flex-start;
  justify-content: center;
  > *:first-child {
    margin-right: 2vh;
  }
  > * {
    flex-grow: 0;
    flex-wrap: nowrap;
    flex-direction: column;
  }
  .headline {
    display: block;
    font-weight: bold;
    border-bottom: 1px solid rgba(255, 255, 255, 0.4);
    padding: 5px 10px;
    border-radius: 0;
    text-align: center;
  }
  .name {
    flex-grow: 1;
  }
  .first {
    .name {
      border-left: 0;
    }
  }
  .other {
    li .name {
      text-align: left;
      border-right: 0;
    }
    li .icon {
      order: -1;
    }
  }
}

#townsquare.public ~ .night-reference .modal .player {
  display: none;
}
</style>
