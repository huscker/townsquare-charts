import {
  type Browser,
  chromium,
  type Dialog,
  type Page,
} from "playwright-core";

export const launch = (
  executablePath: string | undefined,
  proxy: string | undefined,
  site: string,
) =>
  chromium.launch({
    executablePath,
    headless: true,
    proxy: proxy
      ? { server: proxy, bypass: `localhost,127.0.0.1,${site}` }
      : undefined,
  });

export async function openPage(
  browser: Browser,
  report: (text: string) => void,
) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
  });
  await context.addInitScript(() => localStorage.setItem("language", "ru"));
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on("pageerror", (error) => report(`ошибка страницы: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") report(`консоль: ${message.text()}`);
  });
  page.on("requestfailed", (request) =>
    report(
      `запрос не прошёл: ${request.url()} ${request.failure()?.errorText}`,
    ),
  );
  return page;
}

export function control(page: Page, origin: string) {
  let dialog: Dialog | null = null;
  let pending: Promise<unknown> | null = null;
  let shown: (() => void) | null = null;
  page.on("dialog", (opened) => {
    dialog = opened;
    shown?.();
  });

  let seen = new Set<string>();

  async function snapshot() {
    const lines = (await page.ariaSnapshot({ mode: "ai" })).split("\n");
    seen = new Set(lines);
    return `Адрес: ${page.url()}\n${lines.join("\n")}`;
  }

  async function changes() {
    const before = seen;
    const full = await snapshot();
    const added = [...seen].filter((line) => !before.has(line));
    const removed = [...before].filter((line) => !seen.has(line));
    if (added.length + removed.length > seen.size / 2) return full;
    if (!added.length && !removed.length) {
      return `Адрес: ${page.url()}\nСтраница не изменилась.`;
    }
    return [
      `Адрес: ${page.url()}`,
      "Изменения на странице (+ появилось, - исчезло; весь снимок даёт site_snapshot):",
      ...removed.map((line) => `- ${line}`),
      ...added.map((line) => `+ ${line}`),
    ].join("\n");
  }

  const describe = (opened: Dialog) =>
    `Открыто окно браузера (${opened.type()}): «${opened.message()}». Ответь через site_dialog.`;

  async function settle(start: () => Promise<unknown>, view = changes) {
    const opened = new Promise<void>((resolve) => (shown = resolve));
    pending ??= Promise.resolve();
    await Promise.race([start().then(() => pending), opened]);
    shown = null;
    if (dialog) return describe(dialog);
    pending = null;
    await page.waitForTimeout(150);
    await page.evaluate(() =>
      Promise.allSettled(
        document
          .getAnimations()
          .filter(
            (animation) =>
              animation.effect?.getTiming().iterations !== Infinity,
          )
          .map((animation) => animation.finished),
      ),
    );
    return view();
  }

  function act(run: () => Promise<unknown>, view = changes) {
    if (dialog) return Promise.resolve(describe(dialog));
    return settle(async () => (pending = run()), view);
  }

  return {
    snapshot,
    open(url: string) {
      if (new URL(url).origin !== origin) {
        throw new Error(`Можно открывать только адреса ${origin}`);
      }
      return act(() => page.goto(url), snapshot);
    },
    click: (ref: string) => act(() => page.getByRef(ref).click()),
    type: (ref: string, text: string, submit: boolean) =>
      act(async () => {
        await page.getByRef(ref).fill(text);
        if (submit) await page.keyboard.press("Enter");
      }),
    press: (key: string) => act(() => page.keyboard.press(key)),
    wait: (seconds: number) => act(() => page.waitForTimeout(seconds * 1000)),
    answer(accept: boolean, text?: string) {
      if (!dialog) throw new Error("Сейчас нет открытого окна браузера.");
      const current = dialog;
      dialog = null;
      return settle(() => (accept ? current.accept(text) : current.dismiss()));
    },
  };
}

export type Site = ReturnType<typeof control>;
