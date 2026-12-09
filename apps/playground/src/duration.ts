const UNITS = [["s", 1], ["mins", 60], ["hrs", 3600], ["d", 86400]] as const;


export function formatDuration(seconds: number): string {
  const total = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  for (let i = 0; ; i++) {
    const [unit, size] = UNITS[i]!;
    const value = Math.round((total / size) * 100) / 100;
    const next = UNITS[i + 1];
    if (!next || value * size < next[1]) return `${value.toFixed(2)} ${unit}`;
  }
}
