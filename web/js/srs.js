// Simple spaced review (Leitner boxes). card = { box, due } ; box 0 = must see again now.
export const DAY = 86400000;
const DAYS = [0, 1, 2, 4, 8, 16, 32, 64];

export function grade(card, ok, now = Date.now()) {
  const box = ok ? Math.min((card ? card.box : 0) + 1, DAYS.length - 1) : 0;
  return { box, due: now + DAYS[box] * DAY };
}

export const isDue = (card, now = Date.now()) => !!card && card.due <= now;

// due cards first (oldest first), then up to nNew never-seen ones, at most max in all
export function pickSession(ids, state, now, nNew, max) {
  const due = ids.filter((id) => isDue(state[id], now)).sort((a, b) => state[a].due - state[b].due);
  const fresh = ids.filter((id) => !state[id]).slice(0, nNew);
  return [...due, ...fresh].slice(0, max);
}

export const known = (ids, state) => ids.filter((id) => state[id] && state[id].box >= 2).length;
