import {
  type Browser,
  expect,
  type Locator,
  type Page,
  test,
} from "@playwright/test";

async function open(browser: Browser, url = "/") {
  const page = await (await browser.newContext()).newPage();
  await page.goto(url);
  return page;
}

function answer(page: Page, value?: string) {
  page.once("dialog", (dialog) => dialog.accept(value));
}

const seats = (page: Page) => page.locator(".circle > li");

async function clickBelowShroud(token: Locator) {
  const box = await token.boundingBox();
  if (!box) throw new Error("the token is not rendered");
  await token.click({ position: { x: box.width / 2, y: box.height * 0.85 } });
}
const ownRole = (page: Page) =>
  page.locator(".player.you > .token:not(.shown) textPath");
const tokenNamed = (page: Page, name: string) =>
  page
    .locator(".modal .tokens li")
    .filter({ has: page.getByText(name, { exact: true }) });

test("players see only their own character and everyone keeps their view on reload", async ({
  browser,
}) => {
  const storyteller = await open(browser);
  await storyteller.keyboard.press("h");
  await expect(storyteller).toHaveURL(/#[0-9a-f]{8}$/);
  await expect(
    storyteller.locator("#controls .session:not(.spectator)"),
  ).toBeVisible();
  for (const [index, name] of ["Ann", "Bob", "Cid"].entries()) {
    answer(storyteller, name);
    await storyteller.keyboard.press("a");
    await expect(seats(storyteller)).toHaveCount(index + 1);
  }

  const players: Page[] = [];
  for (const index of [0, 1, 2]) {
    const page = await open(browser, storyteller.url());
    await seats(page).nth(index).locator(".player > .name").click();
    await page.getByText("Claim seat").click();
    await expect(page.locator(".player.you")).toHaveCount(1);
    players.push(page);
  }

  for (const [index, role] of ["Drunk", "Imp", "Empath"].entries()) {
    await clickBelowShroud(seats(storyteller).nth(index).locator(".token"));
    await tokenNamed(storyteller, role).click();
  }
  await seats(storyteller).nth(0).locator(".player > .name").click();
  await storyteller.getByText("Shown character").click();
  await tokenNamed(storyteller, "Chef").click();
  await expect(storyteller.locator(".token.shown textPath")).toHaveText("Chef");

  await storyteller.locator("#controls .menu > svg").click();
  await storyteller.locator(".tabs .fa-tower-broadcast").click();
  answer(storyteller);
  await storyteller.getByText("Send Characters").click();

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
