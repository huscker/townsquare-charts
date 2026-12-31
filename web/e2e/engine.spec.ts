import { expect, type Page, test } from "@playwright/test";
import {
  answer,
  claimSeat,
  host,
  ownRole,
  seats,
  toggleMenu,
  tokenNamed,
  useMenu,
  useSeatMenu,
} from "./helpers.ts";

test.describe.configure({ mode: "serial" });

const roles = ["Washerwoman", "Empath", "Imp", "Poisoner"];
let storyteller: Page;
let players: Page[];

const snap = (page: Page, name: string) =>
  page.screenshot({
    path: test.info().outputPath(`${name}.png`),
    animations: "disabled",
  });
const vote = (page: Page) => page.locator("#vote");
const voteButton = (page: Page, name: string) =>
  vote(page).locator(".button").getByText(name, { exact: true });

test("the storyteller hosts and four players claim seats", async ({
  browser,
}) => {
  storyteller = await host(browser, ["Ann", "Bob", "Cid", "Dee"]);
  players = [];
  for (const index of [0, 1, 2, 3]) {
    players.push(await claimSeat(browser, storyteller.url(), index));
  }
  await expect(seats(storyteller).locator(".seat")).toHaveCount(4);
});

test("starting the game delivers the placed characters at night", async () => {
  for (const [index, role] of roles.entries()) {
    await seats(storyteller).nth(index).locator(".token").click();
    await tokenNamed(storyteller, role).click();
  }
  answer(storyteller);
  await useMenu(storyteller, "tower-broadcast", "Start game");
  await toggleMenu(storyteller);
  await expect(storyteller.locator("#app.night")).toHaveCount(1);
  await expect(storyteller.locator(".info")).toContainText("Night 1");
  for (const [index, role] of roles.entries()) {
    await expect(ownRole(players[index])).toHaveText(role);
  }
  await snap(storyteller, "night-storyteller");
});

test("a night prompt is answered on the device and an info card arrives", async () => {
  const [ann, bob] = players;
  await useSeatMenu(storyteller, 0, "Wake");
  await snap(storyteller, "wake-storyteller");
  await storyteller
    .locator(".modal .button")
    .getByText("Choose 1 player", { exact: true })
    .click();
  await expect(ann.locator(".prompt-panel h3")).toHaveText("Choose 1 player");
  await expect(
    seats(storyteller).nth(0).getByRole("img", { name: "seen, no answer yet" }),
  ).toBeVisible();
  await ann.getByRole("button", { name: "Choose Cid" }).click();
  await expect(ann.locator(".prompt-panel em")).toHaveText("Cid");
  await expect(
    ann.getByRole("button", { name: "Choose Cid", pressed: true }),
  ).toBeVisible();
  await snap(ann, "prompt-player");
  await ann.locator(".prompt-panel .button").click();
  await expect(ann.locator(".prompt-panel")).toHaveCount(0);
  await expect(seats(storyteller).nth(0).locator(".prompt")).toHaveText("Cid");
  await snap(storyteller, "prompt-storyteller");

  await useSeatMenu(storyteller, 1, "Send info");
  await storyteller.locator(".modal textarea").fill("You saw them at night");
  await storyteller.locator(".modal .seats li").getByText("Cid").click();
  await snap(storyteller, "send-info-storyteller");
  await storyteller.locator(".modal .button").getByText("Send").dblclick();
  const card = bob.locator(".modal .info-list");
  await expect(card).toContainText("You saw them at night");
  await expect(card).toContainText("Cid");
  await expect(
    seats(storyteller).nth(1).getByRole("img", { name: "info seen" }),
  ).toBeVisible();
  await snap(bob, "info-card-player");
  await bob.getByText("Got it", { exact: true }).click();
  await expect(bob.locator(".modal")).toHaveCount(0);
  await expect(storyteller.locator(".modal")).toHaveCount(0);
});

test("a day nomination goes to a vote that completes and closes", async () => {
  const [ann, bob] = players;
  await storyteller.keyboard.press("s");
  await expect(storyteller.locator(".info")).toContainText("Day 1");
  await expect(storyteller.locator("#app.night")).toHaveCount(0);
  await seats(ann).nth(1).locator(".player > .name").click();
  await expect(ann.getByText(/Nominat/)).toHaveCount(0);
  await ann.keyboard.press("Escape");

  await useSeatMenu(storyteller, 2, "Nomination");
  await storyteller.getByRole("button", { name: "Nominate Dee" }).click();
  await expect(vote(storyteller)).toContainText("Cid nominated Dee!");
  for (const page of [ann, bob]) {
    await voteButton(page, "Hand UP").click();
  }
  await expect(vote(storyteller)).toContainText("2 votes in favor");

  for (const speed of ["2.5s", "2s", "1.5s", "1s", "0.5s"]) {
    await vote(storyteller).locator(".fa-circle-minus").click();
    await expect(vote(storyteller)).toContainText(speed);
  }
  await voteButton(storyteller, "Start").click();
  await expect(voteButton(storyteller, "Pause")).toBeVisible();
  await snap(storyteller, "vote-storyteller");
  await expect(voteButton(storyteller, "Restart")).toBeVisible();
  await expect(seats(ann).locator(".vote-lock")).toHaveCount(4);
  await snap(ann, "vote-player");
  await voteButton(storyteller, "Close").click();
  await expect(vote(storyteller)).toHaveCount(0);

  await useSeatMenu(storyteller, 0, "Nomination");
  await storyteller.getByRole("button", { name: "Nominate Bob" }).click();
  await expect(vote(storyteller)).toContainText("Ann nominated Bob!");
  await voteButton(storyteller, "Close").click();
  await expect(vote(storyteller)).toHaveCount(0);
});

test("the marked nominee shows in the history and the storyteller kills them", async () => {
  const [ann] = players;
  for (const page of [storyteller, ann]) {
    await expect(seats(page).nth(3).locator(".player")).toHaveClass(/marked/);
  }
  await ann.keyboard.press("v");
  const row = ann.locator(".vote-history tbody tr");
  await expect(row).toHaveCount(1);
  for (const text of ["Cid", "Dee", "Execution", "Ann, Bob"]) {
    await expect(row).toContainText(text);
  }
  await snap(ann, "history-player");

  answer(storyteller);
  await seats(storyteller)
    .nth(3)
    .getByRole("button", { name: "Mark as dead" })
    .click();
  await expect(seats(ann).nth(3).locator(".player")).toHaveClass(/dead/);
  await snap(storyteller, "day-storyteller");

  const bob = players[1];
  const question = new Promise<string>((resolve) => {
    bob.once("dialog", async (dialog) => {
      resolve(dialog.message());
      await dialog.dismiss();
    });
  });
  await useSeatMenu(bob, 1, "Vacate seat");
  expect(await question).toBe(
    "The seat's character, notes and info will be cleared. Continue?",
  );
  await expect(bob.locator(".player.you")).toHaveCount(1);
});
