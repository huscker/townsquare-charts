<template>
  <Modal
    v-if="
      ui.modal === 'reminder' &&
      availableReminders.length &&
      game.players[playerIndex]
    "
    @close="ui.toggleModal('reminder')"
  >
    <h3>{{ t("modals.reminder.chooseToken") }}</h3>
    <ul class="reminders">
      <li
        v-for="reminder in availableReminders"
        :key="reminder.role + ' ' + reminder.name"
        class="reminder"
        :class="[reminder.role]"
        @click="addReminder(reminder)"
      >
        <span
          class="icon"
          :style="{
            backgroundImage: `url(${ui.icon(game.role(reminder.role))})`,
          }"
        ></span>
        <span class="text">{{ game.reminderName(reminder) }}</span>
      </li>
    </ul>
  </Modal>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { type Role, useGameStore } from "../../stores/game.ts";
import { useUiStore } from "../../stores/ui.ts";
import Modal from "./Modal.vue";

const props = defineProps<{ playerIndex: number }>();
const ui = useUiStore();
const game = useGameStore();
const { t } = useI18n();

const tokens = (role: Role, names = role.reminders) =>
  names.map((name) => ({ role: role.id, name }));

const availableReminders = computed(() => {
  const inPlay = new Set(
    [...game.players.map(({ role }) => role), ...game.bluffs].map(
      (role) => role?.id,
    ),
  );
  return [
    ...[...game.roles.values()].flatMap((role) => [
      ...(inPlay.has(role.id) ? tokens(role) : []),
      ...tokens(role, role.remindersGlobal ?? []),
    ]),
    ...game.fabled.flatMap((role) => tokens(role)),
    ...[...game.otherTravelers.values()]
      .filter((role) => inPlay.has(role.id))
      .flatMap((role) => tokens(role)),
    { role: "good", name: "Good" },
    { role: "evil", name: "Evil" },
    { role: "custom", name: t("modals.reminder.customNote") },
  ];
});

async function addReminder(reminder: { role: string; name: string }) {
  const name =
    reminder.role === "custom"
      ? prompt(t("modals.reminder.prompts.customNote"))
      : reminder.name;
  if (!name) return;
  await game.addReminder(game.players[props.playerIndex], {
    role: reminder.role,
    name,
  });
  ui.toggleModal("reminder");
}
</script>

<style scoped lang="scss">
ul.reminders .reminder {
  background: url("../../assets/reminder.png") center center;
  background-size: 100%;
  width: 14vh;
  height: 14vh;
  max-width: 100px;
  max-height: 100px;
  display: flex;
  justify-content: center;
  align-items: center;
  margin: 1%;

  border-radius: 50%;
  border: 3px solid black;
  box-shadow: 0 0 10px rgba(0, 0, 0, 0.5);
  cursor: pointer;
  line-height: 100%;
  transition: transform 500ms ease;

  .icon {
    position: absolute;
    top: 0;
    width: 90%;
    height: 90%;
    background-size: 100%;
    background-position: center center;
    background-repeat: no-repeat;
  }

  .text {
    color: black;
    font-size: 65%;
    font-weight: bold;
    text-align: center;
    top: 28%;
    width: 80%;
    line-height: 1;
  }

  &:hover {
    transform: scale(1.2);
  }
}
</style>
