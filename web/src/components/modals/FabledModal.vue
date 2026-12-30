<template>
  <Modal
    v-if="ui.modal === 'fabled' && fabled.length"
    @close="ui.toggleModal('fabled')"
  >
    <h3>{{ t("modals.fabled.chooseCharacter") }}</h3>
    <ul class="tokens">
      <li v-for="role in fabled" :key="role.id" @click="setFabled(role.id)">
        <Token :role="role" />
      </li>
    </ul>
  </Modal>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useGameStore } from "../../stores/game.ts";
import { useUiStore } from "../../stores/ui.ts";
import Token from "../Token.vue";
import Modal from "./Modal.vue";

const ui = useUiStore();
const game = useGameStore();
const { t } = useI18n();

const fabled = computed(() =>
  [...game.fabledRoles.values()].filter(
    ({ id }) => !game.fabled.some((fable) => fable.id === id),
  ),
);

async function setFabled(id: string) {
  await game.update({
    set: { fabled: [...game.fabled.map((fable) => fable.id), id] },
  });
  ui.toggleModal("fabled");
}
</script>

<style scoped lang="scss">
ul.tokens li {
  border-radius: 50%;
  width: 8vw;
  margin: 0.5%;
  transition: transform 500ms ease;

  &:hover {
    transform: scale(1.2);
    z-index: 10;
  }
}
</style>
