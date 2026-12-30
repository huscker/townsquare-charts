<template>
  <Modal
    v-if="ui.modal === 'voteHistory' && game.isVoteHistoryVisible"
    class="vote-history"
    @close="ui.toggleModal('voteHistory')"
  >
    <h3>{{ t("modals.voteHistory.title") }}</h3>
    <div class="table">
      <table>
        <thead>
          <tr>
            <td>{{ t("modals.voteHistory.time") }}</td>
            <td>{{ t("modals.voteHistory.nominator") }}</td>
            <td>{{ t("modals.voteHistory.nominee") }}</td>
            <td>{{ t("modals.voteHistory.type") }}</td>
            <td>{{ t("modals.voteHistory.votes") }}</td>
            <td>{{ t("modals.voteHistory.majority") }}</td>
            <td>
              <font-awesome-icon icon="user-group" />
              {{ t("modals.voteHistory.voters") }}
            </td>
          </tr>
        </thead>
        <tbody>
          <tr v-for="vote in game.view?.voteHistory" :key="vote.id">
            <td>{{ formatDate(new Date(vote.createdAt), "HH:mm") }}</td>
            <td>{{ vote.nominator }}</td>
            <td>{{ vote.nominee }}</td>
            <td>{{ t(`modals.voteHistory.${vote.kind}`) }}</td>
            <td>
              {{ vote.yes }}
              <font-awesome-icon icon="hand" />
            </td>
            <td>
              {{ vote.majority }}
              <font-awesome-icon
                :icon="[
                  'fas',
                  vote.majority !== null && vote.yes >= vote.majority
                    ? 'square-check'
                    : 'square',
                ]"
              />
            </td>
            <td>{{ vote.voters.join(", ") }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </Modal>
</template>

<script setup lang="ts">
import { formatDate } from "@vueuse/core";
import { useI18n } from "vue-i18n";
import { useGameStore } from "../../stores/game.ts";
import { useUiStore } from "../../stores/ui.ts";
import Modal from "./Modal.vue";

const ui = useUiStore();
const game = useGameStore();
const { t } = useI18n();
</script>

<style lang="scss" scoped>
@use "../../vars.scss" as *;

h3 {
  margin: 0 40px 0 10px;
}

.table {
  max-width: 100%;
  overflow-x: auto;
}

table {
  border-spacing: 10px 0;
  margin-left: auto;
  margin-right: auto;
}

thead td {
  font-weight: bold;
  border-bottom: 1px solid white;
  text-align: center;
  padding: 0 3px;
}

tbody {
  td:nth-child(2) {
    color: $townsfolk;
  }
  td:nth-child(3) {
    color: $demon;
  }
  td:nth-child(5) {
    text-align: center;
  }
  td:nth-child(6) {
    text-align: center;
  }
}
</style>
