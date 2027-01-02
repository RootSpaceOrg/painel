import { writeFileSync } from 'node:fs';
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export async function abre(port, pre) {
  const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json(), page = list.find(x => x.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
  let id = 0; const wait = new Map();
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) wait.get(d.id)(d); else if (d.method === 'Runtime.exceptionThrown') console.log('ERRO', JSON.stringify(d.params.exceptionDetails).slice(0, 600)); else if (d.method === 'Runtime.consoleAPICalled' && d.params.type !== 'log') console.log('console', d.params.type, JSON.stringify(d.params.args).slice(0, 300)); };
  const cdp = (method, params = {}) => new Promise(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const run = async e => { const r = await cdp('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) console.log('ERRO', e.slice(0, 80), JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result.result.value; };
  const shot = async (n, t = 700) => { await sleep(t); const r = await cdp('Page.captureScreenshot', { format: 'png' }); writeFileSync(`fotos/${pre}-${n}.png`, Buffer.from(r.result.data, 'base64')); console.log('foto', n); };
  const toca = s => run(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.offsetParent !== null && (b.innerText.trim().startsWith(${JSON.stringify(s)}) || b.ariaLabel === ${JSON.stringify(s)})); b?.click(); return !!b; })()`).then(r => r || console.log('NAO ACHEI', s));
  const frase = id => run(`(() => { const i = document.querySelector('#${id}'); if (!i) return console.warn('sem ${id}'); i.value = 'teste'; i.dispatchEvent(new Event('input', { bubbles: true })); i.form.requestSubmit(); })()`);
  // o que passa da largura da tela ou fica cortado
  const mede = n => run(`(() => { const w = innerWidth, r = []; for (const e of document.querySelectorAll('main *, nav *, .full *')) { const b = e.getBoundingClientRect(); if (b.width && (b.right > w + 1 || b.left < -1) && !e.closest('svg')) r.push(e.tagName + '.' + e.className + ' ' + (e.innerText ?? '').slice(0, 30)); } return r.slice(0, 8).join(' | '); })()`).then(r => r && console.log('PASSA', n, r));
  await cdp('Runtime.enable'); await cdp('Page.enable');
  return { cdp, run, shot, toca, frase, mede };
}
