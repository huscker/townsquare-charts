import { createI18n } from "vue-i18n";
import en from "./en.ts";
import ru from "./ru.ts";

const messages = { en, ru };
export type Locale = keyof typeof messages;

const russian = new Intl.PluralRules("ru");
const russianForms: Partial<Record<Intl.LDMLPluralRule, number>> = {
  one: 0,
  few: 1,
};

export const i18n = createI18n({
  legacy: false,
  locale: "en",
  fallbackLocale: "en",
  messages,
  pluralRules: {
    ru: (choice) => russianForms[russian.select(choice)] ?? 2,
  },
});
