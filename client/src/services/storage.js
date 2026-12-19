// Thin, safe wrapper over localStorage. Nothing here talks to a server, so
// everything REVANTH ONE remembers in Phase 1 stays on this device.

const PREFIX = "revanth-one.";

export function loadJSON(key, fallback) {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed === null || parsed === undefined ? fallback : parsed;
  } catch (err) {
    console.warn("[storage] could not read " + key + ":", err.message);
    return fallback;
  }
}

export function saveJSON(key, value) {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch (err) {
    console.warn("[storage] could not write " + key + ":", err.message);
    return false;
  }
}

export function removeKey(key) {
  try {
    window.localStorage.removeItem(PREFIX + key);
  } catch (err) {
    console.warn("[storage] could not remove " + key + ":", err.message);
  }
}

export function clearAll() {
  try {
    const keys = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(PREFIX)) keys.push(k);
    }
    keys.forEach((k) => window.localStorage.removeItem(k));
    return keys.length;
  } catch (err) {
    console.warn("[storage] could not clear:", err.message);
    return 0;
  }
}
