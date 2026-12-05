/* Browser evaluation fixture. */
async () => {
  for (let i = 0; i < 6; i++) await new Promise((r) => requestAnimationFrame(r));
};
