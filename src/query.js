/** Replaces the current history entry's query: each named parameter is set to its value, or removed when the value is null. */
export function replaceQuery(params) {
  const url = new URL(window.location.href);
  for (const [name, value] of Object.entries(params)) {
    if (value === null) url.searchParams.delete(name);
    else url.searchParams.set(name, value);
  }
  window.history.replaceState(null, "", url);
}
