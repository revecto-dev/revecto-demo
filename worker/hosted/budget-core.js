/** Counts one request on `today` (a UTC date), starting over on a new date. `ok` is false past `limit`. */
export function nextBudget({ date, count } = {}, today, limit) {
  const next = date === today ? count + 1 : 1;
  return { state: { date: today, count: next }, ok: next <= limit };
}
