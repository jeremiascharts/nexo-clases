export function parseStoredJson(rawValue, fallback) {
  if (rawValue == null) return fallback;
  try {
    const value = JSON.parse(rawValue);
    return value == null ? fallback : value;
  } catch {
    return fallback;
  }
}
