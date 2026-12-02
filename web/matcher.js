// Matches dealer item names (e.g. "ZINOPRIL 20 MG TABLETS 28T") to SFDA registered drugs.
// Pure ES module: works in the browser and in Node (for tests).

const FORM_WORDS = {
  TABLET: ['TABLET', 'TABLETS', 'TAB', 'TABS', 'T', 'F.C.TABLETS', 'TABLETS.', 'CAPLET', 'CAPLETS', 'LOZENGES', 'CHEWABLE', 'EFFERVESCENT'],
  CAPSULE: ['CAPSULE', 'CAPSULES', 'CAPS', 'CAP', 'C'],
  SYRUP: ['SYRUP', 'SUSPENSION', 'SOLUTION', 'ELIXIR', 'LIQUID', 'SUSP'],
  CREAM: ['CREAM', 'OINTMENT', 'GEL', 'LOTION', 'PASTE', 'EMULSION', 'SHAMPOO'],
  DROPS: ['DROPS', 'DROP', 'SPRAY', 'NASAL', 'EYE', 'EAR'],
  INJ: ['INJ', 'INJECTION', 'AMP', 'AMPOULE', 'VIAL', 'INFUSION', 'PEN', 'SYRINGE'],
  SUPP: ['SUPP', 'SUPPOSITORIES', 'SUPPOSITORY', 'PESSARY'],
  POWDER: ['POWDER', 'SACHET', 'SACHETS', 'GRANULES'],
};
const WORD2FORM = {};
for (const [f, ws] of Object.entries(FORM_WORDS)) for (const w of ws) WORD2FORM[w] = f;

const NOISE = new Set(['FILM', 'COATED', 'C.TABLETS', 'F.C', 'FC', 'ORAL', 'FOR', 'IV', 'I.V', 'IM', 'AND', 'WITH', 'PVT', 'PK', 'PACK', 'OF', 'THE', 'IN', 'W/V', 'W/W', 'S', 'X', 'USE', 'ADULT', 'PEDIATRIC', 'JUNIOR', 'FORTE']);

export function normalize(s) {
  return String(s || '')
    .toUpperCase()
    .replace(/[*()\[\],;]/g, ' ')
    .replace(/(\d)\s*(MG|MCG|UG|GM|G|ML|IU|%|MMOL|L)\b/g, '$1$2 ')      // 20 MG -> 20MG
    .replace(/(\d+)\s*(T|C|CAPS|TABS|AMP|S)\b/g, '$1$2')                 // 28 T -> 28T
    .replace(/\s+/g, ' ')
    .trim();
}

// Splits a name into: brand tokens, strength numbers, form, pack count
export function parseName(raw) {
  let n = normalize(raw);
  const toks = n.split(' ').filter(Boolean);
  if (toks.length > 2 && /^[A-Z]$/.test(toks[0])) toks.shift();     // dealer prefix like "A AMBAFEN" 
  const brand = [];
  const strengths = [];
  let form = null;
  let pack = null;
  let hitStop = false;
  for (const t of toks) {
    const m = t.match(/^(\d+(?:\.\d+)?)(MG|MCG|UG|GM|G|ML|IU|%|MMOL|L)?$/);
    const pk = t.match(/^(\d+)(T|C|CAPS|TABS|AMP|S)$/);
    if (pk) { pack = +pk[1]; hitStop = true; if (!form && /^(T|TABS)$/.test(pk[2])) form = 'TABLET'; if (!form && /^(C|CAPS)$/.test(pk[2])) form = 'CAPSULE'; if (!form && pk[2] === 'AMP') form = 'INJ'; continue; }
    if (m) { hitStop = true; if (m[2]) strengths.push(m[1] + (m[2] === 'GM' ? 'G' : m[2])); else strengths.push(m[1]); continue; }
    const f = WORD2FORM[t.replace(/\.$/, '')];
    if (f && t.length > 1) { hitStop = true; if (!form) form = f; continue; }
    if (NOISE.has(t)) { hitStop = true; continue; }
    if (!hitStop) brand.push(t);
  }
  return { brand, strengths, form, pack, norm: n };
}

function numsOf(s) {
  return (String(s || '').toUpperCase().match(/\d+(?:\.\d+)?/g) || []).map(x => String(+x));
}

export function buildIndex(drugs) {
  const byTok = new Map();
  const items = drugs.map((d, i) => {
    const p = parseName(d.trade);
    const nums = new Set([
      ...numsOf(d.strength),
      ...numsOf(d.trade),
      ...(d.combos || []).flatMap(c => numsOf(c.v)),
      ...(d.size != null ? [String(+d.size)] : []),
    ]);
    const form = d.form ? (WORD2FORM[d.form.toUpperCase().split(/[ ,]/)[0]] || guessForm(d.form)) : p.form;
    const it = { i, d, p, nums, form };
    const keys = new Set(p.brand.length ? [p.brand[0]] : []);
    if (p.brand.length > 1) keys.add(p.brand.slice(0, 2).join(' '));
    for (const k of keys) { if (!byTok.has(k)) byTok.set(k, []); byTok.get(k).push(it); }
    return it;
  });
  return { byTok, items };
}

export function guessForm(f) {
  const s = f.toUpperCase();
  if (s.includes('TABLET')) return 'TABLET';
  if (s.includes('CAPSULE')) return 'CAPSULE';
  if (/SYRUP|SUSPENSION|SOLUTION|LIQUID|ELIXIR/.test(s)) return /INJECT|INFUSION/.test(s) ? 'INJ' : 'SYRUP';
  if (/CREAM|OINTMENT|GEL|LOTION|PASTE/.test(s)) return 'CREAM';
  if (/DROP|SPRAY/.test(s)) return 'DROPS';
  if (/INJECT|INFUSION/.test(s)) return 'INJ';
  if (/SUPPOS|PESSARY/.test(s)) return 'SUPP';
  if (/POWDER|GRANULE|SACHET/.test(s)) return 'POWDER';
  return null;
}

function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m || !n) return Math.max(m, n);
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

function candidates(index, q) {
  const out = new Map();
  const add = list => { for (const it of list || []) out.set(it.i, it); };
  if (!q.brand.length) return [];
  add(index.byTok.get(q.brand[0]));
  if (q.brand.length > 1) add(index.byTok.get(q.brand.slice(0, 2).join(' ')));
  if (!out.size && q.brand[0].length >= 5) {            // typo tolerance: similar first token
    for (const [k, list] of index.byTok) {
      if (Math.abs(k.length - q.brand[0].length) <= 1 && levenshtein(k, q.brand[0]) <= 1) add(list);
    }
  }
  return [...out.values()];
}

function score(q, it) {
  let s = 0;
  const qb = q.brand.join(' '), ib = it.p.brand.join(' ');
  if (qb === ib) s += 50;
  else if (q.brand[0] === it.p.brand[0]) s += q.brand.length > 1 && it.p.brand.length > 1 && q.brand[1] === it.p.brand[1] ? 45 : (q.brand.length === 1 || it.p.brand.length === 1 ? 32 : 18);
  else s += 22;                                   // typo-level match
  // strength
  const qn = [...new Set(q.strengths.flatMap(numsOf))];
  if (qn.length) {
    const hit = qn.filter(x => it.nums.has(x)).length;
    s += Math.round(30 * hit / qn.length);
    if (hit === 0) s -= 15;
  } else s += (!it.nums.size || qb === ib) ? 12 : 0;
  // overall token overlap (catches extra words like PLUS / FORTE / XR)
  const qt = new Set(q.norm.split(' ')), itt = new Set(it.p.norm.split(' '));
  let inter = 0; for (const t of qt) if (itt.has(t)) inter++;
  s += Math.round(14 * inter / Math.max(qt.size, itt.size));
  // form
  if (q.form && it.form) s += q.form === it.form ? 12 : -8;
  // pack size
  if (q.pack != null && it.d.pkg != null) s += +it.d.pkg === q.pack ? 10 : 0;
  return s;
}

export function matchOne(index, name) {
  const q = parseName(name);
  const cands = candidates(index, q)
    .map(it => ({ it, s: score(q, it) }))
    .sort((a, b) => b.s - a.s);
  if (!cands.length) return { status: 'none', score: 0, best: null, alts: [] };
  // collapse near-duplicates (same trade + strength) so "unique top" is meaningful
  const top = cands[0];
  const alts = cands.slice(0, 6).map(c => ({ score: c.s, drug: c.it.d }));
  const second = cands.find(c => c.it.d.reg !== top.it.d.reg && c.it.d.trade !== top.it.d.trade);
  const gap = second ? top.s - second.s : 99;
  let status = 'none';
  if (top.s >= 82 && gap >= 6) status = 'auto';
  else if (top.s >= 52) status = 'review';
  return { status, score: top.s, best: top.it.d, alts };
}

export function matchAll(index, rows, onProgress) {
  return rows.map((r, k) => {
    if (onProgress && k % 200 === 0) onProgress(k, rows.length);
    return { ...r, match: matchOne(index, r.name) };
  });
}
