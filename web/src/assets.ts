const byName = (files: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(files).map(([path, url]) => [
      path.replace(/^.*\/|\.png$/g, ""),
      url,
    ]),
  );

export const icons = byName(
  import.meta.glob<string>("./assets/icons/*.png", {
    eager: true,
    import: "default",
  }),
);

export const editionLogos = byName(
  import.meta.glob<string>("./assets/editions/*.png", {
    eager: true,
    import: "default",
  }),
);
