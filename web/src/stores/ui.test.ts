import { createPinia, setActivePinia } from "pinia";
import { beforeEach, expect, test } from "vitest";
import { nextTick } from "vue";
import { i18n } from "../i18n/index.ts";
import { toggled, useUiStore } from "./ui.ts";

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

test("toggling removes a chosen item and keeps only the newest within the limit", () => {
  expect(toggled([1, 2], 2)).toEqual([1]);
  expect(toggled([1, 2], 3)).toEqual([1, 2, 3]);
  expect(toggled([1, 2], 3, 2)).toEqual([2, 3]);
  expect(toggled([1], 4, 1)).toEqual([4]);
});

test("closing a modal leaves it closed and leaves other modals open", () => {
  const ui = useUiStore();
  ui.closeModal("sendInfo");
  expect(ui.modal).toBeUndefined();
  ui.toggleModal("reference");
  ui.closeModal("sendInfo");
  expect(ui.modal).toBe("reference");
  ui.toggleModal("sendInfo");
  ui.closeModal("sendInfo");
  expect(ui.modal).toBeUndefined();
});

test("english is the last resort", () => {
  expect(useUiStore().language).toBe("en");
  expect(i18n.global.locale.value).toBe("en");
});
