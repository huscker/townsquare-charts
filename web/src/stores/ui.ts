import { useStorage } from "@vueuse/core";
import { defineStore } from "pinia";
import { ref, watch } from "vue";
import { icons } from "../assets.ts";
import { i18n, type Locale } from "../i18n/index.ts";
import type { Role } from "./game.ts";

type Modal =
  | "edition"
  | "fabled"
  | "gameState"
  | "info"
  | "nightOrder"
  | "prompt"
  | "reference"
  | "reminder"
  | "role"
  | "roles"
  | "sendInfo"
  | "voteHistory"
  | "wake";

export const toggled = <T>(list: T[], item: T, limit = list.length + 1) =>
  list.includes(item)
    ? list.filter((entry) => entry !== item)
    : [...list, item].slice(-limit);

export const useUiStore = defineStore("ui", () => {
  const zoom = useStorage("zoom", 0);
  const background = useStorage("background", "");
  const isStatic = useStorage("static", false);
  const isMuted = useStorage("muted", false);
  const isImageOptIn = useStorage("imageOptIn", false);
  const language = useStorage<Locale>(
    "language",
    window.RUNTIME_CONFIG?.defaultLanguage || "en",
    localStorage,
    { writeDefaults: false },
  );
  watch(
    language,
    (locale) => {
      i18n.global.locale.value = locale;
    },
    { immediate: true },
  );

  const isPublic = useStorage("isPublic", false);
  const isNightOrder = ref(true);
  const isMenuOpen = ref(false);
  const menuSeat = ref<number>();
  const modal = ref<Modal>();
  const chosenSeats = ref<number[]>([]);

  function toggleModal(name?: Modal) {
    modal.value = name === modal.value ? undefined : name;
  }

  function closeModal(name: Modal) {
    if (modal.value === name) modal.value = undefined;
  }

  function icon(role: Role) {
    return role.image && isImageOptIn.value
      ? role.image
      : icons[role.imageAlt ?? role.id];
  }

  return {
    zoom,
    background,
    isStatic,
    isMuted,
    isImageOptIn,
    language,
    isPublic,
    isNightOrder,
    isMenuOpen,
    menuSeat,
    modal,
    chosenSeats,
    toggleModal,
    closeModal,
    icon,
  };
});
