/* Browser evaluation fixture. */
async (source) => {
  const url = URL.createObjectURL(
    new Blob([source], {
      type: 'text/javascript',
    })
  );
  try {
    const m = await import(url);
    const el = document.createElement('rip-pack');
    document.body.append(el);
    await el.reveal();
    const state = el.state;
    el.remove();
    return {
      state,
      registered: customElements.get('rip-pack') === m.RipPack,
      pending: m.getFrameScheduler().pending,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
};
