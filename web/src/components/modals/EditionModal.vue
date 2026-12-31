<template>
  <Modal
    v-if="ui.modal === 'edition'"
    class="editions"
    @close="ui.toggleModal('edition')"
  >
    <div v-if="!isCustom">
      <h3>{{ t("modals.edition.selectEdition") }}</h3>
      <ul class="editions">
        <li
          v-for="edition in editions"
          :key="edition.id"
          role="button"
          :aria-pressed="edition.id === game.edition.id"
          class="edition"
          :class="['edition-' + edition.id]"
          :style="{
            backgroundImage: `url(${editionLogos[edition.id]})`,
          }"
          @click="setEdition(edition.id)"
        >
          {{ edition.name }}
        </li>
        <li
          class="edition edition-custom"
          :style="{
            backgroundImage: `url(${editionLogos.custom})`,
          }"
          @click="isCustom = true"
        >
          {{ t("modals.edition.customScript") }}
        </li>
      </ul>
    </div>
    <div v-else class="custom">
      <h3>{{ t("modals.edition.loadCustomScript") }}</h3>
      {{ t("modals.edition.instructions") }}
      <a href="https://script.bloodontheclocktower.com/" target="_blank">{{
        t("modals.edition.scriptToolLink")
      }}</a><br />
      <br />
      {{ t("modals.edition.customCharsInstructions") }}
      <a
        href="https://github.com/bra1n/townsquare#custom-characters"
        target="_blank"
        >{{ t("modals.edition.customCharsLink") }}</a
      >
      <b>{{ t("modals.edition.warning") }}</b>
      <h3>{{ t("modals.edition.popularScripts") }}</h3>
      <ul class="scripts">
        <li
          v-for="(script, index) in scripts"
          :key="index"
          @click="handleURL(script[1])"
        >
          {{ script[0] }}
        </li>
      </ul>
      <div class="button-group">
        <div class="button" @click="open()">
          <font-awesome-icon icon="file-arrow-up" />
          {{ t("modals.edition.uploadJson") }}
        </div>
        <div class="button" @click="promptURL">
          <font-awesome-icon icon="link" /> {{ t("modals.edition.enterUrl") }}
        </div>
        <div class="button" @click="readClipboard">
          <font-awesome-icon icon="clipboard" />
          {{ t("modals.edition.useClipboard") }}
        </div>
        <div class="button" @click="isCustom = false">
          <font-awesome-icon icon="arrow-rotate-left" />
          {{ t("modals.edition.back") }}
        </div>
      </div>
    </div>
  </Modal>
</template>

<script setup lang="ts">
import { useFileDialog } from "@vueuse/core";
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import editions from "../../../../data/editions.json";
import { editionLogos } from "../../assets.ts";
import { scriptEntries } from "../../../../server/src/data.ts";
import { alertInvalid, useGameStore } from "../../stores/game.ts";
import { useUiStore } from "../../stores/ui.ts";
import Modal from "./Modal.vue";

const ui = useUiStore();
const game = useGameStore();
const { t } = useI18n();
const isCustom = ref(false);
const scripts = [
  [
    "Deadly Penance Day",
    "https://gist.githubusercontent.com/bra1n/0337cc44c6fd2c44f7589256ed5486d2/raw/16be38fa3c01aaf49827303ac80577bdb52c0b25/penanceday.json",
  ],
  [
    "Catfishing 11.1",
    "https://gist.githubusercontent.com/bra1n/8a5ec41a7bbf945f6b7dfc1cef72b569/raw/a312ab93c2f302e0ef83c8b65a4e8e82760fda3a/catfishing.json",
  ],
  [
    "On Thin Ice (Teensyville)",
    "https://gist.githubusercontent.com/bra1n/8dacd9f2abc6f428331ea1213ab153f5/raw/0cacbcaf8ed9bddae0cca25a9ada97e9958d868b/on-thin-ice.json",
  ],
  [
    "Race To The Bottom (Teensyville)",
    "https://gist.githubusercontent.com/bra1n/63e1354cb3dc9d4032bcd0623dc48888/raw/5acb0eedcc0a67a64a99c7e0e6271de0b7b2e1b2/race-to-the-bottom.json",
  ],
  [
    "Frankenstein's Mayor by Ted (Teensyville)",
    "https://gist.githubusercontent.com/bra1n/32c52b422cc01b934a4291eeb81dbcee/raw/5bf770693bbf7aff5e86601c82ca4af3222f4ba6/Frankensteins_Mayor_by_Ted.json",
  ],
  [
    "Vigormortis High School (Teensyville)",
    "https://gist.githubusercontent.com/bra1n/1f65bd4a999524719d5dabe98c3c2d27/raw/22bbec6bf56a51a7459e5ae41ed47e41971c5445/VigormortisHighSchool.json",
  ],
];

const { open, onChange } = useFileDialog({
  accept: "application/json",
  multiple: false,
  reset: true,
});
onChange((files) => {
  const file = files?.[0];
  if (file) void parseRoles(file.text());
});

async function setEdition(edition: string) {
  await game.update({ edition });
  ui.toggleModal();
}

function promptURL() {
  const url = prompt(t("modals.edition.prompts.enterUrl"));
  if (url) return handleURL(url);
}

function readClipboard() {
  return parseRoles(navigator.clipboard.readText());
}

async function handleURL(url: string) {
  const response = await fetch(url);
  await parseRoles(response.text());
}

async function parseRoles(json: Promise<string>) {
  const text = await json;
  await alertInvalid(
    t("modals.edition.errors.reading"),
    t("modals.edition.errors.invalid"),
    async () => {
      const { unknown } = await game.setScript({
        script: scriptEntries.parse(JSON.parse(text)),
      });
      if (unknown.length) {
        alert(t("modals.edition.errors.unknown") + unknown.join(", "));
      }
      isCustom.value = false;
      ui.toggleModal();
    },
  );
}
</script>

<style scoped lang="scss">
ul.editions .edition {
  font-family: PiratesBay, sans-serif;
  letter-spacing: 1px;
  text-align: center;
  padding-top: 15%;
  background-position: center center;
  background-size: 100% auto;
  background-repeat: no-repeat;
  width: 30%;
  margin: 5px;
  font-size: 120%;
  text-shadow:
    -1px -1px 0 #000,
    1px -1px 0 #000,
    -1px 1px 0 #000,
    1px 1px 0 #000,
    0 0 5px rgba(0, 0, 0, 0.75);
  cursor: pointer;
  &:hover {
    color: red;
  }
}

.custom {
  text-align: center;
  .scripts {
    list-style-type: disc;
    font-size: 120%;
    cursor: pointer;
    display: block;
    width: 50%;
    text-align: left;
    margin: 10px auto;
    li:hover {
      color: red;
    }
  }
}
</style>
