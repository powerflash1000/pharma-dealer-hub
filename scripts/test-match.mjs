import fs from 'fs';
import { buildIndex, matchAll } from '../web/matcher.js';
const drugs = JSON.parse(fs.readFileSync('data/sfda_drugs.json','utf8'));
const rows = JSON.parse(fs.readFileSync('/tmp/dealer.json','utf8'));
const t=Date.now(); const idx = buildIndex(drugs); const res = matchAll(idx, rows);
const c = {}; res.forEach(r=>c[r.match.status]=(c[r.match.status]||0)+1);
console.log('ms',Date.now()-t, c);
const show=(st,n)=>{ const l=res.filter(r=>r.match.status===st); for(let i=0;i<n;i++){ const r=l[Math.floor(i*l.length/n)]; if(!r) break; console.log(st, '|', r.name, '=>', r.match.best&&r.match.best.trade, '|', r.match.best&&r.match.best.sci, r.match.score); } };
show('auto',10); show('review',12); show('none',14);
