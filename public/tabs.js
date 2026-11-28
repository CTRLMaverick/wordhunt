// Game switcher: a row of circular tabs, plus the per-game colour theme (styles in themes.css).
export const GAMES = [
  { id: 'wordhunt', name: 'Word Hunt', ready: true },
  { id: 'anagrams', name: 'Anagrams', ready: true },
  { id: 'wordbites', name: 'Word Bites', ready: true },
  { id: 'mystery', name: 'Coming soon', ready: false },
];

// Browser UI colour. Keep in step with --felt in themes.css.
const THEME_COLORS = { wordhunt: '#356b2e', anagrams: '#503080', wordbites: '#1f4e8c', mystery: '#8c2a2f' };

// Static markup only (24x24, drawn with currentColor).
const ICONS = {
  // a swipe path through letters
  wordhunt: '<path d="M5 6l7 6-7 6M12 12h7"/><g fill="currentColor"><circle cx="5" cy="6" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="12" r="2"/></g>',
  // shuffle arrows
  anagrams: '<path d="M3 7h3c5 0 7 10 12 10h2M3 17h3c5 0 7-10 12-10h2M17.5 4L21 7l-3.5 3M17.5 14l3.5 3-3.5 3"/>',
  // joined tile pieces
  wordbites: '<rect x="3" y="4" width="8" height="8" rx="1.5"/><rect x="11" y="4" width="8" height="8" rx="1.5"/><rect x="11" y="14" width="8" height="8" rx="1.5"/>',
  // question mark
  mystery: '<path d="M8.5 8.5a3.5 3.5 0 1 1 5.2 3.1c-1.1.6-1.7 1.3-1.7 2.9"/><circle cx="12" cy="19" r="1.4" fill="currentColor" stroke="none"/>',
};

const icon = id => `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[id]}</svg>`;

export function renderTabs(activeId, onSelect) {
  const row = document.createElement('div');
  row.className = 'tab-row';
  row.setAttribute('role', 'tablist');
  row.setAttribute('aria-label', 'Choose a game');

  const buttons = GAMES.map(game => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `tab-btn tab-${game.id}`;
    b.dataset.game = game.id;
    b.setAttribute('role', 'tab');

    const circle = document.createElement('span');
    circle.className = 'tab-circle';
    circle.innerHTML = icon(game.id);
    const label = document.createElement('span');
    label.className = 'tab-label';
    label.textContent = game.name;
    b.append(circle, label);

    b.addEventListener('click', () => {
      const hadFocus = document.activeElement === b;
      mark(game.id);
      onSelect(game.id);
      // If onSelect redrew the screen, put keyboard focus back on the new copy of this tab.
      if (hadFocus && !b.isConnected) {
        queueMicrotask(() => document.querySelector(`.tab-btn[data-game="${game.id}"]`)?.focus({ preventScroll: true }));
      }
    });
    return b;
  });

  // Only the selected tab is in the Tab order; arrow keys move between the circles.
  function mark(id) {
    for (const b of buttons) {
      const on = b.dataset.game === id;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    }
  }

  // Arrows move focus only; Enter or Space selects (native button click).
  row.addEventListener('keydown', e => {
    const i = buttons.indexOf(e.target.closest('.tab-btn'));
    if (i < 0) return;
    const n = buttons.length;
    const next = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    buttons[next].focus();
  });

  mark(GAMES.some(g => g.id === activeId) ? activeId : GAMES[0].id);
  row.append(...buttons);
  return row;
}

export function applyTheme(id) {
  const theme = Object.hasOwn(THEME_COLORS, id) ? id : 'wordhunt';
  const first = !document.body.dataset.theme;
  document.body.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme]);
  // Transitions switch on after the first paint, so a reload does not fade in from green.
  if (first) requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('tab-ready')));
}
