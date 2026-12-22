/** Samsung's own programs worth a place on Home, by app id. The rest are parts of the system. */
const samsung: Record<string, string> = {
  "org.tizen.netflix-app": "Netflix",
  "org.tizen.primevideo": "Prime Video",
  "com.samsung.tv.aria-video": "Apple TV",
  "com.samsung.tv.coba.setting": "Settings",
  "org.tizen.browser": "Internet",
  "com.samsung.tv.store": "Apps",
  "com.samsung.tv.gaminghub": "Gaming Hub",
};

// Installed from the store, but not something to open.
const hidden = ["2022ePop02.SmartTV", "h6D3hH79er.emanual"]; // shop demo, manual

// How a new Home is arranged; everything else follows.
const first = ["YouTube", "Netflix", "Spotify", "Prime Video", "Settings", "Apple TV"];

interface Listed {
  id: string;
  name: string;
  show: boolean;
}

/** The apps a person would open, out of some 400 programs the TV reports, with short names. */
export function homeApps<T extends Listed>(list: T[], self: string): T[] {
  return list
    .filter((a) => a.id !== self && (own(a.id) || (a.show && isFromStore(a.id) && hidden.indexOf(a.id) < 0)))
    .map((a) => ({ ...a, name: own(a.id) || a.name.split(/\s[-\u2013|]\s/)[0] || a.name }))
    .sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name));
}

function own(id: string): string | undefined {
  return Object.prototype.hasOwnProperty.call(samsung, id) ? samsung[id] : undefined;
}

/** Store apps have a ten-character package id, or a plain number on older TVs. */
function isFromStore(id: string): boolean {
  return /^(\w{10}\.\w+|\d{10,})$/.test(id) && !/^Halo/.test(id);
}

function rank(name: string): number {
  const i = first.indexOf(name);
  return i < 0 ? first.length : i;
}
