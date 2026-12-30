<template>
  <Modal
    v-if="ui.modal === 'roles' && game.nonTravelers >= 5"
    class="roles"
    @close="ui.toggleModal('roles')"
  >
    <h3>{{ t("modals.roles.selectCharacters", game.nonTravelers) }}</h3>
    <ul v-for="(teamRoles, team) in roleSelection" :key="team" class="tokens">
      <li class="count" :class="[team]">
        {{ teamRoles?.reduce((sum, { id }) => sum + selected[id], 0) }} /
        {{ compositions[game.nonTravelers - 5][team] }}
      </li>
      <li
        v-for="role in teamRoles"
        :key="role.id"
        :class="[role.team, selected[role.id] ? 'selected' : '']"
        @click="selected[role.id] = selected[role.id] ? 0 : 1"
      >
        <Token :role="role" />
        <font-awesome-icon v-if="role.setup" icon="triangle-exclamation" />
        <div v-if="allowMultiple" class="buttons">
          <font-awesome-icon
            icon="circle-minus"
            @click.stop="selected[role.id] = Math.max(0, selected[role.id] - 1)"
          />
          <span>{{
            selected[role.id] > 1 ? "x" + selected[role.id] : ""
          }}</span>
          <font-awesome-icon
            icon="circle-plus"
            @click.stop="selected[role.id]++"
          />
        </div>
      </li>
    </ul>
    <div v-if="hasSelectedSetupRoles" class="warning">
      <font-awesome-icon icon="triangle-exclamation" />
      <span>
        {{ t("modals.roles.warning") }}
      </span>
    </div>
    <label class="multiple" :class="{ checked: allowMultiple }">
      <font-awesome-icon :icon="allowMultiple ? 'square-check' : 'square'" />
      <input v-model="allowMultiple" type="checkbox" name="allow-multiple" />
      {{ t("modals.roles.allowDuplicates") }}
    </label>
    <div class="button-group">
      <div
        class="button"
        :class="{
          disabled: selectedRoles > game.nonTravelers || !selectedRoles,
        }"
        @click="assignRoles"
      >
        <font-awesome-icon icon="people-arrows" />
        {{ t("modals.roles.assignRoles", selectedRoles) }}
      </div>
      <div class="button" @click="selectRandomRoles">
        <font-awesome-icon icon="shuffle" />
        {{ t("modals.roles.shuffleCharacters") }}
      </div>
    </div>
  </Modal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import gameJson from "../../../../data/game.json";
import { useGameStore } from "../../stores/game.ts";
import { useUiStore } from "../../stores/ui.ts";
import Token from "../Token.vue";
import Modal from "./Modal.vue";

const compositions: Partial<Record<string, number>>[] = gameJson;
const ui = useUiStore();
const game = useGameStore();
const { t } = useI18n();
const selected = ref<Record<string, number>>({});
const allowMultiple = ref(false);

const roleSelection = computed(() =>
  Object.groupBy(
    [...game.roles.values()].filter(({ team }) => team !== "traveler"),
    ({ team }) => team,
  ),
);
const selectedRoles = computed(() =>
  Object.values(selected.value).reduce((sum, count) => sum + count, 0),
);
const hasSelectedSetupRoles = computed(() =>
  [...game.roles.values()].some(
    (role) => selected.value[role.id] && role.setup,
  ),
);

function selectRandomRoles() {
  selected.value = Object.fromEntries(
    [...game.roles.keys()].map((id) => [id, 0]),
  );
  const composition = compositions[Math.max(5, game.nonTravelers) - 5];
  for (const [team, count = 0] of Object.entries(composition)) {
    for (let x = 0; x < count; x++) {
      const available = (roleSelection.value[team] ?? []).filter(
        ({ id }) => !selected.value[id],
      );
      if (available.length) {
        selected.value[
          available[Math.floor(Math.random() * available.length)].id
        ] = 1;
      }
    }
  }
}

watch(
  () => [...game.roles.keys(), game.nonTravelers].join(),
  selectRandomRoles,
  { immediate: true },
);

async function assignRoles() {
  if (selectedRoles.value > game.nonTravelers || !selectedRoles.value) return;
  ui.toggleModal("roles");
  await game.assignRoles({
    roles: Object.entries(selected.value).flatMap(([id, count]) =>
      Array<string>(count).fill(id),
    ),
  });
}
</script>

<style lang="scss" scoped>
@use "../../vars.scss" as *;

ul.tokens {
  padding-left: 5%;
  li {
    border-radius: 50%;
    width: 5vw;
    margin: 5px;
    opacity: 0.5;
    transition: all 250ms;
    &.selected {
      opacity: 1;
      .buttons {
        display: flex;
      }
      .fa-triangle-exclamation {
        display: block;
      }
    }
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
    .fa-triangle-exclamation {
      position: absolute;
      color: red;
      filter: drop-shadow(0 0 3px black) drop-shadow(0 0 3px black);
      top: 5px;
      right: -5px;
      font-size: 150%;
      display: none;
    }
    .buttons {
      display: none;
      position: absolute;
      top: 95%;
      text-align: center;
      width: 100%;
      z-index: 30;
      font-weight: bold;
      filter: drop-shadow(0 0 5px rgba(0, 0, 0, 1));
      span {
        flex-grow: 1;
      }
      svg {
        opacity: 0.25;
        cursor: pointer;
        &:hover {
          opacity: 1;
          color: red;
        }
      }
    }
  }
  .count {
    opacity: 1;
    position: absolute;
    left: 0;
    font-weight: bold;
    font-size: 75%;
    width: 5%;
    display: flex;
    align-items: center;
    justify-content: center;
    &:after {
      content: " ";
      display: block;
      padding-top: 100%;
    }
    &.townsfolk {
      color: $townsfolk;
    }
    &.outsider {
      color: $outsider;
    }
    &.minion {
      color: $minion;
    }
    &.demon {
      color: $demon;
    }
  }
}

.roles .modal {
  .multiple {
    display: block;
    text-align: center;
    cursor: pointer;
    &.checked,
    &:hover {
      color: red;
    }
    &.checked {
      margin-top: 10px;
    }
    svg {
      margin-right: 5px;
    }
    input {
      display: none;
    }
  }

  .warning {
    color: red;
    position: absolute;
    bottom: 20px;
    right: 20px;
    z-index: 10;
    svg {
      font-size: 150%;
      vertical-align: middle;
    }
    span {
      display: none;
      text-align: center;
      position: absolute;
      right: -20px;
      bottom: 30px;
      width: 420px;
      background: rgba(0, 0, 0, 0.75);
      padding: 5px;
      border-radius: 10px;
      border: 2px solid black;
    }
    &:hover span {
      display: block;
    }
  }
}
</style>
