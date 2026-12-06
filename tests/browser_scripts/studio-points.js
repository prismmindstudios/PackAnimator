(points) => {
  const svg = document.querySelector('#packs rip-pack').animator.svg;
  return points.map(([x, y]) => {
    const point = svg.createSVGPoint();
    point.x = x;
    point.y = y;
    const screen = point.matrixTransform(svg.getScreenCTM());
    return [screen.x, screen.y];
  });
};
