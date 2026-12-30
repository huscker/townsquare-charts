import { expect, type Page, test } from "@playwright/test";
import {
  answer,
  claimSeat,
  clickBelowShroud,
  host,
  ownRole,
  seats,
  tokenNamed,
  useMenu,
  useSeatMenu,
} from "./helpers.ts";

test("players see only their own character and everyone keeps their view on reload", async ({
  browser,
}) => {
  const storyteller = await host(browser, ["Ann", "Bob", "Cid"]);

  const players: Page[] = [];
  for (const index of [0, 1, 2]) {
    players.push(await claimSeat(browser, storyteller.url(), index));
  }

  for (const [index, role] of ["Drunk", "Imp", "Empath"].entries()) {
    await clickBelowShroud(seats(storyteller).nth(index).locator(".token"));
    await tokenNamed(storyteller, role).click();
  }
  await useSeatMenu(storyteller, 0, "Shown character");
  await tokenNamed(storyteller, "Chef").click();
  await expect(storyteller.locator(".token.shown textPath")).toHaveText("Chef");

  answer(storyteller);
  await useMenu(storyteller, "tower-broadcast", "Send Characters");

  for (const [index, role] of ["Chef", "Imp", "Empath"].entries()) {
    await expect(ownRole(players[index])).toHaveText(role);
    await expect(players[index].locator(".circle .token .icon")).toHaveCount(1);
  }
  await expect(players[0].locator("#app")).not.toContainText("Drunk");

  await players[1].reload();
  await expect(players[1].locator(".player.you > .name")).toContainText("Bob");
  await expect(ownRole(players[1])).toHaveText("Imp");

  await storyteller.keyboard.press("g");
  await expect(storyteller).toHaveTitle(/Town Square/);
  await storyteller.reload();
  await expect(seats(storyteller)).toHaveCount(3);
  await expect(storyteller).toHaveTitle(/Town Square/);
  await expect(storyteller.locator("#townsquare.public")).toHaveCount(1);
});
