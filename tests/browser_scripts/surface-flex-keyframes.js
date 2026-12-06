/* global animator */
() =>
  animator.renderer.surfaceLayer.animations.map((animation) => {
    const frames = animation.effect.getKeyframes();
    const matrix = new DOMMatrix(frames[1].transform);
    return { count: frames.length, determinant: matrix.a * matrix.d - matrix.b * matrix.c };
  });
