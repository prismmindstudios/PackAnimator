/* Browser evaluation fixture. */
() =>
  Number(
    document
      .querySelector('#material-pack')
      .animator.$('reflection')
      .querySelector('stop')
      .getAttribute('stop-opacity')
  );
