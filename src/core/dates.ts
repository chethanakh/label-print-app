/** Dates on labels are written YYYY.MM.DD. */
export function formatDate(date: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}.${two(date.getMonth() + 1)}.${two(date.getDate())}`;
}

/** The same day next month, or that month's last day if it is shorter. Null if `text` is not a real date. */
export function oneMonthAfter(text: string): string | null {
  const match = /^(\d{4})\.(\d\d)\.(\d\d)$/.exec(text);
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number) as [number, number, number];
  if (formatDate(new Date(year, month - 1, day)) !== text) return null;
  const lastDay = new Date(year, month + 1, 0).getDate();
  return formatDate(new Date(year, month, Math.min(day, lastDay)));
}

/** Changes one field. A complete manufacture date (MFD) also sets the expiry date (EXP). */
export function setField(record: Record<string, string>, key: string, value: string): Record<string, string> {
  const expiry = key === "MFD" && "EXP" in record ? oneMonthAfter(value) : null;
  return { ...record, [key]: value, ...(expiry && { EXP: expiry }) };
}
