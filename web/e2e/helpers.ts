import {
  type Browser,
  expect,
  type Locator,
  type Page,
} from "@playwright/test";

export async function open(browser: Browser, url = "/") {
  const context = await browser.newContext();
  await context.addInitScript(() => localStorage.setItem("language", "en"));
  const page = await context.newPage();
  await page.goto(url);
  return page;
}

export function answer(page: Page, value?: string) {
  page.once("dialog", (dialog) => dialog.accept(value));
}

export const seats = (page: Page) => page.locator(".circle > li");

export async function clickBelowShroud(token: Locator) {
  const box = await token.boundingBox();
  if (!box) throw new Error("the token is not rendered");
  await token.click({ position: { x: box.width / 2, y: box.height * 0.85 } });
}

export const ownRole = (page: Page) =>
  page.locator(".player.you > .token:not(.shown) textPath");

export const tokenNamed = (page: Page, name: string) =>
  page
    .locator(".modal .tokens li")
    .filter({ has: page.getByText(name, { exact: true }) });

export async function host(browser: Browser, names: string[]) {
  const storyteller = await open(browser);
  await storyteller.keyboard.press("h");
  await expect(storyteller).toHaveURL(/#[0-9a-f]{8}$/);
  await expect(
    storyteller.locator("#controls .session:not(.spectator)"),
  ).toBeVisible();
  for (const [index, name] of names.entries()) {
    answer(storyteller, name);
    await storyteller.keyboard.press("a");
    await expect(seats(storyteller)).toHaveCount(index + 1);
  }
  return storyteller;
}

export async function claimSeat(browser: Browser, url: string, index: number) {
  const page = await open(browser, url);
  await seats(page).nth(index).locator(".player > .name").click();
  await page.getByText("Claim seat").click();
  await expect(page.locator(".player.you")).toHaveCount(1);
  return page;
}

export const toggleMenu = (page: Page) =>
  page.locator("#controls .menu > svg").click();

export async function useMenu(page: Page, tab: string, item: string) {
  await toggleMenu(page);
  await page.locator(`#controls .tabs .fa-${tab}`).click();
  await page.locator("#controls .menu li").filter({ hasText: item }).click();
}

export async function useSeatMenu(page: Page, seat: number, item: string) {
  await seats(page).nth(seat).locator(".player > .name").click();
  await seats(page)
    .nth(seat)
    .locator(".player > .menu li")
    .filter({ hasText: item })
    .click();
}
