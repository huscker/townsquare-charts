<template>
  <ul class="info-list">
    <li v-if="!entries.length">{{ t("modals.info.empty") }}</li>
    <li v-for="entry in entries" :key="entry.key">
      <template v-if="entry.kind === 'prompt'">
        <PromptStatus :prompt="entry.prompt" />
        <span>{{ t(`prompt.${entry.prompt.kind}`, entry.prompt.count) }}</span>
        <em>{{
          entry.answer.length
            ? entry.answer.join(", ")
            : t(`prompt.status.${game.promptStatus(entry.prompt)}`)
        }}</em>
        <span
          v-if="game.isStoryteller && !entry.answer.length"
          class="button"
          @click="game.cancelPrompt({ id: entry.prompt.id })"
        >
          {{ t("prompt.cancel") }}
        </span>
      </template>
      <template v-else>
        <font-awesome-icon
          :icon="entry.card.seen ? 'envelope-open' : 'envelope'"
          :title="
            entry.card.seen ? t('modals.info.seen') : t('modals.info.sent')
          "
        />
        <p v-if="entry.card.text">{{ entry.card.text }}</p>
        <em v-if="entry.card.seatIds.length">
          {{ game.seatNames(entry.card.seatIds).join(", ") }}
        </em>
        <ul v-if="entry.card.roles.length" class="roles">
          <li v-for="id in entry.card.roles" :key="id">
            <Token :role="game.role(id)" />
          </li>
        </ul>
        <strong v-if="entry.card.number !== null">
          {{ entry.card.number }}
        </strong>
        <strong v-if="entry.card.yes !== null">
          {{ entry.card.yes ? t("modals.info.yes") : t("modals.info.no") }}
        </strong>
      </template>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { type InfoCard, type Prompt, useGameStore } from "../stores/game.ts";
import PromptStatus from "./PromptStatus.vue";
import Token from "./Token.vue";

const props = defineProps<{ prompts: Prompt[]; cards: InfoCard[] }>();
const game = useGameStore();
const { t } = useI18n();

const entries = computed(() =>
  [
    ...props.prompts.map((prompt) => ({
      kind: "prompt" as const,
      key: `prompt-${prompt.id}`,
      at: prompt.createdAt,
      prompt,
      answer: game.answerNames(prompt),
    })),
    ...props.cards.map((card) => ({
      kind: "card" as const,
      key: `card-${card.id}`,
      at: card.createdAt,
      card,
    })),
  ].toSorted((a, b) => a.at - b.at),
);
</script>

<style scoped lang="scss">
@use "../vars.scss" as *;

ul.info-list {
  flex-direction: column;
  align-items: stretch;

  > li {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
    padding: 5px 10px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.2);
    line-height: 1.4;

    p {
      margin: 0;
    }

    em {
      color: $townsfolk;
      font-style: normal;
      font-weight: bold;
    }

    strong {
      font-size: 150%;
    }
  }

  ul.roles li {
    width: 4vw;
    margin: 0 3px;
  }
}
</style>
