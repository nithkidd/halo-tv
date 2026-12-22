interface Saved {
  /** App ids in home-screen order; the first six are the dock. */
  order: string[];
  /** Channel ids. */
  favourites: string[];
  /** Channel ids, the last watched first. */
  recent: string[];
}

export function load<K extends keyof Saved>(key: K, fallback: Saved[K]): Saved[K] {
  try {
    const raw = localStorage.getItem("halo." + key);
    return raw ? (JSON.parse(raw) as Saved[K]) : fallback;
  } catch {
    return fallback;
  }
}

export function save<K extends keyof Saved>(key: K, value: Saved[K]): void {
  try {
    localStorage.setItem("halo." + key, JSON.stringify(value));
  } catch (e) {
    console.warn("Could not save", key, e);
  }
}
