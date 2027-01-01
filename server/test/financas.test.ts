// Finanças, só com dado inventado: nenhuma loja, pessoa ou valor daqui é real.
import assert from 'node:assert';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { app } from '../src/app.ts';
import { hashPhrase } from '../src/auth.ts';
import { memoryStore } from '../src/store.ts';
import { cached, memoryFinStore, type FinDb } from '../src/financas/banco.ts';
import { loja, palpite } from '../src/financas/categorias.ts';
import { abrir, caixa, gastos, resumo, tipoAtivo, vista } from '../src/financas/contas.ts';
import { exemplo } from '../src/financas/exemplo.ts';
import * as M from '../src/financas/mudar.ts';
import { dia, mov } from '../src/financas/pluggy.ts';
import { estado, sincronizar } from '../src/financas/sync.ts';
import { today } from '../../app/src/lib/util.ts';
import { shiftDay } from '../../app/src/lib/fit.ts';

const HOJE = '2027-01-20', E = { ligado: true, atualizar: false, ultima: null, aviso: null, consentimento: null };
const CPF = '123.456.789-09', OUTRO = '987.654.321-00';
const chave = async () => ({ clientId: 'id-de-teste', clientSecret: 'segredo-de-teste', itemIds: ['item1'] });

/** Uma Pluggy de mentira: o mesmo formato da documentação, com o que o teste mandar. */
function pluggy(o: { tx: Record<string, any[]>; bills?: any[]; inv?: any[]; status?: string; contas?: any[]; pagina?: number }) {
  const pedidos: string[] = [];
  const contas = o.contas ?? [
    { id: 'cc', type: 'BANK', subtype: 'CHECKING_ACCOUNT', name: 'Conta', number: '0001/12345-0', balance: 1000, taxNumber: CPF },
    { id: 'card', type: 'CREDIT', subtype: 'CREDIT_CARD', name: 'Cartao', number: 'xxxx1111', balance: 300, taxNumber: CPF, creditData: { creditLimit: 5000 } },
  ];
  const http = (async (url: string, init: any) => {
    const u = new URL(url), ok = (v: unknown) => new Response(JSON.stringify(v));
    pedidos.push(`${init.method ?? 'GET'} ${u.pathname}`);
    if (u.pathname === '/auth') return ok({ apiKey: 'k' });
    assert.equal(init.headers['x-api-key'], 'k');
    if (u.pathname.startsWith('/items/')) return ok({ status: o.status ?? 'UPDATED', consentExpiresAt: '2027-12-01T00:00:00.000Z' });
    if (u.pathname === '/accounts') return ok({ results: contas, totalPages: 1 });
    if (u.pathname === '/bills') return ok({ results: o.bills ?? [], totalPages: 1 });
    if (u.pathname === '/v2/investments') return ok({ results: o.inv ?? [], next: null });
    const all = o.tx[u.searchParams.get('accountId')!] ?? [], n = o.pagina ?? 500, at = Number(u.searchParams.get('after') ?? 0);
    return ok({ results: all.slice(at, at + n), next: all.length > at + n ? `?accountId=x&after=${at + n}` : null });
  }) as unknown as typeof fetch;
  return { http, pedidos };
}
const compra = (id: string, date: string, description: string, amount: number, x: object = {}) => ({ id, date: `${date}T00:00:00.000Z`, description, amount, type: 'DEBIT', status: 'POSTED', ...x });
const pix = (id: string, date: string, amount: number, name: string, x: object = {}) => ({ id, date: `${date}T15:00:00.000Z`, description: `PIX RECEBIDO ${name}`, amount, type: 'CREDIT', status: 'POSTED', operationType: 'PIX', paymentData: { payer: { name, documentNumber: { type: 'CPF', value: OUTRO } }, receiver: { name: 'Eu', documentNumber: { type: 'CPF', value: CPF } } }, ...x });

test('leitura da Pluggy: sinal, fuso, só o necessário guardado', () => {
  const cc = { id: 'cc', type: 'BANK', taxNumber: CPF }, card = { id: 'card', type: 'CREDIT', taxNumber: CPF };
  assert.equal(mov(compra('a', '2027-01-05', 'LOJA', 80), card).valor, -80); // cartão: positivo é compra
  assert.equal(mov(compra('a', '2027-01-05', 'PAGAMENTO', -80), card).valor, 80);
  assert.equal(mov({ ...compra('a', '2027-01-05', 'PIX', 50), type: 'DEBIT' }, cc).valor, -50); // conta: quem manda é o tipo
  const p = mov(pix('p', '2027-01-05', 50, 'Joao Teste'), cc);
  assert.deepEqual([p.valor, p.quem, p.fisica, p.proprio], [50, 'Joao Teste', true, undefined]);
  assert.ok(!JSON.stringify(p).includes('987'), 'documento de outra pessoa não é guardado');
  assert.equal(mov({ ...pix('p', '2027-01-05', 50, 'Eu'), paymentData: { payer: { documentNumber: { value: CPF } } } }, cc).proprio, true);
  assert.equal(dia('2027-01-05T01:30:00.000Z'), '2027-01-04'); // 22h30 do dia 4 no Brasil
  assert.equal(dia('2027-01-05T00:00:00.000Z'), '2027-01-05');
  assert.equal(loja('UBER *TRIP 12345 02/10'), 'uber-trip');
  assert.deepEqual([palpite('uber-trip'), palpite('mercadolivre-x'), palpite('loja-nova', 5411), palpite('loja-nova')], ['transporte', 'compras', 'mercado', null]);
});

test('sincronizar de novo não duplica, não perde marca e segue a compra que muda de id', async () => {
  const s = memoryFinStore(), d = '2027-01-15';
  const tx = { cc: [pix('p1', '2027-01-18', 60, 'Joao Teste')], card: [compra('pend', d, 'RESTAURANTE ABC', 120, { status: 'PENDING' }), compra('b', d, 'FARMACIA X', 30), compra('c', '2026-12-20', 'LOJA 01/03', 50, { creditCardMetadata: { installmentNumber: 1, totalInstallments: 3, purchaseDate: '2026-12-20' } })] };
  let p = pluggy({ tx, pagina: 2 });
  assert.equal((await sincronizar(s, chave, HOJE, p.http)).ok, true);
  assert.ok(p.pedidos.every(x => x === 'POST /auth' || x.startsWith('GET ')), 'só leitura');
  const um = await s.all();
  assert.equal(Object.keys(um).filter(k => k.startsWith('mov#')).length, 4);
  await sincronizar(s, chave, HOJE, pluggy({ tx }).http);
  const dois = await s.all();
  for (const x of [um, dois]) delete x.estado;
  assert.deepEqual(dois, um);

  await M.editar(s, 'pessoa', [{ id: 'pend', categoria: 'lazer', de_quem: 'João', valor_de_quem: 60 }]);
  await M.ligar(s, 'pessoa', 'p1', [{ id: 'pend' }]);
  // confirmou: outro id e um dia depois. A marca e o Pix vão junto
  tx.card[0] = compra('post', '2027-01-16', 'RESTAURANTE ABC SP', 120);
  await sincronizar(s, chave, HOJE, pluggy({ tx }).http);
  const l = abrir(await s.all()), m = l.movs.find(x => x.id === 'post')!;
  assert.ok(!l.movs.some(x => x.id === 'pend'));
  assert.deepEqual([m.categoria, m.categoria_por, m.de_quem, m.de_outros, m.recebido, m.falta], ['lazer', 'pessoa', 'João', 60, 60, 0]);

  // parcela seguinte herda a marca da compra
  await M.editar(s, 'pessoa', [{ id: 'c', de_quem: 'Ana' }]);
  tx.card.push(compra('c2', '2027-01-20', 'LOJA 02/03', 50, { creditCardMetadata: { installmentNumber: 2, totalInstallments: 3, purchaseDate: '2026-12-20' } }));
  await sincronizar(s, chave, HOJE, pluggy({ tx }).http);
  assert.equal(abrir(await s.all()).movs.find(x => x.id === 'c2')!.de_quem, 'Ana');

  // resposta vazia, conta sumida ou autorização vencida não apagam nada
  const n = Object.keys(await s.all()).filter(k => k.startsWith('mov#')).length;
  for (const o of [{ tx: {} }, { tx: {}, contas: [] }, { tx: {}, status: 'LOGIN_ERROR' }]) await sincronizar(s, chave, HOJE, pluggy(o).http);
  assert.equal(Object.keys(await s.all()).filter(k => k.startsWith('mov#')).length, n);
  assert.match(estado(await s.all(), true).aviso!, /Autorize de novo/);
});

test('chave recusada, Pluggy fora do ar e duas ao mesmo tempo', async () => {
  const s = memoryFinStore();
  const r = await sincronizar(s, chave, HOJE, (async () => new Response('segredo-de-teste', { status: 403 })) as any);
  assert.deepEqual([r.ok, r.mensagem], [false, 'A Pluggy recusou a chave. Confira o parâmetro na AWS.']);
  assert.ok(!JSON.stringify(await s.all()).includes('segredo'));
  assert.equal((await sincronizar(s, async () => null, HOJE)).ok, false);
  await s.lock(60);
  assert.match((await sincronizar(s, chave, HOJE, pluggy({ tx: {} }).http)).mensagem, /Já estou/);
  assert.deepEqual([estado({}, true).atualizar, estado({}, false).atualizar, estado({ estado: { ultima: new Date().toISOString() } }, true).atualizar], [true, false, false]);
});

const base: FinDb = {
  'conta#cc': { tipo: 'conta', nome: 'Conta', saldo: 500 }, 'conta#poup': { tipo: 'poupanca', nome: 'Poupança', saldo: 50 }, 'conta#card': { tipo: 'cartao', nome: 'Cartão', final: '1111' },
  'fatura#f1': { conta: 'card', vence: '2027-01-10', fecha: '2027-01-03', total: 300, pagos: [] },
  'mov#c1': { conta: 'card', data: '2026-12-20', desc: 'SUPERMERCADO', valor: -200, fatura: 'f1' }, 'mov#c2': { conta: 'card', data: '2026-12-28', desc: 'INGRESSO', valor: -100, fatura: 'f1' },
  'mov#c3': { conta: 'card', data: '2027-01-12', desc: 'IFOOD', valor: -40 }, 'mov#rec': { conta: 'card', data: '2027-01-11', desc: 'PAGAMENTO RECEBIDO', valor: 300 },
  'mov#pg': { conta: 'cc', data: '2027-01-10', desc: 'ITAU UNICLASS VISA', valor: -300 }, 'mov#sal': { conta: 'cc', data: '2027-01-05', desc: 'SALARIO', valor: 3000 },
  'mov#apl': { conta: 'cc', data: '2027-01-06', desc: 'APLICACAO CDB', valor: -1000 }, 'mov#meu': { conta: 'cc', data: '2027-01-07', desc: 'PIX', valor: -70, proprio: true },
  'mov#px1': { conta: 'cc', data: '2027-01-08', desc: 'PIX RECEBIDO', valor: 30, quem: 'Ana Teste', fisica: true }, 'mov#px2': { conta: 'cc', data: '2027-01-09', desc: 'PIX RECEBIDO', valor: 90, quem: 'Ana Teste', fisica: true },
  'mov#emp': { conta: 'cc', data: '2027-01-15', desc: 'PIX RECEBIDO', valor: 500, quem: 'Firma Modelo LTDA' },
};
test('pagar a fatura não conta duas vezes, e aplicação não é gasto', () => {
  const l = abrir(structuredClone(base)), c = caixa(l, '2027-01-01', '2027-01-31');
  assert.deepEqual([c.entrou, c.saiu, c.saidas.faturas, c.saidas.outras, c.guardou], [3620, 300, 300, 0, 1000]);
  assert.equal(l.movs.find(m => m.id === 'pg')!.tipo, 'fatura');
  const g = (a: string, b: string) => gastos(l, a, b).reduce((s, x) => s + x.total, 0);
  assert.deepEqual([g('2026-12-01', '2026-12-31'), g('2027-01-01', '2027-01-31')], [300, 40]);
  // fatura de um cartão que não está conectado: aí o pagamento é o único sinal do gasto
  const l2 = abrir({ ...structuredClone(base), 'mov#fora': { conta: 'cc', data: '2027-01-11', desc: 'PAGTO FATURA OUTRO BANCO', valor: -77 } });
  assert.equal(gastos(l2, '2027-01-01', '2027-01-31').find(x => x.id === 'outro-cartao')!.total, 77);
});

test('dinheiro que vai e volta da corretora é investimento; provento é entrada e taxa é gasto', async () => {
  const movs: [string, number, string, object?][] = [
    ['COR OPERACAO TESTE', -700, 'investimento'], ['COR ITAUCOR MODELO', -300, 'investimento'], ['COR COMPRA TESTE', -200, 'investimento'], ['COR OPERACAO TESTE', 450, 'investimento'], ['COR ITAUCOR RESGATE TESTE', 120, 'investimento'],
    ['COR DIVIDENDOS TEST3', 15, 'entrada'], ['COR JSCP TEST4', 12, 'entrada'], ['COR RENDIMENTO TEST11', 9, 'entrada'], ['COR ITAUCOR DIVIDENDOS', 8, 'entrada'],
    ['COR TAXA CUSTODIA', -7, 'gasto'], ['COR ITAUCOR CUSTODIA TD', -6, 'gasto'], ['IOF RESGATE CDB', -1, 'gasto'],
    ['COR E ARTE TINTAS', -80, 'gasto'], ['APLICATIVO TESTE', -20, 'gasto'], ['MODELO CORRETORA DE SEGUROS', -90, 'gasto'], ['BOLSA DE ESTUDO', 100, 'entrada'],
    ['PIX TRANSF', -1000, 'investimento', { quem: 'Modelo Corretora de Titulos e Valores SA' }], ['PIX TRANSF', -50, 'gasto', { quem: 'Modelo Corretora de Seguros LTDA' }],
  ];
  const db: FinDb = { 'conta#cc': { tipo: 'conta', nome: 'Conta', saldo: 500 } };
  movs.forEach(([desc, valor, , x], i) => (db[`mov#m${i}`] = { conta: 'cc', data: '2027-01-08', desc, valor, ...x }));
  const s = memoryFinStore(db), l = abrir(await s.all()), tipo = (i: number) => l.movs.find(m => m.id === `m${i}`)!.tipo;
  movs.forEach(([desc, , quero], i) => assert.equal(tipo(i), quero, desc)); // já guardados: o tipo sai na hora, sem ler o banco de novo
  const c = caixa(l, '2027-01-01', '2027-01-31');
  assert.deepEqual([c.guardou, c.saiu, c.entradas.rendimentos], [1630, 254, 44]);
  assert.equal(l.movs.find(m => m.id === 'm9')!.categoria, 'tarifas');

  // a marca da pessoa vence: o tipo, ou a categoria que só um gasto tem. A do Claude não segura o erro
  await M.editar(s, 'pessoa', [{ id: 'm0', tipo: 'gasto' }, { id: 'm1', categoria: 'outros' }]);
  await M.editar(s, 'claude', [{ id: 'm2', categoria: 'outros' }]);
  const d = abrir(await s.all()).movs, t = (id: string) => d.find(m => m.id === id)!;
  assert.deepEqual(['m0', 'm1', 'm2'].map(i => t(i).tipo), ['gasto', 'gasto', 'investimento']);
  assert.equal(t('m1').categoria, 'outros');
});

test('ticker final 11: unit é ação, fundo é fundo, ETF é ETF, e o que já estava guardado muda na próxima leitura', async () => {
  const t = (sub: string, codigo: string, x: object = {}) => tipoAtivo('EQUITY', sub, { codigo, nome: codigo, ...x });
  for (const u of ['ALUP11', 'KLBN11', 'SANB11']) assert.deepEqual([t('STOCK', u), t('REAL_ESTATE_FUND', u)], ['acao', 'acao'], u);
  assert.equal(t('REAL_ESTATE_FUND', 'NOVA11', { isin: 'BRNOVACDAM10' }), 'acao'); // unit que a lista ainda não conhece
  assert.equal(t('STOCK', 'TEST11'), 'acao'); // sem outra pista, vale o que a Pluggy disse
  assert.equal(t('REAL_ESTATE_FUND', 'TEST11'), 'fii');
  assert.equal(t('STOCK', 'TEST11', { isin: 'BRTESTCTF001' }), 'fii');
  assert.equal(t('STOCK', 'TEST11', { emissor: 'TESTE RENDA FDO INV IMOB' }), 'fii');
  assert.equal(t('STOCK', 'TEST11', { isin: 'BRTESTCTF001', emissor: 'TESTE FUNDO DE ÍNDICE' }), 'etf');
  assert.equal(t('STOCK', 'TEST3', { emissor: 'MODELO EMPREENDIMENTOS IMOBILIARIOS SA' }), 'acao');
  assert.equal(t('BDR', 'TEST34'), 'bdr');

  const inv = ['u1', 'u2'].map(id => ({ id, type: 'EQUITY', subtype: 'STOCK', code: 'SANB11', name: 'SANB11', balance: 100, quantity: 1 })), s = memoryFinStore({ 'inv#u1': { nome: 'SANB11', codigo: 'SANB11', tipo: 'fii', saldo: 100, qtd: 1 }, 'inv#u2': { nome: 'SANB11', codigo: 'SANB11', tipo: 'fii', saldo: 100, qtd: 1 } });
  await M.salvarAtivo(s, 'pessoa', { id: 'u2', tipo: 'outro' });
  await sincronizar(s, chave, HOJE, pluggy({ tx: { cc: [], card: [] }, inv }).http);
  assert.deepEqual(vista(await s.all(), HOJE, E).investido.ativos.map(a => [a.id, a.tipo]).sort(), [['u1', 'acao'], ['u2', 'outro']]);
});

test('compra de outra pessoa: parte, vários Pix para uma compra, um Pix para várias, e o que sobra é entrada', async () => {
  const s = memoryFinStore(base), v = async () => vista(await s.all(), HOJE, E), fat = async () => (await v()).faturas.find(f => f.ciclo === '2027-01')!;
  await M.editar(s, 'pessoa', [{ id: 'c2', de_quem: 'Ana' }, { id: 'c1', de_quem: 'Ana', valor_de_quem: 20 }]);
  assert.deepEqual([(await fat()).total, (await fat()).minha, (await fat()).outros, (await v()).receber.total], [300, 180, 120, 120]);
  await M.ligar(s, 'pessoa', 'px1', [{ id: 'c2' }]); // 30 dos 100
  assert.equal((await v()).receber.total, 90);
  const pal = (await v()).receber.palpites;
  assert.deepEqual(pal.map(p => [p.pix, p.compras.map(c => c.id).sort()]), [['px2', ['c1', 'c2']]]); // 70 + 20 = 90
  await M.ligar(s, 'pessoa', 'px2', pal[0].compras.map(({ id, valor }) => ({ id, valor })));
  const f = await v();
  assert.deepEqual([f.receber.total, f.caixa.entradas.reembolsos, f.caixa.entradas.outras, f.caixa.entradas.trabalho], [0, 120, 500, 3000]);
  await assert.rejects(M.ligar(s, 'pessoa', 'emp', [{ id: 'c2' }]), /não chega|em aberto|já foi paga/);
  await assert.rejects(M.ligar(s, 'pessoa', 'px1', [{ id: 'c3', valor: 31 }]), /somam mais/);
  // sobra
  const r = await M.ligar(s, 'pessoa', 'emp', [{ id: 'c3' }]);
  assert.equal(r.extra.sobrou, 460);
  assert.equal(abrir(await s.all()).movs.find(m => m.id === 'c3')!.de_quem, 'Firma Modelo LTDA');
  assert.equal((await v()).caixa.entradas.outras, 460);
  await M.editar(s, 'pessoa', [{ id: 'emp', entrada: 'trabalho' }]); // o resto era pagamento, não reembolso
  assert.deepEqual([(await v()).caixa.entradas.trabalho, (await v()).caixa.entradas.outras], [3460, 0]);
});

test('o Claude organiza sozinho sem passar por cima da pessoa, e tudo se desfaz', async () => {
  const s = memoryFinStore(base), m = async (id: string) => abrir(await s.all()).movs.find(x => x.id === id)!;
  await M.editar(s, 'pessoa', [{ id: 'c1', categoria: 'casa' }]);
  const r = await M.editar(s, 'claude', [{ id: 'c1', categoria: 'lazer' }, { id: 'c2', categoria: 'lazer' }]);
  assert.deepEqual([(await m('c1')).categoria, (await m('c2')).categoria, (await m('c2')).categoria_por, r.mantidos.length], ['casa', 'lazer', 'claude', 1]);
  await M.desfazer(s, r.desfazer!);
  assert.equal((await m('c2')).categoria_por, 'sugestao');
  // regra por loja, vencida pela marca
  await M.editar(s, 'claude', [{ id: 'c3', categoria: 'restaurante', sempre: true }]);
  assert.ok((await s.all())['regra#ifood']);
  await M.salvarRegra(s, 'pessoa', { texto: 'Supermercado', categoria: 'outros' });
  assert.equal((await m('c1')).categoria, 'casa');
  // excluir o que veio do banco esconde, e o sync não traz de volta
  await M.excluir(s, 'pessoa', ['c3']);
  assert.ok((await s.all())['mov#c3'] && (await m('c3')).oculta && !vista(await s.all(), HOJE, E).movimentos.some(x => x.id === 'c3'));
  await M.restaurar(s, 'pessoa', ['c3']);
  assert.equal((await m('c3')).oculta, false);
  // à mão: inclui, edita, exclui, desfaz
  const id = (await M.adicionar(s, 'pessoa', { nome: 'Feira', valor: -25, data: '2027-01-19', categoria: 'mercado' })).extra.id;
  await M.editar(s, 'pessoa', [{ id, valor: -35 }]);
  assert.equal((await m(id)).valor, -35);
  await M.excluir(s, 'pessoa', [id]);
  assert.equal(await m(id), undefined);
  await M.desfazer(s);
  assert.deepEqual([(await m(id)).valor, (await m(id)).categoria], [-35, 'mercado']);
  // correção de valor do banco é marca, e null volta ao original
  await M.editar(s, 'pessoa', [{ id: 'c2', valor: -99 }]);
  assert.deepEqual([(await m('c2')).valor, (await s.all())['mov#c2'].valor], [-99, -100]);
  await M.editar(s, 'pessoa', [{ id: 'c2', valor: null }]);
  assert.equal((await m('c2')).valor, -100);
  // categoria nova, apagada com destino
  const cat = (await M.salvarCategoria(s, 'pessoa', { nome: 'Violão' })).extra.id;
  await M.editar(s, 'pessoa', [{ id: 'c2', categoria: cat }]);
  await M.apagarCategoria(s, 'pessoa', cat, 'lazer');
  assert.equal((await m('c2')).categoria, 'lazer');
  for (const torto of [{ id: 'nao', categoria: 'lazer' }, { id: 'c1', categoria: 'inventada' }, { id: 'c1', valor: 0 }, { id: 'c1', data: '2027-02-30' }, { id: '../x', nota: 'x' }]) await assert.rejects(M.editar(s, 'pessoa', [torto as any]));
});

test('investimentos: tipos, evolução, à mão, e o que some só some com lista de verdade', async () => {
  const s = memoryFinStore(), inv = [
    { id: 'i1', type: 'EQUITY', subtype: 'REAL_ESTATE_FUND', code: 'TEST11', name: 'FII TESTE', balance: 1000, quantity: 10 },
    { id: 'i2', type: 'FIXED_INCOME', subtype: 'LCA', name: 'LCA TESTE', balance: 2000, amountOriginal: 1900, issueDate: '2026-11-01T00:00:00.000Z', dueDate: '2027-11-01T00:00:00.000Z', rate: 92, rateType: 'CDI', issuer: 'Banco Teste' },
    { id: 'i3', type: 'EQUITY', subtype: 'STOCK', code: 'TEST3', name: 'Vendida', balance: 5, status: 'TOTAL_WITHDRAWAL' },
  ], tx = { cc: [], card: [] };
  await sincronizar(s, chave, HOJE, pluggy({ tx, inv }).http);
  let v = vista(await s.all(), HOJE, E).investido;
  assert.deepEqual([v.total, v.tipos.map(t => t.tipo), v.linha.length], [3000, ['lci', 'fii'], 1]);
  assert.deepEqual([v.ativos[0].emissao, v.ativos[0].vencimento, v.ativos[0].taxa, v.ativos[0].rendeu], ['2026-11-01', '2027-11-01', '92% CDI', 100]);
  await M.salvarAtivo(s, 'pessoa', { nome: 'CDB de outro banco', tipo: 'cdb', saldo: 500 });
  await M.excluirAtivo(s, 'pessoa', 'i1');
  await sincronizar(s, chave, shiftDay(HOJE, 1), pluggy({ tx, inv: [] }).http);
  v = vista(await s.all(), shiftDay(HOJE, 1), E).investido;
  assert.deepEqual([v.total, v.linha.length], [2500, 2]);
  await sincronizar(s, chave, shiftDay(HOJE, 1), pluggy({ tx, inv: inv.slice(0, 1) }).http);
  assert.ok(!(await s.all())['inv#i2']);
});

// ---------- acesso ----------
function servidor() {
  const fin = memoryFinStore(exemplo(today())), h = app(memoryStore(), { secret: 's', phraseHash: hashPhrase('mata verde 42') }, undefined, undefined, { store: cached(fin), chave: async () => null });
  const call = async (method: string, path: string, body?: any, token?: string) => {
    const [p, q] = path.split('?'), r = await h({ method, path: p, query: new URLSearchParams(q), headers: { host: 'x.y', authorization: token && `Bearer ${token}` }, body: body instanceof URLSearchParams ? body.toString() : body ? JSON.stringify(body) : '' });
    return { ...r, text: String(r.body), json: () => JSON.parse(String(r.body)) };
  };
  const tool = async (t: string, name: string, args = {}) => { const r = (await call('POST', '/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, t)).json().result; return { error: r.isError, v: r.isError ? r.content[0].text : JSON.parse(r.content[0].text) }; };
  const oauth = async (financas: boolean) => {
    const cb = 'https://claude.ai/api/mcp/auth_callback', verifier = 'v'.repeat(50), id = (await call('POST', '/registrar', { redirect_uris: [cb], client_name: 'Claude' })).json().client_id;
    const p = { response_type: 'code', client_id: id, redirect_uri: cb, code_challenge_method: 'S256', code_challenge: createHash('sha256').update(verifier).digest('base64url') };
    assert.match((await call('GET', `/autorizar?${new URLSearchParams(p)}`)).text, /name="financas" value="1"><span>/); // vem desmarcada
    const go = await call('POST', '/autorizar', new URLSearchParams({ ...p, frase: 'mata verde 42', ...(financas ? { financas: '1' } : {}) }));
    return (await call('POST', '/token', new URLSearchParams({ grant_type: 'authorization_code', code: new URL(go.headers.location).searchParams.get('code')!, client_id: id, redirect_uri: cb, code_verifier: verifier }))).json();
  };
  return { call, tool, oauth, fin };
}
test('a chave da dieta não abre o extrato, nem pela sincronização nem pelo Claude', async () => {
  const { call, tool, oauth } = servidor(), dieta = (await call('POST', '/api/entrar', { frase: 'mata verde 42' })).json().token;
  for (const p of ['/api/financas', '/api/financas/resumo']) for (const t of [undefined, dieta, 'a.b']) assert.equal((await call('GET', p, undefined, t)).status, 401);
  assert.equal((await call('POST', '/api/financas', { acao: 'desfazer' }, dieta)).status, 401);
  assert.deepEqual((await call('GET', '/api/mudancas?desde=0', undefined, dieta)).json().itens, []);
  assert.equal((await call('POST', '/api/mudancas', { ops: [{ sk: 'mov#x', data: {} }] }, dieta)).status, 400);
  const sem = await oauth(false), com = await oauth(true);
  for (const t of [dieta, sem.access_token]) assert.match((await tool(t, 'ver_financas')).v, /não estão liberadas/);
  assert.equal((await tool(com.access_token, 'ver_financas')).error, false);
  assert.equal((await tool(com.access_token, 'ver_dia')).error, false);
  assert.equal((await call('GET', '/api/financas', undefined, com.refresh_token)).status, 401);
  const novo = (await call('POST', '/token', new URLSearchParams({ grant_type: 'refresh_token', refresh_token: com.refresh_token }))).json();
  assert.equal((await tool(novo.access_token, 'ver_financas')).error, false);
});
test('cada aparelho entra com a frase, aparece na lista e pode ser desligado na hora', async () => {
  const { call, tool, oauth } = servidor();
  assert.equal((await call('POST', '/api/entrar', { frase: 'errada', financas: true })).status, 403);
  const t = (await call('POST', '/api/entrar', { frase: 'mata verde 42', financas: true, aparelho: 'Celular' })).json().token;
  assert.equal((await call('GET', '/api/mudancas', undefined, t)).status, 401); // e a de finanças não mexe na dieta
  const claude = (await oauth(true)).access_token, v = (await call('GET', '/api/financas', undefined, t)).json();
  assert.deepEqual(v.acessos.map((a: any) => [a.nome, a.este]).sort(), [['Celular', true], ['Claude', false]]);
  const r = await call('POST', '/api/financas', { acao: 'revogar', id: v.acessos.find((a: any) => !a.este).id }, t);
  assert.equal(r.json().vista.acessos.length, 1);
  assert.match((await tool(claude, 'ver_financas')).v, /não estão liberadas/);
  assert.equal((await tool(claude, 'ver_dia')).error, false);
});
test('no dia 1 o widget de gastos mostra o mês anterior, e o nome do Pix vem inteiro', () => {
  const db = exemplo('2027-01-01'), v = vista(db, '2027-01-01', E), r = resumo(v);
  assert.equal(v.mes, '2027-01');
  assert.equal(v.caixa.entrou, 0); // o salário do dia 5 ainda não chegou
  assert.equal(v.gastos.some(g => g.total > 0), false);
  assert.equal(r.gastos_mes, '2026-12'); assert.ok(r.gastos.length > 3 && r.gasto_total > 0);
  const d20 = resumo(vista(exemplo(HOJE), HOJE, E));
  assert.equal(d20.gastos_mes, '2027-01'); assert.ok(d20.caixa.entrou > 6000);
  assert.deepEqual(v.ultimos.slice(0, 3).map(m => m.nome), ['Pix de Ana Inventada', 'Pix de Joao Exemplo', 'Ingresso Show Teste']);
  assert.equal(v.receber.palpites[0].quem, 'Joao Exemplo');
});

test('telas e ferramentas respondem com o exemplo', async () => {
  const { call, tool, oauth } = servidor(), t = (await call('POST', '/api/entrar', { frase: 'mata verde 42', financas: true })).json().token, c = (await oauth(true)).access_token;
  const agora = (await call('GET', '/api/financas', undefined, t)).json(), v = (await call('GET', `/api/financas?mes=${agora.meses[1]}`, undefined, t)).json(), r = (await call('GET', '/api/financas/resumo', undefined, t)).json();
  assert.ok(v.movimentos.length && v.faturas.length > 4 && v.investido.linha.length > 10 && r.fatura.total > 0 && r.extrato.length <= 8);
  assert.deepEqual([r.caixa.entrou, v.mes], [agora.caixa.entrou, agora.meses[1]]);
  const e = await call('POST', '/api/financas', { acao: 'editar', itens: [{ id: v.movimentos[0].id, nota: 'ok' }], mes: v.mes }, t);
  assert.equal(e.json().vista.movimentos[0].nota, 'ok');
  assert.equal((await call('POST', '/api/financas', { acao: 'editar', itens: [] }, t)).status, 400);
  for (const [n, a] of [['listar_movimentos', { sem_categoria: true, de: '2026-01-01' }], ['relatorio_financas', { por: 'semana' }], ['relatorio_financas', { por: 'mes' }], ['ver_faturas', {}], ['ver_a_receber', {}], ['ver_categorias', {}], ['ver_investimentos', {}], ['ver_mudancas_financas', {}], ['atualizar_financas', {}]] as const) {
    const x = await tool(c, n, a);
    assert.equal(x.error, false, n);
  }
  const sem = (await tool(c, 'listar_movimentos', { sem_categoria: true, de: '2026-01-01' })).v;
  assert.ok(sem.total > 0 && sem.movimentos.every((m: any) => !m.categoria));
  assert.equal((await tool(c, 'editar_movimentos', { itens: sem.movimentos.slice(0, 2).map((m: any) => ({ id: m.id, categoria: 'outros' })) })).v.itens_mudados > 0, true);
});
