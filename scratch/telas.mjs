import { abre, sleep } from './cdp.mjs';
const { cdp, run, shot, toca, frase, mede } = await abre(process.argv[2], 'chrome');
const size = (w, h) => cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1.5, mobile: true });
await size(412, 915);
await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `const D = Date, falta = D.UTC(2027, 0, 19, 17, 5) - D.now(); window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + falta); } static now() { return D.now() + falta; } }; window.PainelApp = { pronto() {}, vidro: () => 'ligado', versao: () => '0.8.0', chave() {}, tema() {}, papel: () => '#f7dccb,#e6945d,#c05c1c,#f0b893,#d9772f', abrirClaude() {}, chaveFinancas(t) { window.cf = t; }, valores: () => '', mostrarValores() {} };
  addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = 'html{background:linear-gradient(160deg,#37474f,#4e342e)!important}'; document.head.append(s); if (localStorage.zoom) { const z = document.createElement('style'); document.documentElement.style.webkitTextSizeAdjust = localStorage.zoom; } });` });
await cdp('Page.navigate', { url: 'http://localhost:8099/mobile.html' }); await sleep(1500);
await run(`localStorage.setItem('vidro:depois','1'), localStorage.setItem('sync:legado','1')`);
await shot('entrada'); await frase('frase'); await sleep(2500);
await shot('dieta');
await toca('Minha conta'); await sleep(600); await shot('conta-fechada');
await frase('frase-fin'); await sleep(2500); await shot('conta');
const inteira = async n => { const h = await run(`document.querySelector('main').scrollHeight`); await size(412, Math.min(4200, h + 20)); await shot(n); await mede(n); await size(412, 915); };
await inteira('conta-inteira');
await toca('Mês anterior'); await sleep(1200); await inteira('conta-mes-anterior');
const abreCat = async t => { const r = await run(`(() => { const b = [...document.querySelectorAll('main .g')].find(b => b.innerText.trim().startsWith(${JSON.stringify(t)})); b?.click(); return b?.tagName; })()`); if (r !== 'BUTTON') console.log('NAO ACHEI', t, r); };

await toca('Próximo mês'); await sleep(1000); await toca('Meu');
const fechaJanela = async n => { if (!(await run(`!!document.querySelector('[role=dialog]')`))) console.log('SEM JANELA', n); await run('painelVoltar()'); await sleep(250); if (await run(`!!document.querySelector('[role=dialog]')`)) console.log('NAO FECHOU', n); };
const clica = async (sel, re, n) => { const r = await run(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(sel)})].find(b => ${re}.test(b.innerText)); b?.click(); return b?.tagName ?? ''; })()`); if (r !== 'BUTTON') console.log('NAO ACHEI', n, r); await sleep(350); };
console.log('controles na tela:', await run(`document.querySelectorAll('[role=group][aria-label*=ostra], .modo').length`), await run(`[...document.querySelectorAll('main button')].filter(b => b.innerText.trim() === 'Tudo').length`));
for (const [m, n, cs] of [['Meu', 'meu', ['Presentes']], ['Tudo', 'tudo', ['Sem categoria']], ['Outras pessoas', 'outras', ['Lazer']]]) { await toca(m); await sleep(300); for (const c of cs) { await abreCat(c); await sleep(200); } if (n === 'tudo') await run(`[...document.querySelectorAll('main .mais')][0]?.click()`); await inteira('toque-' + n); await clica('main .t', '/./', 'linha da categoria ' + n); await shot('janela-' + n); await mede('janela-' + n); await fechaJanela(n); }
// Futuros: cada mês, e as linhas abrem a janela
await run(`document.querySelector('main .bars')?.scrollIntoView({ block: 'start' })`); await shot('futuros');
await run(`document.querySelectorAll('main .bars .m')[1]?.click()`); await sleep(200); await shot('futuros-2');
await toca('Futuros'); await sleep(300); await shot('aberto-futuros'); await mede('aberto-futuros'); await run(`document.querySelectorAll('.full .bars .m')[1]?.click()`); await sleep(200);
{ const h = await run(`document.querySelector('.full .w').scrollHeight`); await size(412, Math.min(4200, h + 160)); await shot('aberto-futuros-2'); await size(412, 915); }
await clica('.full .t', '/./', 'futuro'); await shot('janela-futuro'); await mede('janela-futuro'); await fechaJanela('futuro'); await run('painelVoltar()'); await sleep(200);
await toca('Meu'); await toca('Mês anterior'); await sleep(1000);
for (const [m, n] of [['Tudo', 'tudo'], ['Outras pessoas', 'outras'], ['Meu', 'meu']]) { await toca(m); await sleep(300); await inteira('modo-' + n); await toca('Gastos'); await run(`document.querySelectorAll('.full .g')[1]?.click()`); await shot('aberto-gastos-' + n); await mede('aberto-gastos-' + n); await run('painelVoltar()'); await sleep(200); }
for (const [t, n] of [['Entradas e saídas', 'caixa'], ['Fatura do cartão', 'fatura'], ['Faturas pagas', 'pagas'], ['Movimentos', 'movimentos']]) { await toca(t); await shot('aberto-' + n); await mede(n); await run('painelVoltar()'); await sleep(200); }
await toca('Movimentos'); await sleep(300); await clica('.full .l', '/Posto|Ifood|Supermercado/i', 'movimento'); await shot('editar'); await mede('editar');
const preenche = async () => run(`(() => { const q = document.querySelectorAll('.split .q'); ['Ana Inventada', 'Caio Teste'].forEach((v, i) => { q[i].value = v; q[i].dispatchEvent(new Event('input', { bubbles: true })); }); })()`);
await toca('É de outra pessoa ou dividida'); await toca('+ Pessoa'); await preenche();
await shot('dividir'); await mede('dividir'); await toca('Dividir igual'); await sleep(200); await shot('dividir-igual');
await toca('Salvar'); await sleep(1500); if (await run(`!!document.querySelector('[role=dialog]')`)) console.log('NAO SALVOU', await run(`document.querySelector('.err')?.innerText`)); await shot('dividido');
// quando cada um paga: uma já pagou, o outro em 2 vezes
await clica('.full .l', '/Posto|Ifood|Supermercado/i', 'movimento de novo'); await shot('quando'); await mede('quando');
await run(`document.querySelectorAll('.ac input[type=checkbox]')[0].click()`); await sleep(100);
const poe = (i, v) => run(`(() => { const s = document.querySelectorAll('.ac select')[${i}]; s.value = ${JSON.stringify(v)}; s.dispatchEvent(new Event('change', { bubbles: true })); return s.value; })()`);
await poe(0, '2027-02'); await sleep(150); await poe(1, '2'); await sleep(150); await shot('quando-2'); await mede('quando-2');
await toca('Salvar'); await sleep(2500); if (await run(`!!document.querySelector('[role=dialog]')`)) console.log('NAO SALVOU quando', await run(`document.querySelector('.err')?.innerText`));
await clica('.full .l', '/Posto|Ifood|Supermercado/i', 'movimento salvo'); await shot('quando-salvo'); console.log('acertos salvos:', await run(`[...document.querySelectorAll('.ac .a')].map(a => a.innerText.replace(/\\s+/g, ' ') + ' pagou=' + !!a.querySelector('input')?.checked + ' ' + [...a.querySelectorAll('select')].map(s => s.value).join('/')).join(' | ')`)); await fechaJanela('salvo'); await run('painelVoltar()');
await toca('Outras pessoas'); await sleep(300); await inteira('conta-depois-de-dividir');
await toca('Sim, ligar'); await sleep(1500); console.log('palpites depois:', await run(`document.body.innerText.includes('Sim, ligar')`));
await toca('Esconder valores'); await inteira('conta-escondida'); await toca('Mostrar valores');
await toca('Investimentos'); await sleep(500); await shot('investe-topo'); await inteira('investe');
for (const p of ['3 meses', '1 mês']) { await toca(p); await sleep(200); await shot('investe-' + p.replace(' ', '').replace('ê', 'e')); }
{ const r = await run(`(() => { const a = document.querySelector('.area').getBoundingClientRect(); return [a.left + a.width * .4, a.top + 40]; })()`); await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: r[0], y: r[1], button: 'left', clickCount: 1 }); await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r[0], y: r[1], button: 'left', clickCount: 1 }); await sleep(150); await shot('investe-dica'); }
// renda: o mês escolhido lista os pagamentos que somam o número dele
await run(`document.querySelectorAll('main .bars .m')[3]?.click()`); await sleep(200);
console.log('renda do mes:', await run(`(() => { const d = document.querySelector('main .det'), n = t => Number(t.replace(/[^0-9,]/g, '').replace(',', '.')); return d.querySelector('.cab').innerText.replace(/\\s+/g, ' ') + ' = ' + [...d.querySelectorAll('.t b')].reduce((a, b) => a + n(b.innerText), 0).toFixed(2); })()`));
await clica('main .det .t', '/EXEM11/', 'pagamento'); await shot('janela-fundo'); await mede('janela-fundo'); await fechaJanela('fundo');
await run(`[...document.querySelectorAll('main .mais')].forEach(b => b.click())`); await sleep(200); await clica('main .t', '/SAIU3/', 'vendido'); if (await run(`!!document.querySelector('[role=dialog]')`)) { await shot('janela-vendido'); await fechaJanela('vendido'); }
await clica('main .g', '/Ações/', 'categoria'); await clica('main .g', '/Tesouro/', 'categoria'); await run(`[...document.querySelectorAll('main .mais')].forEach(b => b.click())`); await sleep(200); await inteira('investe-tudo-aberto');
await clica('main .ms .t', '/Tesouro Prefixado/', 'titulo'); await shot('janela-tesouro'); await mede('janela-tesouro'); await fechaJanela('tesouro');
for (const [l, n] of [['Crescimento', 'crescimento'], ['Renda por mês', 'renda'], ['De onde vem a renda', 'fontes'], ['Por categoria', 'categoria'], ['Carteira', 'carteira'], ['Aplicações e resgates', 'aportes'], ['Vencimentos', 'vencimentos']]) { await toca(l); await sleep(300); await shot('aberto-' + n); await mede('aberto-' + n); await run('painelVoltar()'); await sleep(200); }
await toca('Carteira'); await sleep(200); await clica('.full .t', '/MODL3/', 'ativo'); await run('painelVoltar()'); await sleep(200); console.log('voltar fecha só a janela:', await run(`!!document.querySelector('.full') && !document.querySelector('[role=dialog]')`)); await run('painelVoltar()');
await toca('Esconder valores'); await inteira('investe-escondido'); console.log('valor visivel com olho fechado:', await run(`(document.querySelector('main').innerText.match(/R\\$ [0-9][^\\n]*/g) ?? []).join(' | ')`)); await toca('Mostrar valores');
await toca('Aparência'); await sleep(500); await inteira('aparencia');
await toca('Dieta'); await sleep(500); await inteira('dieta-inteira');
await toca('Peso por semana'); await shot('aberto-peso-semana'); await run('painelVoltar()');
// temas nas telas de dinheiro
for (const t of ['pb', 'azul', 'sol', 'sorvete', 'papel']) { await run(`localStorage.tema = ${JSON.stringify(t)}`); await cdp('Page.reload'); await sleep(1800); await toca('Minha conta'); await sleep(1200); await shot('tema-' + t); await toca('Investimentos'); await sleep(500); await shot('tema-investe-' + t); }
await run(`localStorage.tema = ''`);
// letra grande em tela estreita: a WebView aumenta o texto em até 130%
await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `addEventListener('DOMContentLoaded', () => { const f = () => { for (const sh of document.styleSheets) try { for (const r of sh.cssRules) { const z = r.style?.fontSize; if (z?.endsWith('px') && !r.feito) { r.style.fontSize = parseFloat(z) * 1.3 + 'px'; r.feito = 1; } const f = r.style?.font; } } catch {} }; f(); setInterval(f, 300); });` });
await size(360, 780); await cdp('Page.reload'); await sleep(2500); await shot('grande-dieta'); await mede('grande-dieta');
for (const [t, n] of [['Minha conta', 'conta'], ['Investimentos', 'investe'], ['Aparência', 'aparencia']]) { await toca(t); await sleep(1300); const h = await run(`document.querySelector('main').scrollHeight`); await size(360, Math.min(4200, h + 20)); await shot('grande-' + n); await mede('grande-' + n); await size(360, 780); if (n === 'conta') { await run(`[...document.querySelectorAll('main .l')].find(b => b.tagName === 'BUTTON' && /−|R\\$/.test(b.innerText))?.click()`); await sleep(400); await shot('grande-janela'); await mede('grande-janela'); await run('painelVoltar()'); await toca('Futuros'); await sleep(300); await shot('grande-futuros'); await mede('grande-futuros'); await run('painelVoltar()'); } }
await cdp('Emulation.setEmulatedMedia', {});
console.log('chave no app:', await run('typeof window.cf'));
process.exit(0);
