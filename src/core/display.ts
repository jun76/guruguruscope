// Round labels only. Paper geometry, media timings and automation data keep
// their original precision.
export function displayNumber(value: number) {
  return Math.round(value * 10) / 10
}
