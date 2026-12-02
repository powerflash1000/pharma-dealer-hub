// Refreshes web/data/sfda_drugs.json from the public SFDA drug list API.
// Usage: node scripts/fetch-sfda.mjs   (Node 18+)
import fs from 'fs';
const BASE = 'https://oldsfda.sfda.gov.sa/GetDrugs.php';
const nm = o => (o ? o.nameEn || o.nameAr || '' : '');
const slim = d => ({
  reg: d.registerNumber, yr: d.registerYear, ref: d.referenceNumber, gtin: d.gtin, cert: d.certificateDate,
  trade: d.tradeName, tradeAr: d.tradeNameAr, sci: d.scientificName, sciAr: d.scientificNameAr,
  atc1: d.atcCode1, atc2: d.atcCode2, pkg: d.packageSize, size: d.size, sizeUnit: nm(d.sizeUnit),
  strength: d.strength || (d.drugCombinations || []).map(c => c.strengthValue).filter(Boolean).join(', '),
  strengthUnit: nm(d.strengthUnit) || (d.drugCombinations || []).map(c => nm(c.strengthUnit)).filter(Boolean).join(', '),
  combos: (d.drugCombinations || []).map(c => ({ sci: c.scientificName && (c.scientificName.nameEn || c.scientificName.name || ''), v: c.strengthValue, u: nm(c.strengthUnit) })),
  shelf: d.shelfLife, cif: d.cifPrice, wholesale: d.wholesalePrice, price: d.price, priceDate: d.publicPricingDate,
  form: nm(d.pharmaceuticalForm), formAr: d.pharmaceuticalForm?.nameAr || '', route: nm(d.administrationRoute), pkgType: nm(d.packageType),
  storage: nm(d.storageConditions), legal: nm(d.legalStatus), legalAr: d.legalStatus?.nameAr || '', mkt: nm(d.marketingStatus),
  auth: nm(d.authorizationStatus), authAr: d.authorizationStatus?.nameAr || '', dist: nm(d.distributionArea), type: nm(d.drugType),
  agents: (d.drugAgents || []).map(a => a.agent && { en: a.agent.nameEn, ar: a.agent.nameAr }).filter(Boolean),
  manufs: (d.drugManufacturers || []).map(m => m.manufacture && { en: m.manufacture.nameEn, ar: m.manufacture.nameAr }).filter(Boolean),
  company: d.company ? { en: d.company.nameEn, ar: d.company.nameAr } : null,
});
async function page(p) {
  for (let t = 0; t < 5; t++) {
    try {
      const r = await fetch(BASE, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'page=' + p });
      const j = await r.json();
      return j.data.result;
    } catch (e) { await new Promise(s => setTimeout(s, 1000 * (t + 1))); }
  }
  throw new Error('page ' + p + ' failed');
}
const first = await page(1);
const all = {};
const add = rs => rs.forEach(d => { all[d.registerNumber + '|' + d.referenceNumber] = slim(d); });
add(first.results);
const q = Array.from({ length: first.pageCount - 1 }, (_, i) => i + 2);
const worker = async () => { while (q.length) { add((await page(q.shift())).results); await new Promise(s => setTimeout(s, 100)); } };
await Promise.all([worker(), worker(), worker()]);
const out = Object.values(all);
if (out.length < first.rowCount * 0.97) throw new Error(`only ${out.length}/${first.rowCount} rows — refusing to overwrite`);
fs.mkdirSync('web/data', { recursive: true });
fs.writeFileSync('web/data/sfda_drugs.json', JSON.stringify(out));
console.log('saved', out.length, 'drugs');
