import { createPinia, setActivePinia } from "pinia";
import { beforeEach, expect, test } from "vitest";
import { nextTick } from "vue";
import { i18n } from "../i18n/index.ts";
import { useUiStore } from "./ui.ts";

beforeEach(() => {
  localStorage.clear();
  window.RUNTIME_CONFIG = undefined;
  setActivePinia(createPinia());
});

test("a saved language wins over the deployment default", () => {
  localStorage.setItem("language", "ru");
  window.RUNTIME_CONFIG = { defaultLanguage: "en" };
  expect(useUiStore().language).toBe("ru");
  expect(i18n.global.locale.value).toBe("ru");
});

test("the deployment default applies until a language is chosen", async () => {
  window.RUNTIME_CONFIG = { defaultLanguage: "ru" };
  const ui = useUiStore();
  expect(i18n.global.locale.value).toBe("ru");
  expect(localStorage.getItem("language")).toBeNull();
  ui.language = "en";
  await nextTick();
  expect(localStorage.getItem("language")).toBe("en");
  expect(i18n.global.locale.value).toBe("en");
});

test("english is the last resort", () => {
  expect(useUiStore().language).toBe("en");
  expect(i18n.global.locale.value).toBe("en");
});
