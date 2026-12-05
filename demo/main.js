import options from './config.js';
import '../src/browser.js';
document.querySelector('#first').config = options;
document.querySelector('#second').config = {
  ...options,
  cards: [options.cards[1]],
  theme: { ...options.theme, foilColor: '#45b6d0' },
};

document
  .querySelector('#layout')
  .addEventListener('change', (e) => document.querySelector('#first').setLayout(e.target.value));
