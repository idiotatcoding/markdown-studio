const iso = (date: Date): string =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');

/** Fecha del dispositivo, no la de UTC: de noche pueden no coincidir. */
export const today = (): string => iso(new Date());

/** Lunes de la semana en curso, que termina en domingo. */
export function monday(): string {
  const date = new Date();
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return iso(date);
}
