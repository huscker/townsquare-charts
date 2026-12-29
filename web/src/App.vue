<script setup lang="ts">
import type { inferRouterOutputs } from "@trpc/server";
import { ref } from "vue";
import type { AppRouter } from "../../server/src/router.ts";
import { trpc } from "./trpc.ts";

type Game =
  inferRouterOutputs<AppRouter>["game"]["watch"] extends AsyncIterable<infer T>
    ? T
    : never;

const game = ref<Game>();

async function create() {
  const { code } = await trpc.game.create.mutate();
  for await (const update of trpc.game.watch.subscribe({ code })) {
    game.value = update;
  }
}
</script>

<template>
  <button @click="create">Create game</button>
  <p v-if="game">{{ game.code }} {{ game.createdAt }}</p>
</template>
