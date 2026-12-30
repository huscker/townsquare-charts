import { expect, test } from "vitest";
import { createChat, roomOf } from "./chat.ts";

test("private rooms stay private and reading marks messages seen", () => {
  const chat = createChat(() => {});
  chat.send("Аня", [], "всем привет");
  chat.send("Аня", ["Борис"], "только Боре");
  chat.send("Борис", ["Аня", "Вика"], "нам троим");

  expect(chat.unread("Борис").map(roomOf)).toEqual(["площадь", "Аня, Борис"]);
  expect(chat.unread("Вика").map(({ text }) => text)).toEqual([
    "всем привет",
    "нам троим",
  ]);
  expect(chat.unread("Аня").map(roomOf)).toEqual(["Аня, Борис, Вика"]);
  expect(chat.unread("Борис")).toEqual([]);
});
