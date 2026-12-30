<template>
  <div class="intro">
    <img src="/static/apple-icon.png" alt="" class="logo" />
    <div>
      {{ t("intro.welcome") }}
      <template v-if="game.code && !game.isStoryteller">
        {{ t("intro.waitForPlayers") }}
      </template>
      <template v-else>
        {{ game.isStoryteller ? t("intro.addPlayers") : t("intro.host") }}
        <span class="button" @click="ui.isMenuOpen = !ui.isMenuOpen">
          <font-awesome-icon icon="gear" /> {{ t("intro.menu") }}
        </span>
        {{ t("intro.shortcut") }}
        <b>{{ game.isStoryteller ? "[A]" : "[H]" }}</b>.
        <template v-if="!game.isStoryteller">
          {{ t("intro.joinSession") }} <b>[J]</b>.
        </template>
      </template>
      <br />
      <div class="footer">
        {{ t("intro.footer") }}
      </div>
    </div>
    <a
      v-if="language === 'zh-CN'"
      class="redirect"
      href="https://clocktower.gstonegames.com"
    >
      <img src="../assets/gstone.png" class="gstone" alt="" />
      {{ t("intro.chineseVersion") }}
    </a>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from "vue-i18n";
import { useGameStore } from "../stores/game.ts";
import { useUiStore } from "../stores/ui.ts";

const ui = useUiStore();
const game = useGameStore();
const { t } = useI18n();
const language = navigator.language;
</script>

<style scoped lang="scss">
.intro {
  text-align: center;
  width: 50%;
  font-size: 120%;
  position: absolute;
  padding: 10px;
  background: rgba(0, 0, 0, 0.5);
  border: 3px solid black;
  border-radius: 10px;
  z-index: 3;
  display: flex;
  justify-content: center;
  a {
    color: white;
  }
  a.redirect {
    display: block;
    text-decoration: none;
    position: absolute;
    top: 100%;
    margin-top: 2vh;
    padding: 10px;
    background: rgba(0, 0, 0, 0.5);
    border: 3px solid black;
    border-radius: 10px;

    &:hover {
      color: red;
    }
    img {
      width: 120px;
      display: block;
      margin: auto;
      margin-bottom: 1vh;
    }
  }

  img.logo {
    position: absolute;
    bottom: 100%;
    width: 25vh;
    margin-bottom: 2vh;
    max-width: 192px;
    border-radius: 50%;
    box-shadow: 0 0 10px black;
    border: 3px solid black;
  }
  .footer {
    font-size: 60%;
    opacity: 0.75;
  }
}
</style>
