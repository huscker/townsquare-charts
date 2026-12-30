<template>
  <ul class="tokens">
    <li
      v-for="role in game.roles.values()"
      :key="role.id"
      :class="[role.team, { selected: chosen.includes(role.id) }]"
      @click="chosen = toggled(chosen, role.id, limit)"
    >
      <Token :role="role" />
    </li>
  </ul>
</template>

<script setup lang="ts">
import { useGameStore } from "../stores/game.ts";
import { toggled } from "../stores/ui.ts";
import Token from "./Token.vue";

const chosen = defineModel<string[]>({ required: true });
defineProps<{ limit: number }>();
const game = useGameStore();
</script>

<style scoped lang="scss">
ul.tokens li {
  border-radius: 50%;
  width: 5vw;
  margin: 5px;
  opacity: 0.5;
  transition: all 250ms;

  &.selected {
    opacity: 1;
    transform: scale(1.1);
  }

  &:hover {
    opacity: 1;
  }
}
</style>
