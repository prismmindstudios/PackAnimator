() => {
  const host = document.createElement('div');
  document.body.append(host);
  const config = { tearMode: 'freeform', effects: { sound: false } };
  let events = 0;
  const mount = window.mountPack(host, { config });
  const first = mount.element.animator;
  mount.update({
    onEvent: (event) => {
      if (event.type === 'reset') events++;
    },
  });
  mount.update({ config });
  const same = first === mount.element.animator;
  mount.element.reset();
  mount.update({ config: { ...config, tearMode: 'profile' } });
  const updated =
    first.state === 'destroyed' && mount.element.animator.options.tearMode === 'profile';
  const last = mount.element.animator;
  mount.destroy();
  mount.destroy();
  const removed = host.childElementCount === 0;
  host.remove();
  return { same, updated, events, removed, destroyed: last.state === 'destroyed' };
};
