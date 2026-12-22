/** Icon name -> accent colour, for the files found in icons-local/ at build time. */
declare const __ICONS__: Record<string, string>;

// How apps call themselves on the TV, where that differs from the icon's name.
const aliases: Record<string, string> = {
  appletv: "tv",
  applemusic: "music",
  applepodcasts: "podcasts",
  gallery: "photos",
  apps: "appstore",
  amazonprimevideo: "primevideo",
  disney: "disneyplus",
  max: "hbomax",
};

export function tvosIcon(name: string): { url: string; accent: string } | undefined {
  const key = name.toLowerCase().replace("+", "plus").replace(/[^a-z0-9]/g, "");
  const icon = aliases[key] || key;
  const accent = Object.prototype.hasOwnProperty.call(__ICONS__, icon) && __ICONS__[icon];
  return accent ? { url: `icons/${icon}.webp`, accent } : undefined;
}
