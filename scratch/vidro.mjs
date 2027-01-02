// o painel do computador no Chrome, com o Tauri de mentira: layout antigo salvo, aba nova entra sozinha
import { abre, sleep } from './cdp.mjs';
import { writeFileSync } from 'node:fs';
const { cdp, run, shot, toca } = await abre(process.argv[2], 'vidro');
const token = (await (await fetch('http://localhost:8787/api/entrar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ frase: 'teste', financas: true }) })).json()).token;
const dieta = (await (await fetch('http://localhost:8787/api/entrar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ frase: 'teste' }) })).json()).token;
await cdp('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `const D = Date, falta = D.UTC(2027, 0, 19, 17, 5) - D.now(); window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + falta); } static now() { return D.now() + falta; } };
 const kv = JSON.parse(localStorage.kv ?? 'null') ?? { 'fin:token': ${JSON.stringify(token)}, 'sync:legado': '1', 'sync:token': ${JSON.stringify(dieta)}, layout: JSON.stringify([{ id: 'a', name: 'Academia', widgets: [{ id: 'x', type: 'fitToday', x: 0, y: 0, w: 4, h: 8 }] }, { id: 'g', name: 'Geral', widgets: ['clock','agenda','todo','habits','hardware','mixer','media','bluetooth','finBill','finCats','finTx','fitToday','fitBalance','fitWeightDay','fitWeightWeek','fitPlan','fitEaten'].map((type, i) => ({ id: 'g' + i, type, x: (i % 4) * 3, y: Math.floor(i / 4) * 2, w: 3, h: 2 })).slice(0, 8) }, { id: 'h', name: 'Saúde', widgets: ['fitToday','fitBalance','fitWeightDay','fitWeightWeek','fitPlan','fitEaten'].map((type, i) => i ? { id: 'h' + i, type, x: 4 + ((i - 1) % 2) * 4, y: Math.floor((i - 1) / 2) * 4 > 4 ? 4 : Math.floor((i - 1) / 2) * 4, w: 4, h: 4 } : { id: 'h0', type, x: 0, y: 0, w: 4, h: 8 }).slice(0, 5) }, { id: 'f', name: 'Finanças', widgets: [{ id: 'b', type: 'finBill', x: 0, y: 0, w: 4, h: 4 }] }]), 'migr:fit': '1', 'migr:fit3': '1', 'migr:fit4': '1', 'migr:peso': '1', 'migr:fin': '1', 'migr:fin2': '1' };
 let n = 0; if (localStorage.ui) kv.ui = localStorage.ui; window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
 window.__TAURI_INTERNALS__ = { metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main' } }, transformCallback: () => ++n, convertFileSrc: x => x, invoke: async (c, a) => { if (c === 'wallpaper_get') { const k = new OffscreenCanvas(1366, 768), x = k.getContext('2d'); const g = x.createLinearGradient(0, 0, 1366, 768); g.addColorStop(0, '#2b6cb0'); g.addColorStop(0.5, '#d97706'); g.addColorStop(1, '#9d174d'); x.fillStyle = g; x.fillRect(0, 0, 1366, 768); for (let i = 0; i < 40; i++) { x.fillStyle = ['#fde68a', '#34d399', '#f472b6', '#60a5fa'][i % 4]; x.beginPath(); x.arc((i * 211) % 1366, (i * 137) % 768, 18 + (i * 13) % 50, 0, 7); x.fill(); } return await (await k.convertToBlob()).arrayBuffer(); } if (c === 'kv_get') return kv[a.key] ?? null; if (c === 'kv_set') { kv[a.key] = a.value; localStorage.kv = JSON.stringify(kv); return null; } if (c === 'kv_prefix') return Object.entries(kv).filter(([k]) => k.startsWith(a.prefix)); if (/list$|^agenda$/.test(c)) return []; if (/^plugin:event/.test(c)) return ++n; return null; } };
` });

// o vidro do computador: cada superfície (widget, janela, véu) tem de ser igual na versão nova e na 0.6.0
const LE = `(() => { const fora = k => [...k].filter(x => !x.startsWith('svelte-') && x !== 'quebra').join('.'); const r = [];
  for (const e of document.querySelectorAll('body, body *')) { if (e.closest('svg')) continue; const s = getComputedStyle(e), vidro = s.backdropFilter !== 'none' || /\\b(glass|overlay|panel|veil|bg|dock)\\b/.test(e.className); if (!vidro) continue;
    r.push([e.tagName + '.' + fora(e.classList), s.backdropFilter, s.backgroundColor, s.backgroundImage.replace(/blob:[^"]*/g, 'blob'), s.borderTopWidth + ' ' + s.borderTopColor, s.borderRadius, s.boxShadow, s.opacity].join(' | ')); } return r; })()`;
const telas = {};
for (const [v, porta] of [['nova', 8098], ['0.6.0', 8097]]) for (const blur of [18, 0, 40]) {
  await cdp('Page.navigate', { url: `http://localhost:${porta}/index.html` }); await sleep(1200);
  await run(`localStorage.clear(), localStorage.setItem('ui', JSON.stringify({ dim: 0.35, blur: ${blur} }))`); await cdp('Page.reload'); await sleep(2800);
  const le = async n => { (telas[n + ' · blur ' + blur] ??= {})[v] = await run(LE); if (blur === 18) await shot(v.replace(/\./g, '') + '-' + n); }, esc = async () => { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape' }); await sleep(350); };
  await toca('Minha conta'); await sleep(1400); await le('widgets');
  await toca('Expandir Futuros'); await sleep(700); await le('futuros-aberto'); await esc();
  await toca('Expandir Gastos: meu'); await sleep(700); await le('gastos-aberto'); await esc();
  await toca('Expandir Movimentos'); await sleep(700); await run(`document.querySelector('.panel .l')?.click()`); await sleep(500); await le('transacao'); await esc(); await esc();
  await toca('Saúde'); await sleep(1300); await le('saude'); await toca('Lançar refeição'); await sleep(600); await le('refeicao'); await esc();
  await run(`[...document.querySelectorAll('button.act')].at(-1)?.click()`); await sleep(600); await le('peso'); await esc();
  await toca('Configurações'); await sleep(600); await le('config'); await esc();
}
let dif = 0;
for (const [n, t] of Object.entries(telas)) { const a = t.nova, b = t['0.6.0'], x = a.filter((l, i) => l !== b[i]).length + Math.abs(a.length - b.length), turvos = a.filter(l => / \| blur\(/.test(l) || /^[^|]*\| blur/.test(l)).length; dif += x; console.log(x ? 'DIFERENTE' : 'igual', n, a.length, 'superfícies,', turvos, 'com blur'); if (x) a.forEach((l, i) => { if (l !== b[i]) console.log('   nova:', l, '\n   060: ', b[i]); }); }
console.log('DIFERENCAS NO VIDRO:', dif); writeFileSync('fotos/vidro.json', JSON.stringify(telas, null, 1));
process.exit(0);
