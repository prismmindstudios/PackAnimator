/** A bounded grid of material cells. A cut removes adjacency across a grid edge. */
export const surfaceTearBounds = Object.freeze({ left: 88, right: 292, top: 60, bottom: 350 });

function surfaceClip(from, to, bounds) {
  let start = 0;
  let end = 1;
  for (const [origin, delta, min, max] of [
    [from.x, to.x - from.x, bounds.left, bounds.right],
    [from.y, to.y - from.y, bounds.top, bounds.bottom],
  ]) {
    if (!delta) {
      if (origin < min || origin > max) return null;
      continue;
    }
    const a = (min - origin) / delta;
    const b = (max - origin) / delta;
    start = Math.max(start, Math.min(a, b));
    end = Math.min(end, Math.max(a, b));
    if (end <= start) return null;
  }
  const at = (t) => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
  return [at(start), at(end)];
}

export class SurfaceTear {
  constructor({ segments = 48, resistance = 1 } = {}) {
    if (!Number.isInteger(segments) || segments < 8 || segments > 200)
      throw new RangeError('Surface segments must be 8–200');
    if (!Number.isFinite(resistance) || resistance < 1 || resistance > 3)
      throw new RangeError('Surface resistance must be 1–3');
    this.bounds = surfaceTearBounds;
    // Bound work and memory even for configurations with very high seam resolution.
    this.columns = Math.min(segments, 96);
    this.rows = Math.round((this.columns * 290) / 204);
    this.dx = 204 / this.columns;
    this.dy = 290 / this.rows;
    this.resistance = resistance;
    this.reset();
  }

  reset() {
    this.cuts = new Map();
    this.effort = new Map();
    this.length = 0;
    this.detachedFraction = 0;
    this.regions = this.partition();
  }

  get hasEffort() {
    return this.effort.size > 0 || this.cuts.size > 0;
  }

  get separated() {
    return this.detachedFraction >= 0.05;
  }

  get progress() {
    return this.separated ? 1 : Math.min(0.95, (this.length / 204) * 0.9);
  }

  // A horizontal edge H(x,y) joins (x,y) to (x+1,y). V joins (x,y) to (x,y+1).
  key(x, y, axis) {
    return `${axis}:${x}:${y}`;
  }

  point(x, y) {
    return [this.bounds.left + x * this.dx, this.bounds.top + y * this.dy];
  }

  addEdge(x, y, nx, ny) {
    const axis = x === nx ? 'v' : 'h';
    const a = Math.min(x, nx);
    const b = Math.min(y, ny);
    // The perimeter is already a free edge, not something that can be torn.
    if (axis === 'h' ? b === 0 || b === this.rows : a === 0 || a === this.columns) return 0;
    const key = this.key(a, b, axis);
    if (this.cuts.has(key)) return 0;
    const effort = (this.effort.get(key) ?? 0) + 1;
    if (effort < this.resistance) {
      this.effort.set(key, effort);
      return 0;
    }
    this.effort.delete(key);
    this.cuts.set(key, [
      this.point(a, b),
      this.point(a + (axis === 'h' ? 1 : 0), b + (axis === 'v' ? 1 : 0)),
    ]);
    this.length += axis === 'h' ? this.dx : this.dy;
    return 1;
  }

  trace(from, to) {
    if (![from.x, from.y, to.x, to.y].every(Number.isFinite))
      throw new TypeError('Surface points must be finite');
    const clipped = surfaceClip(from, to, this.bounds);
    if (!clipped) return { newSegments: 0, distance: 0 };
    const [a, b] = clipped;
    const ax = (a.x - this.bounds.left) / this.dx;
    const ay = (a.y - this.bounds.top) / this.dy;
    const bx = (b.x - this.bounds.left) / this.dx;
    const by = (b.y - this.bounds.top) / this.dy;
    const snap = (n, max) => Math.max(0, Math.min(max, Math.round(n)));
    let x = snap(ax, this.columns);
    let y = snap(ay, this.rows);
    const ex = snap(bx, this.columns);
    const ey = snap(by, this.rows);
    const sx = Math.sign(ex - x);
    const sy = Math.sign(ey - y);
    let newSegments = 0;
    // Traverse nearest-vertex cells at actual parametric crossing times. Resolve
    // exact corner ties consistently in both travel directions.
    while (x !== ex || y !== ey) {
      const tx = x === ex ? Infinity : (x + sx * 0.5 - ax) / (bx - ax);
      const ty = y === ey ? Infinity : (y + sy * 0.5 - ay) / (by - ay);
      const stepX = tx < ty - 1e-10 || (Math.abs(tx - ty) <= 1e-10 && sx > 0);
      const nx = x + (stepX ? sx : 0);
      const ny = y + (stepX ? 0 : sy);
      newSegments += this.addEdge(x, y, nx, ny);
      x = nx;
      y = ny;
    }
    if (newSegments) {
      this.regions = this.partition();
      const largest = Math.max(...this.regions.map((region) => region.cells));
      this.detachedFraction = 1 - largest / (this.columns * this.rows);
    }
    return { newSegments, distance: Math.hypot(b.x - a.x, b.y - a.y) };
  }

  // Flood-fill the remaining cell graph. Consecutive cells in each row become
  // rectangular polygons; the union is the exact region of this discrete mesh.
  partition() {
    const { columns: cols, rows } = this;
    const labels = new Int32Array(cols * rows).fill(-1);
    const regions = [];
    const queue = new Int32Array(labels.length);
    for (let seed = 0; seed < labels.length; seed++) {
      if (labels[seed] !== -1) continue;
      const id = regions.length;
      labels[seed] = id;
      queue[0] = seed;
      let head = 0;
      let tail = 1;
      let sumX = 0;
      let sumY = 0;
      const visit = (n, key) => {
        if (labels[n] !== -1 || this.cuts.has(key)) return;
        labels[n] = id;
        queue[tail++] = n;
      };
      while (head < tail) {
        const cell = queue[head++];
        const x = cell % cols;
        const y = Math.floor(cell / cols);
        sumX += x + 0.5;
        sumY += y + 0.5;
        if (x > 0) visit(cell - 1, this.key(x, y, 'v'));
        if (x + 1 < cols) visit(cell + 1, this.key(x + 1, y, 'v'));
        if (y > 0) visit(cell - cols, this.key(x, y, 'h'));
        if (y + 1 < rows) visit(cell + cols, this.key(x, y + 1, 'h'));
      }
      regions.push({ cells: tail, centroid: this.point(sumX / tail, sumY / tail), polygons: [] });
    }
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; ) {
        const id = labels[y * cols + x];
        let end = x + 1;
        while (end < cols && labels[y * cols + end] === id) end++;
        regions[id].polygons.push([
          this.point(x, y),
          this.point(end, y),
          this.point(end, y + 1),
          this.point(x, y + 1),
        ]);
        x = end;
      }
    }
    return regions;
  }

  snapshot() {
    return {
      bounds: { ...this.bounds },
      progress: this.progress,
      detachedFraction: this.detachedFraction,
      separated: this.separated,
      edges: Array.from(this.cuts.values(), (edge) => edge.map((p) => [...p])),
      regions: this.regions.map(({ cells, centroid, polygons }) => ({
        cells,
        centroid: [...centroid],
        polygons: polygons.map((polygon) => polygon.map((p) => [...p])),
      })),
    };
  }
}
