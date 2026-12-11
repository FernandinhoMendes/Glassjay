// Glass build: PostCSS plugin behind the "Original" theme (Settings → Appearance → Theme).
// It rewrites src/glass/glass.css at build time so the rules that restyle Grayjay's own screens
// only apply while Original is off:  .x [class*="_y_"]  →  :where(:root:not([data-glass-original="on"])) .x [class*="_y_"]
// :where() adds no specificity, so the cascade between rules is exactly as before.
// Rules that make the glass build's own features work stay on in every theme:
//  - selectors that only target our own components (.g-… classes, no Grayjay module classes),
//  - rules for the floating pill, the TV layout, the video page and the docked sidebar
//    (data-glass-nav / -layout / -video / -keep-sidebar),
//  - anything between  /* g-keep:start */  and  /* g-keep:end */  comments.
// glass.css itself is never changed on disk.
const OFF = ':not([data-glass-original="on"])';
const FEATURE_ATTR = /data-glass-(nav|layout|video|keep-sidebar)/;
// Grayjay's own elements: its CSS-module classes (_name_hash), its root containers, or a selector
// that starts at the page itself (html, body, *, ::scrollbar…).
const GRAYJAY_TARGET = /\[class[*^|~$]?=|\.root-(content|container)\b|^\s*(html|body|\*|::|:root\s*(\*|::))/;
// Our own components: g-…, ga-… (Appearance page), gb-… (boot splash) classes and ids.
const OWN = /[.#](g[a-z]{0,2}-[\w-]+|ga\b)/;

// Classes the glass build only added onto Grayjay's own screens to restyle them (Settings cards,
// share/rating/sync cards, glows): treated like Grayjay's classes, so Classic shows them plain.
// The Appearance page (.ga-…) inside Settings is ours and stays styled.
// Settings (.g-settings, .g-set-*) is NOT here: Classic keeps its layout so switching theme doesn't
// move things around; original.css flattens its look instead.
const RESTYLE_WRAPPER = /\.g-(rating-pill|share|sync-[\w-]+|ambient[\w-]*|sb-sheen)\b/;

function keepSelector(sel) {
  if (RESTYLE_WRAPPER.test(sel) && !/\.ga-[\w-]+/.test(sel)) return false;
  if (FEATURE_ATTR.test(sel)) return true;
  // The Settings window keeps its layout in Classic (original.css flattens its look).
  if (/\.g-settings(-dialog)?\b/.test(sel)) return true;
  if (OWN.test(sel) && !GRAYJAY_TARGET.test(sel)) return true;
  return false;
}

function scope(sel) {
  const s = sel.trim();
  if (s.startsWith(':root')) return ':root:where(' + OFF + ')' + s.slice(5);
  if (/^html\b/.test(s)) return 'html:where(' + OFF + ')' + s.slice(4);
  return ':where(:root' + OFF + ') ' + s;
}

export default function glassOriginal() {
  return {
    postcssPlugin: 'glass-original',
    Once(root) {
      const file = root.source?.input?.file?.replace(/\\/g, '/') ?? '';
      if (!file.endsWith('/src/glass/glass.css')) return;
      let keep = false;
      let scoped = 0, kept = 0;
      const visit = (container) => {
        container.each((node) => {
          if (node.type === 'comment') {
            if (/g-keep:start/.test(node.text)) keep = true;
            else if (/g-keep:end/.test(node.text)) keep = false;
            return;
          }
          if (node.type === 'atrule') {
            if (/keyframes$/i.test(node.name) || node.name === 'font-face' || node.name === 'property') return;
            if (node.nodes) visit(node);
            return;
          }
          if (node.type !== 'rule' || keep) { if (node.type === 'rule') kept++; return; }
          // Rules that only define variables (--g-…) change nothing by themselves: keep them.
          if (node.nodes.every((d) => d.type !== 'decl' || d.prop.startsWith('--'))) return;
          const sels = node.selectors.map((s) => (keepSelector(s) ? s : (scoped++, scope(s))));
          node.selectors = sels;
        });
      };
      visit(root);
      root.append({ text: ` glass-original: ${scoped} selectors scoped, ${kept} rules kept by markers ` });
    },
  };
}
glassOriginal.postcss = true;
