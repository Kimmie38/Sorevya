/** Age in whole years on today's UK date. */
export function ageOn(dob: string, today = new Date()) {
  const uk = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(today); // YYYY-MM-DD
  const [ty, tm, td] = uk.split("-").map(Number);
  const [by, bm, bd] = dob.split("-").map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}
