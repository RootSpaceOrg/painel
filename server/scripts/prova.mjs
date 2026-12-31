// node scripts/prova.mjs — confere o servidor publicado de ponta a ponta, num dia de 2001, e limpa o que criou.
import { readFileSync } from 'node:fs';
const URL_ = readFileSync(new URL('../../app/.env.local', import.meta.url), 'utf8').match(/VITE_API=(.*)/)[1].trim();
const frase = readFileSync(new URL('../../segredos/frase-de-acesso.txt', import.meta.url), 'utf8').trim();
const post = async (p, b, t) => { const t0 = Date.now(), r = await fetch(URL_ + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(t && { authorization: `Bearer ${t}` }) }, body: JSON.stringify(b) }); return { s: r.status, ms: Date.now() - t0, v: await r.json() }; };
const { v: { token } } = await post('/api/entrar', { frase });
const tool = async (name, args) => { const r = await post('/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, token); if (!r.v.result || r.v.result.isError) throw new Error(JSON.stringify(r)); return { ms: r.ms, v: JSON.parse(r.v.result.content[0].text) }; };
const data = '2001-01-05';
const a = await tool('registrar_refeicao', { data, nome: 'Prova', itens: [{ nome: 'Ovo', gramas: 50, kcal: 73, proteina: 6.7, carboidrato: 0.3, gordura: 4.8 }] });
console.log('gravou', a.ms + 'ms', a.v.comido);
const w = await Promise.all([1, 2, 3, 4].map(i => post('/api/mudancas', { desde: 0, ops: [{ sk: `peso#2001-01-0${i}`, data: { kg: 80 + i } }] }, token)));
console.log('4 gravações juntas', w.map(x => `${x.s} ${x.ms}ms`).join(', '));
const s = await tool('ver_peso', {}); console.log('semana de 2001', s.v.semanas.find(x => x.semana === '2001-01-01'));
const d = await tool('ver_dia', { data }); if (d.v.refeicoes.length !== 1) throw new Error('não leu de volta');
await tool('apagar_refeicao', { id: a.v.gravado.id });
await post('/api/mudancas', { ops: [1, 2, 3, 4].map(i => ({ sk: `peso#2001-01-0${i}`, data: null })) }, token);
const fim = await tool('ver_dia', { data }); console.log('limpo', fim.v.refeicoes.length === 0, fim.ms + 'ms');
