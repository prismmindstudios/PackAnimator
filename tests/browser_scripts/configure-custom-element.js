/* Browser evaluation fixture. */
() => {
  const el = document.createElement('rip-pack');
  el.setAttribute(
    'config',
    JSON.stringify({
      cards: [
        {
          id: 'custom',
          name: 'Custom',
        },
      ],
    })
  );
  document.body.append(el);
  window.custom = el;
};
