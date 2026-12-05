/** Create independent polygon and polyline snapshots in material coordinates. */
export function computeFoilGeometry({ torn, jag, left, right, seam, flexibility, roughness }) {
  const count = torn.length;
  if (!count || jag.length !== count + 1) {
    throw new RangeError('Foil geometry requires a jag value for every seam vertex');
  }
  const top = [];
  const bottom = [];
  const curl = [];
  const edges = [];
  const folds = [];

  for (let i = 0; i <= count; i++) {
    const x = left + ((right - left) * i) / count;
    const cut = (i > 0 && torn[i - 1]) || (i < count && torn[i]);
    let neighbors = 0;
    for (let j = Math.max(0, i - 4); j < Math.min(count, i + 4); j++) {
      if (torn[j]) neighbors++;
    }
    const lift = cut ? (6 + neighbors * 2.7) * flexibility : 0;
    const y = seam + (cut ? jag[i] * roughness : 0);
    top.push([x, y - lift]);
    bottom.push([x, y + (cut ? 3 : 0)]);
    curl.push([x, y - lift - (cut ? (5 + neighbors * 0.8) * flexibility : 0)]);
  }

  // Each disconnected tear produces its own edge and closed underside polygon.
  for (let i = 0; i < count; ) {
    if (!torn[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j < count && torn[j]) j++;
    edges.push(top.slice(i, j + 1));
    folds.push([...curl.slice(i, j + 1), ...top.slice(i, j + 1).reverse()]);
    i = j;
  }

  return {
    progress: torn.filter(Boolean).length / count,
    upper: [[left, 60], [right, 60], ...top.reverse()],
    lower: [...bottom, [right, 350], [left, 350]],
    edges,
    folds,
  };
}
