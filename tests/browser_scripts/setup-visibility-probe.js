/* global EffectManager, HoverEffect */
() => {
  const root = document.createElement('div');
  root.style.cssText = 'position:fixed;top:10px;left:10px;width:60px;height:60px';
  document.body.append(root);
  const manager = new EffectManager(root, {
    reducedMotion: false,
  });
  manager.use(new HoverEffect());
  manager.start();
  window.visibilityProbe = {
    root,
    manager,
  };
};
