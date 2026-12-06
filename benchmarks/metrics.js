export function summarize(samples) {
  if (!Array.isArray(samples) || samples.some((value) => !Number.isFinite(value) || value < 0)) {
    throw new TypeError('Expected finite nonnegative samples');
  }
  const values = [...samples].sort((a, b) => a - b);
  if (!values.length) return { count: 0, mean: null, p50: null, p95: null, max: null };
  const quantile = (p) => values[Math.ceil(values.length * p) - 1];
  return {
    count: values.length,
    mean: values.reduce((sum, value) => sum + value, 0) / values.length,
    p50: quantile(0.5),
    p95: quantile(0.95),
    max: values.at(-1),
  };
}

export function frameSummary(intervals) {
  const stats = summarize(intervals);
  return { ...stats, callbackFps: stats.mean > 0 ? 1000 / stats.mean : null };
}
