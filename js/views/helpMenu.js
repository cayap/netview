// The Help menu at the foot of a larger screen: a button that opens a short list upward (Conventions, Interactivity, Symbols, Changelog). Choosing
// an item, a click elsewhere or Esc puts it away. Each item is still a button of notes.js, which opens its page; a narrow screen lists them flat in
// its Menu and has no Help button (netview.css).
//
// mountHelpMenu()
const $ = id => document.getElementById(id);

export function mountHelpMenu() {
  const wrap = $('helpWrap');
  const open = on => {
    if (on) wrap.dataset.open = ''; else delete wrap.dataset.open;
    $('helpBtn').setAttribute('aria-expanded', String(on));
  };
  $('helpBtn').addEventListener('click', () => open(!('open' in wrap.dataset)));
  $('helpMenu').addEventListener('click', e => { if (e.target.closest('button')) open(false); });
  document.addEventListener('click', e => { if (!wrap.contains(e.target)) open(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') open(false); });
}
