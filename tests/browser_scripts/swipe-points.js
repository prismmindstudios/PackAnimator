/* global animator */
([a, b]) => {
  const s = animator.svg;
  return [a, b].map((x) => {
    const p = s.createSVGPoint();
    p.x = x;
    p.y = 126;
    const q = p.matrixTransform(s.getScreenCTM());
    return [q.x, q.y];
  });
};
