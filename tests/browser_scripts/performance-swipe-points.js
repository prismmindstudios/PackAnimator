/* Browser evaluation fixture. */
() => {
  const a = document.querySelector('#probe-pack').animator,
    s = a.svg;
  return [90, 190].map((x) => {
    const p = s.createSVGPoint();
    p.x = x;
    p.y = 126;
    const q = p.matrixTransform(s.getScreenCTM());
    return [q.x, q.y];
  });
};
