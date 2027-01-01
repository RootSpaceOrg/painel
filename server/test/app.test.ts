import assert from 'node:assert';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { app } from '../src/app.ts';
import { hashPhrase } from '../src/auth.ts';
import { memoryStore } from '../src/store.ts';
import { monday, shiftDay } from '../../app/src/lib/fit.ts';
import { today } from '../../app/src/lib/util.ts';

function setup() {
  const h = app(memoryStore(), { secret: 's', phraseHash: hashPhrase('Mata verde, café 42') }, () => Buffer.from('apk'), () => ({ versao: '9.9.9', codigo: 90909, sha256: 'x' }));
  const call = async (method: string, path: string, body?: any, token?: string) => {
    const [p, q] = path.split('?');
    const r = await h({ method, path: p, query: new URLSearchParams(q), headers: { host: 'x.y', authorization: token && `Bearer ${token}` }, body: body instanceof URLSearchParams ? body.toString() : body ? JSON.stringify(body) : '' });
    return { ...r, text: String(r.body), json: () => JSON.parse(String(r.body)) };
  };
  const login = async () => (await call('POST', '/api/entrar', { frase: 'mata VERDE cafe 42' })).json().token as string;
  const tool = async (t: string, name: string, args = {}) => {
    const r = (await call('POST', '/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, t)).json().result;
    return { error: r.isError, v: r.isError ? r.content[0].text : JSON.parse(r.content[0].text) };
  };
  return { call, login, tool };
}

test('atualização do app do celular só com a chave do aparelho', async () => {
  const { call, login } = setup(), t = await login();
  for (const p of ['/api/app', '/api/app/apk']) assert.equal((await call('GET', p)).status, 401);
  assert.equal((await call('GET', '/api/app', undefined, t)).json().codigo, 90909);
  assert.equal((await call('GET', '/api/app/apk', undefined, t)).text, 'apk');
});

test('sem chave nada abre, e frase errada trava depois de 10', async () => {
  const { call } = setup();
  for (const [m, p] of [['GET', '/api/mudancas'], ['POST', '/api/mudancas'], ['POST', '/mcp']]) assert.equal((await call(m, p, {})).status, 401);
  assert.equal((await call('GET', '/api/mudancas', undefined, 'a.b')).status, 401);
  for (let i = 0; i < 10; i++) assert.equal((await call('POST', '/api/entrar', { frase: 'x' })).status, 403);
  assert.equal((await call('POST', '/api/entrar', { frase: 'mata verde cafe 42' })).status, 429);
});

test('OAuth: registro, frase, PKCE, código de uma vez só e renovação', async () => {
  const { call } = setup();
  const cb = 'https://claude.ai/api/mcp/auth_callback', verifier = 'v'.repeat(50);
  assert.equal((await call('POST', '/registrar', { redirect_uris: ['https://mau.com/api/mcp/auth_callback'] })).status, 400);
  const id = (await call('POST', '/registrar', { redirect_uris: [cb], client_name: 'Claude' })).json().client_id;
  const p = { response_type: 'code', client_id: id, redirect_uri: cb, code_challenge_method: 'S256', code_challenge: createHash('sha256').update(verifier).digest('base64url'), state: 'st&"<' };
  const page = await call('GET', `/autorizar?${new URLSearchParams(p)}`);
  assert.ok(page.text.includes('o Claude') && !page.text.includes('st&"<'));
  assert.equal((await call('GET', `/autorizar?${new URLSearchParams({ ...p, redirect_uri: 'https://mau.com/x' })}`)).status, 400);
  assert.equal((await call('POST', '/autorizar', new URLSearchParams({ ...p, frase: 'errada' }))).status, 401);
  const go = await call('POST', '/autorizar', new URLSearchParams({ ...p, frase: 'mata verde café 42' }));
  const u = new URL(go.headers.location);
  assert.equal(u.searchParams.get('state'), 'st&"<');
  const ex = { grant_type: 'authorization_code', code: u.searchParams.get('code')!, client_id: id, redirect_uri: cb, code_verifier: verifier };
  assert.equal((await call('POST', '/token', new URLSearchParams({ ...ex, code_verifier: 'outro' }))).status, 400);
  const tk = (await call('POST', '/token', new URLSearchParams(ex))).json();
  assert.equal((await call('POST', '/token', new URLSearchParams(ex))).status, 400); // segunda vez
  assert.equal((await call('POST', '/mcp', { jsonrpc: '2.0', id: 1, method: 'ping' }, tk.access_token)).status, 200);
  assert.equal((await call('POST', '/mcp', { jsonrpc: '2.0', id: 1, method: 'ping' }, tk.refresh_token)).status, 401); // renovação não é acesso
  assert.ok((await call('POST', '/token', new URLSearchParams({ grant_type: 'refresh_token', refresh_token: tk.refresh_token }))).json().access_token);
});

test('MCP: aperto de mão e lista de ferramentas', async () => {
  const { call, login } = setup(), t = await login();
  const init = (await call('POST', '/mcp', { jsonrpc: '2.0', id: 0, method: 'initialize', params: { protocolVersion: '2025-06-18' } }, t)).json();
  assert.equal(init.result.protocolVersion, '2025-06-18');
  assert.equal((await call('POST', '/mcp', { jsonrpc: '2.0', method: 'notifications/initialized' }, t)).status, 202);
  const tools = (await call('POST', '/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/list' }, t)).json().result.tools;
  assert.ok(tools.length >= 14 && tools.every((x: any) => x.inputSchema.type === 'object' && x.description && !x.run));
});

test('o café da manhã falado aparece no painel e no app', async () => {
  const { call, login, tool } = setup(), t = await login();
  await tool(t, 'mudar_metas', { kcal_media: 2000, proteina_g: 160, gordura_g: 60 });
  const r = await tool(t, 'registrar_refeicao', {
    nome: 'Café da manhã', itens: [
      { nome: 'Ovo (3 médios)', gramas: 150, kcal: 219, proteina: 20, carboidrato: 1, gordura: 14.3 },
      { nome: 'Requeijão light', gramas: 15, kcal: 27, proteina: 1.7, carboidrato: 0.5, gordura: 2 },
      { nome: 'Muçarela', gramas: 15, kcal: 50, proteina: 3.4, carboidrato: 0.5, gordura: 3.8 },
    ],
  });
  assert.deepEqual(r.v.comido, { kcal: 296, proteina: 25.1, carboidrato: 2, gordura: 20.1 });
  assert.equal(r.v.falta.kcal, 2000 - 296);
  assert.equal(r.v.avisos, undefined);
  const pull = (await call('GET', '/api/mudancas?desde=0', undefined, t)).json();
  assert.ok(pull.itens.some((i: any) => i.sk.startsWith(`refeicao#${today()}#`) && i.data.items.length === 3));
  assert.deepEqual((await call('GET', `/api/mudancas?desde=${pull.rev}`, undefined, t)).json().itens, []);
  // corrige e apaga
  const id = r.v.gravado.id;
  assert.equal((await tool(t, 'editar_refeicao', { id, itens: [{ nome: 'Ovo', gramas: 50, kcal: 73, proteina: 6.7, carboidrato: 0.3, gordura: 4.8 }] })).v.comido.kcal, 73);
  await tool(t, 'apagar_refeicao', { id });
  const del = (await call('GET', `/api/mudancas?desde=${pull.rev}`, undefined, t)).json().itens;
  assert.deepEqual(del, [{ sk: `refeicao#${today()}#${id}`, data: null }]);
  assert.ok((await tool(t, 'registrar_refeicao', { itens: [{ nome: 'x', gramas: 10, kcal: 500, proteina: 1, carboidrato: 1, gordura: 1 }] })).v.avisos.length);
});

test('semana: hambúrguer na sexta, exceção de uma semana e peso médio', async () => {
  const { tool, login } = setup(), t = await login(), mon = monday(today());
  await tool(t, 'mudar_metas', { kcal_media: 2000 });
  let w = (await tool(t, 'distribuir_semana', { dias: { sexta: 600 } })).v;
  assert.deepEqual([w.meta_da_semana_kcal, w.dias[4].meta_kcal, w.dias[0].meta_kcal], [14000, 2600, 1900]);
  const next = shiftDay(mon, 9);
  w = (await tool(t, 'distribuir_semana', { dias: { sabado: 300 }, so_na_semana_de: next })).v;
  assert.deepEqual([w.dias[5].meta_kcal, w.dias[4].meta_kcal, w.distribuicao_so_desta_semana], [2300, 1950, true]);
  assert.equal((await tool(t, 'ver_semana', {})).v.dias[4].meta_kcal, 2600);
  assert.equal((await tool(t, 'distribuir_semana', { dias: { friday: 1 } })).error, true);
  await tool(t, 'registrar_peso', { kg: 90, data: shiftDay(mon, -7) });
  const p = (await tool(t, 'registrar_peso', { kg: 89.4, data: mon })).v;
  assert.deepEqual([p.semana.media_kg, p.semana.diferenca_kg], [89.4, -0.6]);
  // mexer no déficit derruba o número manual
  const m = (await tool(t, 'mudar_metas', { deficit_percentual: 20 })).v;
  assert.equal(m.configurado.kcal_media, null);
  assert.ok((await tool(t, 'mudar_metas', { kcal_media: 1000 })).v.avisos.length);
});

test('resumo para os widgets do celular: pesagens por dia e semanas seguidas', async () => {
  const { call, login, tool } = setup(), t = await login(), hoje = today(), mon = monday(hoje);
  const vazio = (await call('GET', '/api/resumo', undefined, t)).json();
  assert.deepEqual([vazio.pesagens, vazio.semanas], [[], []]);
  await tool(t, 'registrar_peso', { kg: 81, data: shiftDay(mon, -14) });
  await tool(t, 'registrar_peso', { kg: 80, data: hoje });
  const r = (await call('GET', '/api/resumo', undefined, t)).json();
  assert.deepEqual(r.pesagens, [{ date: shiftDay(mon, -14), kg: 81, delta: null }, { date: hoje, kg: 80, delta: -1 }]);
  assert.deepEqual(r.semanas, [{ mon: shiftDay(mon, -14), avg: 81, delta: null }, { mon: shiftDay(mon, -7), avg: null, delta: null }, { mon, avg: 80, delta: -1 }]);
});

test('dado torto não entra', async () => {
  const { call, login, tool } = setup(), t = await login(), put = (sk: string, data: any) => call('POST', '/api/mudancas', { ops: [{ sk, data }] }, t);
  for (const [sk, d] of [['peso#2026-02-30', { kg: 80 }], ['peso#2026-02-10', { kg: 8000 }], ['config#2026-12-30', {}], ['outro#x', {}], ['refeicao#2026-12-30#a#b', null], ['refeicao#2026-12-30', null], ['refeicao#2026-12-30#a', { name: 'x', items: [] }]] as const)
    assert.equal((await put(sk, d)).status, 400, sk);
  assert.equal((await put('peso#2026-02-10', { kg: 80, lixo: 1 })).status, 200);
  assert.equal((await tool(t, 'registrar_peso', { kg: 5 })).error, true);
  assert.equal((await call('GET', '/api/mudancas?desde=999', undefined, t)).json().itens.length, 1); // banco trocado: manda tudo
});
