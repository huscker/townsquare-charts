import { expect, test } from "vitest";
import { i18n } from "./index.ts";

const counts = [1, 2, 5, 11, 21, 101];

test("russian plurals pick the one, few and many forms", () => {
  i18n.global.locale.value = "ru";
  expect(
    counts.map((count) => i18n.global.t("menu.tooltips.sessionPlayers", count)),
  ).toEqual([
    "1 игрок в сессии",
    "2 игрока в сессии",
    "5 игроков в сессии",
    "11 игроков в сессии",
    "21 игрок в сессии",
    "101 игрок в сессии",
  ]);
});

test("english plurals pick the singular only for one", () => {
  i18n.global.locale.value = "en";
  expect(
    counts.map((count) => i18n.global.t("menu.tooltips.sessionPlayers", count)),
  ).toEqual([
    "1 player in this session",
    "2 players in this session",
    "5 players in this session",
    "11 players in this session",
    "21 players in this session",
    "101 players in this session",
  ]);
});
