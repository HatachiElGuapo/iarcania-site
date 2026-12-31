/**
 * Freno contra envíos en ráfaga: true = demasiados desde esa dirección. En
 * memoria a propósito: es un solo proceso y perder la cuenta al reiniciar no importa.
 */
export function throttle(max: number, windowMs: number) {
  const recent = new Map<string, number[]>();
  return (key: string): boolean => {
    const now = Date.now();
    if (recent.size > 5000) recent.clear();
    const hits = (recent.get(key) ?? []).filter((t) => now - t < windowMs);
    if (hits.length >= max) return true;
    recent.set(key, [...hits, now]);
    return false;
  };
}
