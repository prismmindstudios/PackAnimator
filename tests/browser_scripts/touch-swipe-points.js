/* global animator */
() =>
  [85, 292].map((x) => {
    const p = animator.svg.createSVGPoint();
    p.x = x;
    p.y = 126;
    const q = p.matrixTransform(animator.svg.getScreenCTM());
    return {
      x: q.x,
      y: q.y,
    };
  });
