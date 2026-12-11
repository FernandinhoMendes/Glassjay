// Glass build: interface language (English / Português (Portugal) / Español).
// Grayjay has its English text written straight into the components (and the setting names
// come from the C# backend), so instead of editing every component this translates the text
// as it appears on screen: each text node (and placeholder/title/aria-label) whose whole text
// matches an entry in the word list is swapped for the translation, and swapped back when the
// language returns to English. Only exact matches and a few fixed patterns (view counts,
// "x ago") are translated, so video titles, channel names and comments are left alone.
import { createEffect, on } from 'solid-js';
import { glass } from '../settings';
import { WORDS } from './words';
import { PLUGIN_WORDS } from './pluginWords';

export type Language = 'en' | 'pt-PT' | 'es';
type Lang = Exclude<Language, 'en'>;

const dict: Record<Lang, Map<string, string>> = { 'pt-PT': new Map(), es: new Map() };
for (const [en, pt, es] of [...WORDS, ...PLUGIN_WORDS]) {
  if (pt) dict['pt-PT'].set(en, pt);
  if (es) dict.es.set(en, es);
}

const UNITS: Record<Lang, Record<string, [string, string]>> = {
  'pt-PT': { second: ['segundo', 'segundos'], min: ['min', 'min'], hour: ['hora', 'horas'], day: ['dia', 'dias'], week: ['semana', 'semanas'], month: ['mês', 'meses'], year: ['ano', 'anos'] },
  es: { second: ['segundo', 'segundos'], min: ['min', 'min'], hour: ['hora', 'horas'], day: ['día', 'días'], week: ['semana', 'semanas'], month: ['mes', 'meses'], year: ['año', 'años'] },
};
const unitWord = (l: Lang, u: string, n: number) => (UNITS[l][u] ?? [u, u])[n === 1 ? 0 : 1];

const NUM = '([\\d.,]+\\s?[KMBkmb]?)';
const PATTERNS: [RegExp, (l: Lang, m: RegExpMatchArray) => string][] = [
  [new RegExp(`^${NUM} views?$`), (l, m) => `${m[1]} ${l === 'es' ? 'visualizaciones' : 'visualizações'}`],
  [new RegExp(`^${NUM} subscribers?$`), (l, m) => `${m[1]} ${l === 'es' ? 'suscriptores' : 'subscritores'}`],
  [new RegExp(`^${NUM} videos?$`), (l, m) => `${m[1]} ${l === 'es' ? 'vídeos' : 'vídeos'}`],
  [new RegExp(`^${NUM} viewers?$`), (l, m) => `${m[1]} ${l === 'es' ? 'espectadores' : 'espectadores'}`],
  [/^(\d+) (second|min|hour|day|week|month|year)s? ago$/, (l, m) => { const n = +m[1]; return l === 'es' ? `hace ${n} ${unitWord(l, m[2], n)}` : `há ${n} ${unitWord(l, m[2], n)}`; }],
  [/^in (\d+) (second|min|hour|day|week|month|year)s?$/, (l, m) => { const n = +m[1]; return l === 'es' ? `en ${n} ${unitWord(l, m[2], n)}` : `daqui a ${n} ${unitWord(l, m[2], n)}`; }],
];

let lang: Language = 'en';

/** Translate a whole UI string (or undefined if there's nothing to translate). */
export function translate(text: string, l: Language = lang): string | undefined {
  if (l === 'en') return undefined;
  const t = text.trim();
  if (!t || t.length > 600) return undefined;
  const hit = dict[l].get(t);
  if (hit !== undefined) return text.replace(t, hit);
  // "316 views • 3 years ago": translate each part; only if every part is known.
  if (t.includes(' • ')) {
    const parts = t.split(' • ').map((p) => translatePart(p, l));
    if (parts.every((p) => p !== undefined)) return text.replace(t, parts.join(' • '));
    return undefined;
  }
  const p = translatePart(t, l);
  return p !== undefined && p !== t ? text.replace(t, p) : undefined;
}
function translatePart(p: string, l: Lang): string | undefined {
  const hit = dict[l].get(p);
  if (hit !== undefined) return hit;
  for (const [re, fn] of PATTERNS) { const m = p.match(re); if (m) return fn(l, m); }
  if (/^[\d\s.,:/%+\-KMBkmb]+$/.test(p)) return p; // plain numbers stay as they are
  return undefined;
}
/** For code that builds text itself (toasts, dialogs): translated if known, otherwise as is. */
export const t = (text: string) => translate(text) ?? text;

// ---- on-screen translation ----
const ATTRS = ['placeholder', 'title', 'aria-label'];
// What each node showed in English, and what we put there (to tell our writes from the app's).
const textState = new WeakMap<Text, { en: string; shown: string }>();
const attrState = new WeakMap<Element, Record<string, { en: string; shown: string }>>();
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE', 'svg', 'SVG']);

function skipped(el: Element | null): boolean {
  for (let e = el, i = 0; e && i < 12; e = e.parentElement, i++) {
    if (SKIP.has(e.tagName) || (e as HTMLElement).isContentEditable) return true;
    const c = e.classList;
    if (c && (c.contains('g-mirror') || c.contains('g-no-i18n') || c.contains('g-backdrop'))) return true;
  }
  return false;
}

function doText(n: Text) {
  const s = textState.get(n);
  const cur = n.data;
  if (s && cur === s.shown) return;                       // our own write
  const en = cur;
  if (!/[A-Za-z]/.test(en)) { if (s) textState.delete(n); return; }
  const tr = translate(en);
  if (tr === undefined || tr === en) { if (s) textState.delete(n); return; }
  textState.set(n, { en, shown: tr });
  n.data = tr;
}
function doAttrs(el: Element) {
  let st = attrState.get(el);
  for (const a of ATTRS) {
    const cur = el.getAttribute(a);
    if (cur == null) continue;
    const s = st?.[a];
    if (s && cur === s.shown) continue;
    const tr = translate(cur);
    if (tr === undefined || tr === cur) { if (s) delete st![a]; continue; }
    if (!st) { st = {}; attrState.set(el, st); }
    st[a] = { en: cur, shown: tr };
    el.setAttribute(a, tr);
  }
}
function walk(root: Node) {
  if (root.nodeType === 3) { if (!skipped(root.parentElement)) doText(root as Text); return; }
  if (root.nodeType !== 1 && root.nodeType !== 11) return;
  if (root.nodeType === 1 && skipped(root as Element)) return;
  if (root.nodeType === 1) doAttrs(root as Element);
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: (n) => (n.nodeType === 1 && (SKIP.has((n as Element).tagName) || (n as Element).classList?.contains('g-mirror') || (n as Element).classList?.contains('g-no-i18n')) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (n.nodeType === 3) doText(n as Text); else doAttrs(n as Element);
  }
}
/** Put every translated node back to English. */
function restoreAll() {
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (n.nodeType === 3) { const s = textState.get(n as Text); if (s) { if ((n as Text).data === s.shown) (n as Text).data = s.en; textState.delete(n as Text); } }
    else { const st = attrState.get(n as Element); if (st) { for (const a in st) if ((n as Element).getAttribute(a) === st[a].shown) (n as Element).setAttribute(a, st[a].en); attrState.delete(n as Element); } }
  }
}

let observer: MutationObserver | undefined;
const pending = new Set<Node>();
let scheduled = false;
function flush() {
  scheduled = false;
  const nodes = [...pending]; pending.clear();
  observer?.takeRecords();
  for (const n of nodes) if (n.isConnected) walk(n);
  observer?.takeRecords();                                 // drop the records of our own writes
}
function queue(n: Node) { pending.add(n); if (!scheduled) { scheduled = true; queueMicrotask(flush); } }

function start() {
  if (observer) return;
  observer = new MutationObserver((recs) => {
    for (const r of recs) {
      if (r.type === 'characterData') queue(r.target);
      else if (r.type === 'attributes') queue(r.target);
      else for (const n of r.addedNodes) {
        const p = n.parentElement;
        if (p && (p.classList.contains('g-mirror') || p.classList.contains('g-backdrop-layer'))) continue;
        queue(n);
      }
    }
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  walk(document.body);
}
function stop() { observer?.disconnect(); observer = undefined; pending.clear(); }

/** Call once from a component that is always mounted. */
export function useInterfaceLanguage() {
  createEffect(on(() => glass.language, (l) => {
    const next = (l ?? 'en') as Language;
    if (next === lang && (next === 'en' || observer)) return;
    stop();
    restoreAll();
    lang = next;
    document.documentElement.lang = next === 'en' ? 'en' : next;
    if (next !== 'en') start();
  }));
}
