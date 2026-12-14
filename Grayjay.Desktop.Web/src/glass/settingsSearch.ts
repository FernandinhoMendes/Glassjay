// Glass build: search in Settings, with forgiving matching.
// It works on what is on screen: every setting row (Grayjay's own and the Appearance cards) is
// scored against the typed words and the ones that don't match are hidden. Because it reads the
// rows' visible text, it matches whatever language the interface is in.
// Forgiving: case and accents are ignored, a word may be only partly typed ("notif"), and a typo or
// two is allowed ("notifcation", "apearance"). Every typed word has to be found somewhere in the row.

const HIDE = 'g-search-hide';

export function normalize(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}
const words = (s: string) => normalize(s).split(/[^a-z0-9]+/).filter(Boolean);

/** Edit distance, giving up early once it passes `max`. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let older: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      // swapped neighbours ("teh") count as one mistake
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, older[j - 2] + 1);
      cur[j] = v;
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    older = prev; prev = cur;
  }
  return prev[b.length];
}

/** How well one typed word matches one word of the text: 0 = no match. */
function wordScore(token: string, word: string): number {
  if (word === token) return 4;
  if (word.startsWith(token)) return 3;
  if (token.length >= 2 && word.includes(token)) return 2;
  // Typos: none allowed in very short words, one from 4 letters, two from 8.
  const allowed = token.length >= 8 ? 2 : token.length >= 4 ? 1 : 0;
  if (!allowed) return 0;
  // Compare with the start of the word too, so a half-typed word with a typo still matches.
  for (let len = Math.max(1, token.length - allowed); len <= Math.min(word.length, token.length + allowed); len++) {
    if (distance(token, word.slice(0, len), allowed) <= allowed) return 1;
  }
  return 0;
}

/** Score of a text for a query (0 = doesn't match). Every typed word must match some word of the text. */
export function fuzzyScore(query: string, text: string): number {
  const tokens = words(query);
  if (!tokens.length) return 1;
  const ws = words(text);
  let total = 0;
  for (const t of tokens) {
    let best = 0;
    for (const w of ws) { const s = wordScore(t, w); if (s > best) { best = s; if (s === 4) break; } }
    if (!best) return 0;
    total += best;
  }
  return total;
}

const show = (el: Element, on: boolean) => el.classList.toggle(HIDE, !on);

/**
 * Hides the settings in `root` that don't match `query`; an empty query shows everything again.
 * Returns how many rows match and the best one (to scroll to).
 */
export function filterSettings(root: HTMLElement, query: string): { matches: number; best?: HTMLElement } {
  const q = query.trim();
  if (!q) {
    root.querySelectorAll('.' + HIDE).forEach(el => el.classList.remove(HIDE));
    return { matches: 0 };
  }
  let matches = 0, bestScore = 0, best: HTMLElement | undefined;
  const consider = (el: HTMLElement, score: number) => { matches++; if (score > bestScore) { bestScore = score; best = el; } };

  // Grayjay's settings: groups (g-set-group) with a heading and rows.
  root.querySelectorAll<HTMLElement>('.g-set-group').forEach(group => {
    if (group.parentElement?.closest('.g-set-group')) return;            // nested groups are handled by their parent
    const head = (group.querySelector('.g-set-head')?.textContent ?? '') + ' ' + (group.querySelector('.g-set-desc')?.textContent ?? '');
    const headScore = fuzzyScore(q, head);
    let any = false;
    group.querySelectorAll<HTMLElement>('.g-set-rows > *').forEach(row => {
      if (row.querySelector('.g-set-rows')) { show(row, true); return; } // a nested group: its own rows are filtered
      if (!row.textContent?.trim()) { show(row, false); return; }
      const s = fuzzyScore(q, row.textContent);
      const on = s > 0 || headScore > 0;                                // a matching heading shows its whole group
      show(row, on);
      if (on) { any = true; consider(s > 0 ? row : group, s > 0 ? s + 1 : headScore); }
    });
    show(group, any);
  });

  // Appearance: each card (with the label above it) is one unit; inside a card made of rows, only matching rows stay.
  let anyGlass = false;
  // Searching for the section itself ("appearance") shows all of it.
  const wholeSection = fuzzyScore(q, root.querySelector('.ga > .ga-h')?.textContent ?? '') > 0;
  root.querySelectorAll<HTMLElement>('.ga .ga-card').forEach(card => {
    const label = card.previousElementSibling?.classList.contains('ga-label') ? card.previousElementSibling as HTMLElement : undefined;
    const labelScore = wholeSection ? 1 : fuzzyScore(q,(label?.textContent ?? '') + ' ' + (card.querySelector(':scope > .ga-label')?.textContent ?? ''));
    const rows = Array.from(card.querySelectorAll<HTMLElement>('.ga-row'));
    const rowScores = rows.map(r => fuzzyScore(q, r.textContent ?? ''));
    const cardScore = fuzzyScore(q, (label?.textContent ?? '') + ' ' + (card.textContent ?? ''));
    // Rows can be told apart only when the card is nothing but rows (the Video page card, for example).
    const onlyRows = rows.length > 0 && Array.from(card.children).every(c => c.classList.contains('ga-row'));
    const on = cardScore > 0 || labelScore > 0;
    show(card, on);
    if (label) show(label, on);
    rows.forEach((r, i) => show(r, !on || !onlyRows || labelScore > 0 || rowScores[i] > 0));
    if (on) {
      anyGlass = true;
      const bestRow = onlyRows ? rows[rowScores.indexOf(Math.max(...rowScores))] : undefined;
      consider(bestRow && Math.max(...rowScores) > 0 ? bestRow : card, Math.max(cardScore, labelScore) + 1);
    }
  });
  root.querySelectorAll<HTMLElement>('.ga > .ga-h, .ga > .ga-notice').forEach(el => show(el, el.classList.contains('ga-h') && anyGlass));
  root.querySelectorAll<HTMLElement>('.ga > .ga-reset').forEach(el => { const s = fuzzyScore(q, el.textContent ?? ''); show(el, s > 0); if (s > 0) consider(el, s); });
  root.querySelectorAll<HTMLElement>('.ga-off-note').forEach(el => show(el, false));

  return { matches, best };
}
