<template>
  <Modal
    v-if="ui.modal === 'prompt' && prompt?.kind === 'characters'"
    class="characters"
    @close="ui.toggleModal('prompt')"
  >
    <h3 class="title">{{ t("prompt.characters", prompt.count) }}</h3>
    <RolePicker v-model="chosen" :limit="prompt.count" />
    <div class="button-group">
      <div
        class="button"
        :class="{ disabled: chosen.length !== prompt.count }"
        @click="answer(prompt)"
      >
        {{ t("prompt.confirm") }}
      </div>
    </div>
  </Modal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { type Prompt, useGameStore } from "../../stores/game.ts";
import { useUiStore } from "../../stores/ui.ts";
import RolePicker from "../RolePicker.vue";
import Modal from "./Modal.vue";

const ui = useUiStore();
const game = useGameStore();
const { t } = useI18n();
const chosen = ref<string[]>([]);
const prompt = computed(() => game.openPrompt);

watch(
  () => prompt.value?.id,
  () => {
    chosen.value = [];
  },
);

async function answer(open: Prompt) {
  if (chosen.value.length !== open.count) return;
  ui.toggleModal("prompt");
  await game.answerPrompt({ id: open.id, roles: chosen.value });
}
</script>
