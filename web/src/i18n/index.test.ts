import { expect, test } from "vitest";
import { i18n } from "./index.ts";

const counts = [1, 2, 5, 11, 21, 101];

test("russian plurals pick the one, few and many forms", () => {
  i18n.global.locale.value = "ru";
  expect(
    counts.map((count) => i18n.global.t("menu.tooltips.sessionPlayers", count)),
  ).toEqual([
    "1 другой игрок в сессии",
    "2 других игрока в сессии",
    "5 других игроков в сессии",
    "11 других игроков в сессии",
    "21 другой игрок в сессии",
    "101 другой игрок в сессии",
  ]);
});

test("english plurals pick the singular only for one", () => {
  i18n.global.locale.value = "en";
  expect(
    counts.map((count) => i18n.global.t("menu.tooltips.sessionPlayers", count)),
  ).toEqual([
    "1 other player in this session",
    "2 other players in this session",
    "5 other players in this session",
    "11 other players in this session",
    "21 other players in this session",
    "101 other players in this session",
  ]);
});
