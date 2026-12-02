import { buildIndex, matchAll, matchOne, parseName, guessForm } from './matcher.js';

const FORM_LABELS = { TABLET: '💊 أقراص', CAPSULE: '💊 كبسولات', SYRUP: '🧴 شراب / معلّق / محلول', CREAM: '🧴 كريم / مرهم / جل', DROPS: '💧 قطرة / بخاخ', INJ: '💉 حقن / أمبولات / فيالات', SUPP: 'لبوس / تحاميل', POWDER: 'بودرة / أكياس', OTHER: 'أخرى' };
const LEGAL_LABELS = { OTC: '🟢 بدون وصفة (OTC) — ينفع أونلاين', RX: '🔴 يحتاج وصفة طبية — لا يُعرض أونلاين', NONDRUG: '🟣 غير مسجّل كدواء (مكمل / تجميل / عناية غالبًا)' };
const legalOf = r => !r.match.best || r.match.status === 'none' ? 'NONDRUG' : (/OTC/i.test(r.match.best.legal || '') ? 'OTC' : 'RX');
const ATC2 = { A02: 'أدوية الحموضة والقرحة', A03: 'تقلصات الجهاز الهضمي', A06: 'ملينات', A07: 'إسهال ومطهرات معوية', A10: 'السكري', A11: 'فيتامينات', A12: 'معادن (كالسيوم...)', A04: 'مضادات القيء',
  B01: 'مضادات التجلط', B03: 'أنيميا (حديد / B12)', B05: 'محاليل وريدية', C01: 'أدوية القلب', C02: 'الضغط', C03: 'مدرات البول', C07: 'الضغط (بيتا بلوكر)', C08: 'الضغط (حاصرات الكالسيوم)', C09: 'الضغط (ACE / ARB)', C10: 'الكوليسترول والدهون', C05: 'البواسير والدوالي',
  D01: 'فطريات جلدية', D06: 'مضادات حيوية جلدية', D07: 'كورتيزون موضعي', D10: 'حب الشباب', D11: 'جلدية أخرى', D02: 'مرطبات وواقيات جلد', D08: 'مطهرات جلد',
  G01: 'مطهرات نسائية', G02: 'نسائية أخرى', G03: 'هرمونات جنسية / منع حمل', G04: 'مسالك بولية',
  H02: 'كورتيزون (جهازي)', H03: 'الغدة الدرقية', J01: 'مضادات حيوية', J02: 'مضادات فطريات', J05: 'مضادات فيروسات', J07: 'لقاحات',
  L01: 'أورام', L04: 'مثبطات مناعة', M01: 'مسكنات ومضادات التهاب (NSAIDs)', M02: 'مسكنات موضعية للعضلات', M03: 'باسطات عضلات', M04: 'النقرس', M05: 'هشاشة العظام',
  N02: 'مسكنات وخافضات حرارة', N03: 'الصرع', N05: 'أدوية نفسية (مهدئات / مضادات ذهان)', N06: 'مضادات اكتئاب ومنشطات', N07: 'جهاز عصبي أخرى', N01: 'تخدير',
  P01: 'طفيليات', P02: 'ديدان', R01: 'أنف (احتقان / بخاخات)', R02: 'الحلق', R03: 'الربو والجهاز التنفسي', R05: 'الكحة والبرد', R06: 'الحساسية (مضادات هستامين)', S01: 'عيون', S02: 'أذن', V03: 'أخرى علاجية' };
const ATC1 = { A: 'جهاز هضمي واستقلاب', B: 'دم', C: 'قلب وأوعية', D: 'جلدية', G: 'مسالك ونسائية', H: 'هرمونات', J: 'مضادات عدوى', L: 'أورام ومناعة', M: 'عضلات وعظام', N: 'جهاز عصبي', P: 'طفيليات', R: 'جهاز تنفسي', S: 'عيون وأذن', V: 'متنوعة' };
const classOf = r => { const a = (r.match.best && r.match.status !== 'none' && r.match.best.atc1 || '').toUpperCase(); if (!a) return ''; return ATC2[a.slice(0, 3)] || ATC1[a[0]] || ''; };
const formOf = r => r._form || (r._form = parseName(r.name).form || (r.match.best && guessForm(r.match.best.form || '')) || (/INHALER|EVOHALER|DISKUS|TURBUHALER/i.test(r.name) ? 'DROPS' : null) || 'OTHER');

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = n => (n == null || isNaN(n)) ? '—' : (+n).toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

let index = null, drugs = [], rows = [], meta = {}, shown = 200;
const overrides = lsGet('dh_overrides', {});          // dealerCode -> drug key (confirmed by you)
const key = d => d.reg + '|' + d.ref;

async function init() {
  try {
    const r = await fetch('data/sfda_drugs.json');
    drugs = await r.json();
    index = buildIndex(drugs);
    $('#status').textContent = `✓ تم تحميل قاموس SFDA: ${drugs.length.toLocaleString()} صنف مسجّل. ارفع إكسل الوكيل للبدء.`;
    const last = lsGet('dh_last', null);
    if (last && last.rows?.length) showList(last);
  } catch (e) {
    $('#status').textContent = '⚠ تعذّر تحميل قاموس SFDA: ' + e.message;
  }
}

function parseWorkbook(buf) {
  const wb = XLSX.read(buf, { type: 'array', cellDates: true });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const a = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });
  const hi = a.findIndex(r => r.some(c => /^item\s*code$/i.test(String(c || '').trim())));
  if (hi < 0) throw new Error('مش لاقي صف العناوين (ITEM CODE) في الملف');
  const H = a[hi].map(c => String(c || '').trim().toUpperCase());
  const col = re => H.findIndex(h => re.test(h));
  const c = { code: col(/^ITEM\s*CODE/), name: col(/ITEM[_ ]NAME/), price: col(/SALE\s*PRICE|PRICE/), disc: col(/DISC/), qty: col(/ORDER\s*QTY|QTY/) };
  const title = a.slice(0, hi).flat().find(x => typeof x === 'string' && x.trim()) || '';
  const dateCell = a.slice(0, hi).flat().find(x => x instanceof Date);
  const out = [];
  for (const r of a.slice(hi + 1)) {
    if (r[c.code] == null || !r[c.name]) continue;
    out.push({ code: String(r[c.code]).trim(), name: String(r[c.name]).trim(), price: +r[c.price] || 0, disc: +r[c.disc] || 0, qty: +r[c.qty] || 0 });
  }
  return { rows: out, title, date: dateCell ? `${dateCell.getFullYear()}-${String(dateCell.getMonth() + 1).padStart(2, '0')}-${String(dateCell.getDate()).padStart(2, '0')}` : '' };
}

function applyOverrides() {
  const byKey = new Map(drugs.map(d => [key(d), d]));
  for (const r of rows) {
    const k = overrides[r.code];
    if (k && byKey.has(k)) { r.match.best = byKey.get(k); r.match.status = 'auto'; r.match.confirmed = true; }
  }
}

async function loadFile(file) {
  $('#status').textContent = 'جاري قراءة الملف والمطابقة…';
  await new Promise(r => setTimeout(r, 30));
  const parsed = parseWorkbook(await file.arrayBuffer());
  parsed.fileName = file.name; parsed.savedAt = new Date().toISOString();
  showList(parsed);
}

function saveList() {
  lsSet('dh_last', { title: meta.title, date: meta.date, fileName: meta.fileName, savedAt: meta.savedAt,
    rows: rows.map(r => ({ code: r.code, name: r.name, price: r.price, disc: r.disc, qty: r.qty })) });
}
let saveT; const saveSoon = () => { clearTimeout(saveT); saveT = setTimeout(saveList, 400); };

function showList(parsed) {
  meta = parsed;
  rows = matchAll(index, parsed.rows);
  applyOverrides();
  const cnt = s => rows.filter(r => r.match.status === s).length;
  const when = parsed.savedAt ? new Date(parsed.savedAt).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' }) : '';
  $('#status').innerHTML = `${esc(parsed.title)} ${parsed.date ? '— ' + esc(parsed.date) : ''} <span class="k">· ${esc(parsed.fileName || '')} · اترفع ${esc(when)} · محفوظ في المتصفح</span> <button class="btn" id="clearList">🗑 مسح الملف</button>`;
  saveList();
  $('#summary').hidden = $('#filters').hidden = $('#tableWrap').hidden = $('#totals').hidden = false;
  $('#summary').innerHTML = [
    ['الأصناف', rows.length], ['✅ مطابق', cnt('auto')], ['⚠️ مراجعة', cnt('review')], ['❔ غير موجود', cnt('none')],
  ].map(([l, n]) => `<div class="pill"><b>${n.toLocaleString()}</b><span>${l}</span></div>`).join('');
  fillDropdowns();
  $('#exportXlsx').disabled = $('#exportPdf').disabled = false;
  shown = 200; render();
}

// Faceted multi-select filters. Each list's counts come from rows matching all the OTHER filters.
const FACETS = {
  status: { title: 'الحالة', get: r => r.match.status, label: v => ({ auto: '✅ مطابق', review: '⚠️ يحتاج مراجعة', none: '❔ غير موجود في SFDA' }[v] || v) },
  legal:  { title: 'العرض أونلاين', get: r => legalOf(r), label: v => LEGAL_LABELS[v] || v, quick: [['🛒 ينفع أونلاين', ['OTC', 'NONDRUG']]] },
  cls:    { title: 'الفئة العلاجية', get: r => classOf(r) || '— بدون فئة', search: true },
  form:   { title: 'الشكل الدوائي', get: r => formOf(r), label: v => FORM_LABELS[v] || v },
  agent:  { title: 'الوكيل', get: r => agentOf(r) || '— بدون وكيل', search: true },
  company:{ title: 'الشركة', get: r => companyOf(r) || '— بدون شركة', search: true },
};
const fsel = {}, fmode = {}, ffind = {};
for (const k in FACETS) { fsel[k] = new Set(); fmode[k] = 'in'; ffind[k] = ''; }

function passes(r, skip) {
  for (const k in FACETS) {
    if (k === skip || !fsel[k].size) continue;
    const has = fsel[k].has(FACETS[k].get(r));
    if (fmode[k] === 'in' ? !has : has) return false;
  }
  if ($('#fOrdered').checked && !(r.qty > 0)) return false;
  const q = $('#q').value.trim().toUpperCase();
  if (q) {
    const b = r.match.best;
    const hay = (r.code + ' ' + r.name + ' ' + (b ? [b.trade, b.sci, b.company?.en, agentOf(r), b.atc1, b.reg].join(' ') : '')).toUpperCase();
    if (!q.split(/\s+/).every(t => hay.includes(t))) return false;
  }
  return true;
}

function fillDropdowns() {
  for (const [k, f] of Object.entries(FACETS)) {
    const box = document.querySelector(`.ms[data-facet="${k}"]`);
    const wasOpen = box.querySelector('details')?.open;
    const list = rows.filter(r => passes(r, k));
    const m = new Map(); list.forEach(r => { const v = f.get(r); m.set(v, (m.get(v) || 0) + 1); });
    for (const v of fsel[k]) if (!m.has(v)) m.set(v, 0);
    const lab = f.label || (v => v);
    const n = fsel[k].size, ex = fmode[k] === 'ex';
    const sum = !n ? `${f.title}: الكل (${list.length})` : `${f.title}: ${ex ? '🚫 ما عدا ' : ''}${n === 1 ? lab([...fsel[k]][0]) : n + ' مختارة'}`;
    const items = [...m].sort((a, b) => b[1] - a[1]).filter(([v]) => !ffind[k] || String(lab(v)).toUpperCase().includes(ffind[k].toUpperCase()));
    box.innerHTML = `<details${wasOpen ? ' open' : ''}><summary class="${n ? (ex ? 'ex' : 'on') : ''}">${esc(sum)} ▾</summary><div class="pop">
      <div class="bar">
        <button class="btn" data-ms-all="${k}">☑ الكل</button>
        <button class="btn" data-ms-none="${k}">☐ مسح</button>
        <button class="btn ${ex ? 'exon' : ''}" data-ms-mode="${k}">${ex ? '🚫 وضع الاستثناء' : '✓ وضع الاختيار'}</button>
        ${(f.quick || []).map(([t, vals], qi) => `<button class="btn" data-ms-quick="${k}|${qi}">${t}</button>`).join('')}
      </div>
      ${f.search ? `<input class="find" data-ms-find="${k}" placeholder="🔍 ابحث في ${f.title}…" value="${esc(ffind[k])}">` : ''}
      <div class="list">${items.map(([v, c]) => `<label class="it${c ? '' : ' zero'}"><input type="checkbox" data-ms-k="${k}" value="${esc(v)}"${fsel[k].has(v) ? ' checked' : ''}> <span>${esc(lab(v))}</span><span class="n">${c}</span></label>`).join('') || '<div class="k">لا يوجد</div>'}</div>
    </div></details>`;
  }
}

function activeFilters() {
  return Object.keys(FACETS).filter(k => fsel[k].size).length + ($('#q').value.trim() ? 1 : 0) + ($('#fOrdered').checked ? 1 : 0);
}
function refilter() {
  shown = 200; fillDropdowns(); render();
  const n = activeFilters(), b = $('#clearFilters');
  b.classList.toggle('on', n > 0); b.textContent = n ? `🧹 مسح كل الفلاتر (${n})` : '🧹 مسح كل الفلاتر';
}
$('#clearFilters').addEventListener('click', () => {
  for (const k in FACETS) { fsel[k].clear(); fmode[k] = 'in'; ffind[k] = ''; }
  $('#q').value = ''; $('#fOrdered').checked = false; refilter();
});
document.addEventListener('change', e => {
  const k = e.target.dataset?.msK; if (!k) return;
  e.target.checked ? fsel[k].add(e.target.value) : fsel[k].delete(e.target.value); refilter();
});
document.addEventListener('click', e => {
  const t = e.target.closest('[data-ms-all],[data-ms-none],[data-ms-mode],[data-ms-quick]');
  if (t) {
    const d = t.dataset;
    if (d.msAll) { const k = d.msAll; document.querySelectorAll(`.ms[data-facet="${k}"] input[data-ms-k]`).forEach(i => fsel[k].add(i.value)); }
    if (d.msNone) { fsel[d.msNone].clear(); fmode[d.msNone] = 'in'; }
    if (d.msMode) fmode[d.msMode] = fmode[d.msMode] === 'in' ? 'ex' : 'in';
    if (d.msQuick) { const [k, qi] = d.msQuick.split('|'); fsel[k] = new Set(FACETS[k].quick[+qi][1]); fmode[k] = 'in'; }
    refilter(); return;
  }
  // close other open lists when clicking outside
  document.querySelectorAll('.ms details[open]').forEach(dt => { if (!dt.contains(e.target)) dt.open = false; });
});
document.addEventListener('input', e => {
  const k = e.target.dataset?.msFind; if (!k) return;
  ffind[k] = e.target.value; const pos = e.target.selectionStart; fillDropdowns();
  const inp = document.querySelector(`[data-ms-find="${k}"]`); inp.focus(); inp.setSelectionRange(pos, pos);
});

const agentOf = r => r.match.best?.agents?.[0]?.en || r.match.best?.agents?.[0]?.ar || '';
const companyOf = r => r.match.best?.company?.en || r.match.best?.company?.ar || '';
const net = r => r.price * (1 - r.disc);
const margin = r => { const p = +r.match.best?.price; return p > 0 && r.price ? (p - net(r)) / p * 100 : null; };

function visible() {
  let list = rows.filter(r => passes(r));
  const [key, dir] = ($('#sort').value || '').split('-');
  const val = { price: r => r.price, disc: r => r.disc, net: r => net(r), margin: r => margin(r), public: r => +r.match.best?.price || null, name: r => r.name };
  if (key) list = [...list].sort((a, b) => {
    const x = val[key](a), y = val[key](b);
    if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1;   // empty values last
    const c = typeof x === 'string' ? x.localeCompare(y) : x - y;
    return dir === 'desc' ? -c : c;
  });
  return list;
}

function links(r) {
  const b = r.match.best;
  const term = encodeURIComponent(b && r.match.status === 'auto' ? `${b.trade.replace(/\*/g, '')}` : r.name.replace(/\b\d+\s*[TC]\b/gi, '').trim());
  const g = s => `https://www.google.com/search?q=${encodeURIComponent('site:' + s + ' ')}${term}`;
  return `<div class="links">
    <a target="_blank" rel="noopener" href="https://www.noon.com/saudi-en/search/?q=${term}">Noon</a>
    <a target="_blank" rel="noopener" href="https://www.amazon.sa/s?k=${term}">Amazon.sa</a>
    <a target="_blank" rel="noopener" href="${g('nahdionline.com')}">النهدي</a>
    <a target="_blank" rel="noopener" href="${g('al-dawaa.com')}">الدواء</a>
    <a target="_blank" rel="noopener" href="https://www.google.com/search?tbm=shop&q=${term}">كل المتاجر</a></div>`;
}

function sfCell(r, i) {
  const b = r.match.best, st = r.match.status;
  const badge = { auto: r.match.confirmed ? '✔ مؤكَّد' : '✅ مطابق', review: '⚠️ راجع', none: '❔ غير موجود' }[st];
  if (!b) return `<span class="badge b-none">${badge}</span><div class="k">غالبًا مكمل/تجميل أو غير مسجّل كدواء</div>`;
  const ag = b.agents?.map(a => a.en || a.ar).filter(Boolean).join(' / ');
  const mf = b.manufs?.map(m => m.en || m.ar).filter(Boolean).join(' / ');
  let h = `<span class="badge b-${st}">${badge}</span> <span class="k">${r.match.score}</span><div class="sf"><span class="t">${esc(b.trade)}</span>
    <span class="k">مادة فعالة:</span> <span class="v">${esc(b.sci)}</span><br>
    <span class="k">الشكل:</span> <span class="v">${esc(b.form)} ${esc(b.strength || '')} ${esc(b.strengthUnit || '')}</span> · <span class="k">عبوة:</span> ${esc(b.pkg ?? '')} ${esc(b.pkgType || '')}<br>
    <span class="k">الوكيل:</span> <span class="v">${esc(ag || '—')}</span><br>
    <span class="k">الشركة:</span> <span class="v">${esc(b.company?.en || b.company?.ar || '—')}</span><br>
    <span class="k">مصنّع:</span> <span class="v">${esc(mf || '—')}</span><br>
    <span class="k">تسجيل:</span> <span class="v">${esc(b.reg)}${b.yr ? ' (' + b.yr + ')' : ''}</span> · <span class="k">${esc(b.auth)}</span> · <span class="k">${esc(b.legal)}</span> · ATC <span class="v">${esc(b.atc1 || '—')}</span></div>`;
  if (st !== 'auto' || r.match.confirmed) {
    const alts = r.match.alts;
    h += `<select class="alt" data-alt="${i}">` + alts.map((a, k) => `<option value="${k}"${a.drug === b ? ' selected' : ''}>${esc(a.drug.trade)} — ${esc((a.drug.sci || '').slice(0, 30))} (${a.score})</option>`).join('') + `</select> <button class="btn" data-confirm="${i}">✔ تأكيد</button>`;
  }
  return h;
}

function render() {
  const list = visible(), part = list.slice(0, shown);
  $('#tbl tbody').innerHTML = part.map(r => {
    const i = rows.indexOf(r), m = margin(r);
    return `<tr class="${r.qty > 0 ? 'ordered' : ''}" data-i="${i}">
      <td class="code">${esc(r.code)}</td><td class="nm">${esc(r.name)}<div class="tags"><span class="lg lg-${legalOf(r)}">${{ OTC: '🟢 OTC', RX: '🔴 وصفة', NONDRUG: '🟣 غير دوائي' }[legalOf(r)]}</span>${classOf(r) ? `<span class="cl">${esc(classOf(r))}</span>` : ''}</div></td>
      <td class="pc"><span class="${r.disc ? 'old' : ''}">${fmt(r.price)}</span></td>
      <td class="pc">${r.disc ? `<span class="disc">${(r.disc * 100).toFixed(0)}%</span>` : '—'}</td>
      <td class="pc"><span class="after">${fmt(net(r))}</span></td>
      <td class="pc"><input class="qty" type="number" min="0" value="${r.qty || ''}" data-qty="${i}" placeholder="0"></td>
      <td class="pc pay" data-line="${i}">${payCell(r)}</td>
      <td>${sfCell(r, i)}</td>
      <td class="num">${r.match.best ? fmt(r.match.best.price) : '—'}</td>
      <td class="num ${m != null ? (m >= 25 ? 'good' : m < 10 ? 'low' : '') : ''}">${m != null ? m.toFixed(0) + '%' : '—'}</td>
      <td>${links(r)}</td></tr>`;
  }).join('');
  $('#more').innerHTML = list.length > shown ? `<button class="btn" id="showMore">عرض المزيد (${(list.length - shown).toLocaleString()} متبقي)</button>` : `${list.length.toLocaleString()} صنف`;
  totals();
}

function payCell(r) {
  if (!(r.qty > 0)) return '<small>—</small>';
  const before = r.price * r.qty, after = net(r) * r.qty;
  return `<b>${fmt(after)}</b><small>${r.qty} × ${fmt(net(r))}</small>` +
    (r.disc ? `<small>بدل ${fmt(before)}</small><small class="save">وفّرت ${fmt(before - after)}</small>` : '');
}

function totals() {
  const o = rows.filter(r => r.qty > 0);
  const sum = o.reduce((s, r) => s + net(r) * r.qty, 0);
  const before = o.reduce((s, r) => s + r.price * r.qty, 0);
  $('#totals').innerHTML = `<span>أصناف مطلوبة: <b>${o.length}</b></span><span>عدد العلب: <b>${o.reduce((s, r) => s + r.qty, 0)}</b></span>` +
    `<span>قبل الخصم: <b>${fmt(before)}</b></span><span>الخصم: <b>${fmt(before - sum)}</b></span><span>هتدفع: <b class="big">${fmt(sum)}</b> ر.س</span>`;
}

document.addEventListener('input', e => {
  const i = e.target.dataset?.qty; if (i == null) return;
  const r = rows[+i]; r.qty = Math.max(0, +e.target.value || 0);
  e.target.closest('tr').classList.toggle('ordered', r.qty > 0);
  document.querySelector(`[data-line="${i}"]`).innerHTML = payCell(r);
  totals(); saveSoon();
});
document.addEventListener('change', e => {
  const i = e.target.dataset?.alt; if (i == null) return;
  const r = rows[+i]; r.match.best = r.match.alts[+e.target.value].drug; r.match.confirmed = false; render();
});
document.addEventListener('click', e => {
  const c = e.target.dataset?.confirm;
  if (c != null) {
    const r = rows[+c]; overrides[r.code] = key(r.match.best); lsSet('dh_overrides', overrides);
    r.match.status = 'auto'; r.match.confirmed = true; render();
  }
  if (e.target.id === 'showMore') { shown += 300; render(); }
  if (e.target.id === 'clearList' && confirm('مسح الملف المحفوظ والكميات؟')) { try { localStorage.removeItem('dh_last'); } catch {} location.reload(); }
});
['#q', '#fOrdered', '#sort'].forEach(s => $(s).addEventListener('input', refilter));
$('#file').addEventListener('change', e => e.target.files[0] && loadFile(e.target.files[0]).catch(err => { $('#status').textContent = '⚠ ' + err.message; }));

$('#exportXlsx').addEventListener('click', () => {
  const o = rows.filter(r => r.qty > 0);
  const aoa = [[meta.title || 'ORDER', meta.date || ''], [], ['ITEM CODE', 'ITEM_NAME', 'SALE PRICE', 'DISCOUNT %', 'NET', 'ORDER QTY', 'TOTAL', 'SFDA REG NO', 'SCIENTIFIC NAME', 'AGENT', 'LEGAL', 'CLASS']]
    .concat(o.map(r => [Number(r.code) || r.code, r.name, r.price, r.disc, +net(r).toFixed(2), r.qty, +(net(r) * r.qty).toFixed(2), r.match.best?.reg || '', r.match.best?.sci || '', agentOf(r), { OTC: 'OTC', RX: 'Prescription', NONDRUG: 'Non-drug' }[legalOf(r)], classOf(r)]));
  const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [{ wch: 10 }, { wch: 44 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 14 }, { wch: 30 }, { wch: 24 }];
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'ORDER');
  XLSX.writeFile(wb, `order_${new Date().toISOString().slice(0, 10)}.xlsx`);
});
$('#exportPdf').addEventListener('click', () => window.print());

init();
