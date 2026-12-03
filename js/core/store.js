// The page's state in one place: a plain object, changed through set(), which tells the listeners what changed. No page, no data
// loading: a listener is a function the page gives it. quiet() changes the state without telling anyone, for a change that is
// followed at once by a set() (a new study is looked up before it is shown).
export function createStore(initial) {
  const state = { ...initial };
  const listeners = [];
  return {
    state,
    set(patch) { Object.assign(state, patch); for (const listen of listeners) listen(patch, state); },
    quiet(patch) { Object.assign(state, patch); },
    on(listen) { listeners.push(listen); },
  };
}
