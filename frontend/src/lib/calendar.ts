export function startOfDay(d: Date) {
  const copy = new Date(d)
  copy.setHours(0, 0, 0, 0)
  return copy
}
export function addDays(d: Date, n: number) {
  const copy = new Date(d)
  copy.setDate(copy.getDate() + n)
  return copy
}
export function dateKey(d: Date) {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}
export function isSameDay(a: Date, b: Date) { return dateKey(a) === dateKey(b) }
export function monthGrid(date: Date) {
  const first = new Date(date.getFullYear(), date.getMonth(), 1)
  const start = addDays(first, -first.getDay())
  return Array.from({ length: 42 }, (_, i) => addDays(start, i))
}
export function eventOnDay(event: { start_time: string; end_time: string }, day: Date) {
  return new Date(event.start_time) < addDays(startOfDay(day), 1) && new Date(event.end_time) >= startOfDay(day)
}
