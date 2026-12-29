import { flushPromises, mount } from "@vue/test-utils";
import { expect, test, vi } from "vitest";
import App from "./App.vue";

vi.mock("./trpc.ts", () => ({
  trpc: {
    game: {
      create: { mutate: () => Promise.resolve({ code: "c0de" }) },
      watch: {
        subscribe: ({ code }: { code: string }) => [
          { code, createdAt: "2026-12-29" },
        ],
      },
    },
  },
}));

test("creates a game and shows the game it watches", async () => {
  const wrapper = mount(App);
  await wrapper.get("button").trigger("click");
  await flushPromises();
  expect(wrapper.get("p").text()).toBe("c0de 2026-12-29");
});
