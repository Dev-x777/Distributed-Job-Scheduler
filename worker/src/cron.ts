export function parseCronField(field: string, max: number): number[] {
  if (field === '*') return Array.from({ length: max }, (_, i) => i);
  if (field.startsWith('*/')) {
    const step = parseInt(field.slice(2));
    if (isNaN(step) || step <= 0) return [];
    return Array.from({ length: Math.ceil(max / step) }, (_, i) => i * step);
  }
  return field.split(',').map(Number).filter(n => !isNaN(n));
}

export function cronMatchesTime(expression: string, now: Date): boolean {
  const parts = expression.trim().split(/\s+/);
  if (parts.length !== 5) return false;

  const [minField, hourField, domField, monField, dowField] = parts;

  const minutes = parseCronField(minField, 60);
  const hours = parseCronField(hourField, 24);
  const doms = parseCronField(domField, 32); // 1-31 handled via contains
  const months = parseCronField(monField, 13); // 1-12
  const dows = parseCronField(dowField, 7); // 0-6

  return (
    minutes.includes(now.getMinutes()) &&
    hours.includes(now.getHours()) &&
    doms.includes(now.getDate()) &&
    months.includes(now.getMonth() + 1) &&
    dows.includes(now.getDay())
  );
}

export function cronMatchesNow(expression: string): boolean {
  return cronMatchesTime(expression, new Date());
}
