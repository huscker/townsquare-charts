interface Window {
  RUNTIME_CONFIG?: {
    wsUrl?: string;
    defaultLanguage?: import("./i18n/index.ts").Locale;
  };
}
