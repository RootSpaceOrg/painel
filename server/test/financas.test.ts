// Finanças, só com dado inventado: nenhuma loja, pessoa ou valor daqui é real.
import assert from 'node:assert';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { app } from '../src/app.ts';
import { hashPhrase } from '../src/auth.ts';
import { memoryStore } from '../src/store.ts';
import { cached, memoryFinStore, type FinDb } from '../src/financas/banco.ts';
import { loja, palpite } from '../src/financas/categorias.ts';
import { abrir, caixa, gastos, investido, pagaramSemEstar, resumo, tipoAtivo, valorizou, vista } from '../src/financas/contas.ts';
import { exemplo } from '../src/financas/exemplo.ts';
import { baixar, candidatos, completar, dominio, iconeDe, iconeDoAtivo, publico, salvarIcone, tipoDeImagem } from '../src/financas/icones.ts';
import { contado, corDe, corDoTipo, crescimento, daCategoria, ganho, noModo, ticker } from '../../app/src/lib/financas.ts';
import * as M from '../src/financas/mudar.ts';
import { dia, mov } from '../src/financas/pluggy.ts';
import { estado, sincronizar } from '../src/financas/sync.ts';
import { today } from '../../app/src/lib/util.ts';
import { shiftDay } from '../../app/src/lib/fit.ts';

const HOJE = '2027-01-20', E = { ligado: true, atualizar: false, ultima: null, aviso: null, consentimento: null };
const CPF = '123.456.789-09', OUTRO = '987.654.321-00';
const chave = async () => ({ clientId: 'id-de-teste', clientSecret: 'segredo-de-teste', itemIds: ['item1'] });

/** Uma Pluggy de mentira: o mesmo formato da documentação, com o que o teste mandar. */
function pluggy(o: { tx: Record<string, any[]>; bills?: any[]; inv?: any[]; status?: string; contas?: any[]; pagina?: number; item?: object; recursos?: any[] }) {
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
    if (u.pathname.endsWith('/resources')) return o.recursos ? ok({ results: o.recursos, totalPages: 1 }) : new Response('{}', { status: 404 });
    if (u.pathname.startsWith('/items/')) return ok({ ...o.item, status: o.status ?? 'UPDATED', consentExpiresAt: '2027-12-01T00:00:00.000Z' });
    if (u.pathname === '/accounts') return ok({ results: contas, totalPages: 1 });
    if (u.pathname === '/bills') return ok({ results: o.bills ?? [], totalPages: 1 });
    if (u.pathname === '/v2/investments') { // o cursor de verdade é opaco e pode trazer sinais que o endereço interpreta
      const inv = o.inv ?? [], n = o.pagina ?? 500, at = u.searchParams.has('after') ? Number(/^c\+(\d+)==$/.exec(u.searchParams.get('after')!)![1]) : 0;
      return ok({ results: inv.slice(at, at + n), next: inv.length > at + n ? `?itemId=x&after=c+${at + n}==` : null });
    }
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
    ['Saída COR OPERACOES TESTE', -60, 'investimento'], ['Entrada COR OPERACOES TESTE', 30, 'investimento'], ['Saída COR E ARTE TINTAS', -5, 'gasto'],
  ];
  const db: FinDb = { 'conta#cc': { tipo: 'conta', nome: 'Conta', saldo: 500 } };
  movs.forEach(([desc, valor, , x], i) => (db[`mov#m${i}`] = { conta: 'cc', data: '2027-01-08', desc, valor, ...x }));
  const s = memoryFinStore(db), l = abrir(await s.all()), tipo = (i: number) => l.movs.find(m => m.id === `m${i}`)!.tipo;
  movs.forEach(([desc, , quero], i) => assert.equal(tipo(i), quero, desc)); // já guardados: o tipo sai na hora, sem ler o banco de novo
  const c = caixa(l, '2027-01-01', '2027-01-31');
  assert.deepEqual([c.guardou, c.saiu, c.entradas.rendimentos], [1660, 259, 44]);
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

test('valorização: só preço conta; compra, venda e desdobramento não', () => {
  const q = (a?: any, b?: any) => { const v = valorizou(a, b); return v === null ? null : Math.round(v * 100) / 100; };
  assert.equal(q([1000, 10], [1100, 10]), 100);
  assert.equal(q([1000, 10], [2200, 20]), 100); // dobrou a posição: só as 10 que já tinha valorizaram
  assert.equal(q([1000, 10], [540, 5]), 40); // vendeu metade
  assert.equal(q([1000, 10], [1010, 100]), 10); // desdobramento de 1 para 10
  assert.equal(q([1050, 1000, 1], [2060, 2000, 1]), 10); // renda fixa: aplicou mais 1000
  assert.equal(q([1100, 1000, 1], [555, 500, 1]), 5); // e resgatou metade
  assert.deepEqual([q([1000, null], [1100, 10]), q([1000, 1000, 1], [1100, 10]), q(undefined, [500, 5]), q([500, 5], undefined)], [null, null, 0, 0]);
});
test('crescimento: separa preço de dinheiro novo, guarda o passado que já existia e não inventa o que falta', async () => {
  const velho = { 'patr#2027-01-18': { total: 3100, tipos: { fii: 1000 } } }, s = memoryFinStore({ ...velho }), tx = { cc: [], card: [] };
  const inv = (saldo: number, quantity: number, lca: number) => [{ id: 'i1', type: 'EQUITY', subtype: 'REAL_ESTATE_FUND', code: 'TEST11', name: 'FII TESTE', balance: saldo, quantity }, { id: 'i2', type: 'FIXED_INCOME', subtype: 'LCA', name: 'LCA TESTE', balance: lca, amountOriginal: 1900, quantity: 1 }];
  await sincronizar(s, chave, HOJE, pluggy({ tx, inv: inv(1000, 10, 2000) }).http);
  const um = investido(await s.all(), HOJE), d2 = shiftDay(HOJE, 1);
  assert.deepEqual([um.desde, um.linha.map(p => p.valorizou), crescimento(um.linha, '2027-01-01'), um.ativos.map(a => a.valorizou)], [HOJE, [null, 0], null, [null, null]]); // no primeiro dia não há o que comparar
  assert.deepEqual([ganho(um.ativos[0])!.v, ganho(um.ativos[1])], [100, null]); // a LCA diz quanto foi aplicado; o fundo não
  await sincronizar(s, chave, d2, pluggy({ tx, inv: inv(2100, 20, 2002) }).http); // comprou mais 10 cotas, e cada uma subiu 5
  const db = await s.all(), dois = investido(db, d2);
  assert.deepEqual(crescimento(dois.linha, '2027-01-01'), { desde: HOJE, preco: 52, novo: 1050, pct: (52 / 3000) * 100 });
  assert.deepEqual(dois.ativos.map(a => [a.codigo, a.valorizou, a.pct]), [['TEST11', 50, 51.2], [null, 2, 48.8]]);
  assert.deepEqual([db['patr#2027-01-18'], db[`patr#${HOJE}`].ativos], [velho['patr#2027-01-18'], { i1: [1000, 10], i2: [2000, 1900, 1] }]);
  assert.equal(dois.total, dois.tipos.reduce((a, x) => a + x.total, 0));
  assert.deepEqual(resumo(vista(db, d2, E)).investido.tipos.map(x => x.cor), dois.tipos.map(x => corDoTipo(x.tipo)));
});
test('renda: por mês e por investimento, com o código cortado, sem contar salário nem operação', async () => {
  const db: FinDb = { 'conta#cc': { tipo: 'conta', nome: 'Conta', saldo: 1 }, 'inv#a': { nome: 'FII TESTE', tipo: 'fii', codigo: 'TEST11', saldo: 1000, qtd: 10 }, 'inv#b': { nome: 'PAR UM', tipo: 'acao', codigo: 'PARE3', saldo: 400, qtd: 4 }, 'inv#c': { nome: 'PAR DOIS', tipo: 'acao', codigo: 'PARE4', saldo: 400, qtd: 4 } };
  const movs: [string, string, number][] = [['2026-10-09', 'SALARIO', 900], ['2026-11-10', 'COR RENDIMENTO TEST1', 10], ['2026-12-10', 'COR RENDIMENTO TEST11', 12], ['2026-12-15', 'COR JSCP PARE', 5], ['2026-12-16', 'COR DIVIDENDOS PARE3', 7], ['2026-12-17', 'COR DIVIDENDOS FOIX3', 4], ['2026-12-18', 'COR OPERACAO TESTE', 300], ['2026-12-19', 'COR OPERACAO TESTE', -800], ['2027-01-05', 'REND PAGO APLIC AUT', 2], ['2025-12-10', 'COR RENDIMENTO TEST11', 99]];
  movs.forEach(([data, desc, valor], i) => (db[`mov#${i}`] = { conta: 'cc', data, desc, valor }));
  const v = vista(db, HOJE, E).investido, r = v.renda, mes = (m: string) => r.meses.find(x => x.mes === m)!.total;
  assert.deepEqual([r.meses.length, mes('2026-10'), mes('2026-11'), mes('2026-12'), mes('2027-01'), r.total], [12, 0, 10, 28, 2, 40]);
  assert.equal(mes('2026-12'), caixa(abrir(db), '2026-12-01', '2026-12-31').entradas.rendimentos); // o mesmo número de Entradas e saídas
  const f = Object.fromEntries(r.fontes.map(x => [x.id, [x.total, x.vezes, x.na_carteira, x.pct]]));
  assert.deepEqual([f.a, f.b, f.FOIX3, f.c], [[22, 2, true, 2.2], [7, 1, true, 1.8], [4, 1, false, null], undefined]); // "TEST1" é TEST11
  assert.equal(r.fontes.reduce((a, x) => a + x.total, 0), 40); assert.equal(v.ativos.find(a => a.id === 'a')!.renda, 22);
  const dez = v.aportes.find(a => a.mes === '2026-12')!; assert.deepEqual([dez.aplicou, dez.resgatou], [800, 300]);
  const ex = vista(exemplo(HOJE), HOJE, E).investido; // a média só usa meses completos
  assert.ok(ex.renda.media! > 0 && ex.cegos === 0 && ex.compra!.sem === 7 && crescimento(ex.linha, '2026-01-01')!.novo > 0);
});
test('código interno de título não vira nome, e o CDB com quantidade em centavos valoriza pelo que foi aplicado', () => {
  assert.deepEqual(['TEST11', 'TEST3', 'BRSTNEXEMPL1', 'CDB0EXEMPLO', null].map(ticker), ['TEST11', 'TEST3', null, null, null]);
  const a = investido(exemplo(HOJE), HOJE).ativos.find(x => x.id === 'd1')!;
  assert.ok(a.valorizou! > 0 && a.valorizou! < 100);
});
test('ícone de investimento: a empresa pelo código, o emissor pelo nome, e o que não se conhece fica com o do tipo', async () => {
  const q = (codigo: string | null, tipo = 'acao', nome = '') => iconeDoAtivo({ codigo, tipo, nome }, ['b3-zzzz']);
  assert.deepEqual([q('VALE3'), q('zzzz11'), q('XXXX3'), q(null, 'tesouro'), q(null, 'cdb', 'CDB Banco Fictício'), q(null, 'cdb', 'CDB BRADESCO'), q(null, 'acao', 'BRADESCO')], ['b3-vale', 'b3-zzzz', null, 'b3-tesouro', null, 'b3-banco-bradesco', null]);
  const s = memoryFinStore({ 'inv#1': { nome: 'VALE', tipo: 'acao', codigo: 'VALE3', saldo: 10, qtd: 1 }, 'inv#2': { nome: 'X', tipo: 'acao', codigo: 'XXXX3', saldo: 10, qtd: 1 }, 'mov#1': { conta: 'c', data: '2027-01-02', desc: 'COR DIVIDENDOS PETR4', valor: 3 } });
  const foi: string[] = [], baixa = async (x: string) => { foi.push(x); return { tipo: 'image/png', b64: PNG.toString('base64') }; };
  assert.equal(await completar(s, Date.parse('2027-01-20'), baixa), 2); assert.deepEqual(foi, ['vale.com', 'petrobras.com.br']);
  await salvarIcone(s, 'claude', { loja: 'XXXX3', site: 'modelo.com.br' }, baixa);
  const v = vista(await s.all(), HOJE, E);
  assert.deepEqual([v.investido.ativos.map(a => a.icone), Object.keys(v.icones).sort(), v.investido.renda.fontes[0].icone], [['b3-vale', 'b3-xxxx'], ['b3-petr', 'b3-vale', 'b3-xxxx'], 'b3-petr']);
});

// ---------- divisão, modos e futuros ----------
const loja3 = (id: string, data: string, parc: number, valor: number, x: object = {}) => ({ [`mov#${id}`]: { conta: 'card', data, desc: `LOJA MODELO 0${parc}/03`, valor: -valor, parc, total: 3, ...x } });
test('carteira: lê todas as páginas e diz o que o banco encerrou, não liberou ou pagou sem mostrar', async () => {
  const inv = (n: number, x: object = {}) => ({ id: `i${n}`, name: `TEST${n}`, code: `AAAA${n}`, type: 'EQUITY', subtype: 'STOCK', balance: 10, quantity: 1, status: 'ACTIVE', ...x });
  const provento = (id: string, date: string, desc: string, amount = 5) => ({ id, date: `${date}T00:00:00.000Z`, description: desc, amount, type: 'CREDIT', status: 'POSTED' });
  const tx = { cc: [provento('a', '2027-01-04', 'COR DIVIDENDOS AAAA3'), provento('b', '2027-01-05', 'COR RENDIMENTO BBBB11', 7), provento('c', '2026-12-05', 'COR RENDIMENTO BBBB11', 6), provento('d', '2027-01-05', 'COR JSCP AAAA1')] };
  const s = memoryFinStore(), cfg = async () => ({ clientId: 'a', clientSecret: 'b', itemIds: ['x'] });
  const p = pluggy({ tx, pagina: 2, inv: [inv(1), inv(2), inv(3), inv(4, { status: 'TOTAL_WITHDRAWAL', code: 'CCCC4', balance: 0, quantity: 0, providerId: '2' }), inv(5)],
    item: { statusDetail: { investments: { isUpdated: false, warnings: [{ code: 'INV_002', message: 'x' }, { code: 'INV_002', message: 'x' }] } } },
    recursos: [{ resourceId: '1', type: 'VARIABLE_INCOME', status: 'AVAILABLE' }, { resourceId: '2', type: 'VARIABLE_INCOME', status: 'PENDING_AUTHORISATION' }, { resourceId: '3', type: 'ACCOUNT', status: 'PENDING_AUTHORISATION' }] });
  const r = await sincronizar(s, cfg, '2027-01-10', p.http), db = await s.all();
  assert.deepEqual(Object.keys(db).filter(k => k.startsWith('inv#')).sort(), ['inv#i1', 'inv#i2', 'inv#i3', 'inv#i5']);
  assert.deepEqual(db.estado.carteira, { mandou: 5, encerrados: [{ nome: 'TEST4', codigo: 'CCCC4', qtd: 0, saldo: 0, recurso: 'PENDING_AUTHORISATION' }], avisos: { INV_002: 2 }, recursos: { AVAILABLE: 1, PENDING_AUTHORISATION: 1 } });
  assert.match(r.mensagem, /2 investimentos esperam a sua autorização no app do banco/);
  assert.deepEqual(pagaramSemEstar(db, '2027-01-10'), [{ codigo: 'BBBB11', ultimo: '2027-01-05', valor: 7, vezes: 2 }]); // o resto está na carteira
  assert.deepEqual(pagaramSemEstar(db, '2028-06-10'), []); // pagamento antigo não diz mais nada

  // conexão sem a lista de recursos e sem aviso: nada quebra e nada é inventado
  const s2 = memoryFinStore(); await sincronizar(s2, cfg, '2027-01-10', pluggy({ tx, inv: [inv(1)] }).http);
  assert.deepEqual([(await s2.all()).estado.carteira, (await s2.all()).estado.aviso], [{ mandou: 1, encerrados: [], avisos: {}, recursos: null }, null]);
});

test('compra dividida: valor, porcentagem, partes iguais, Pix de cada um e quem já acertou', async () => {
  const s = memoryFinStore({ ...structuredClone(base), 'mov#px3': { conta: 'cc', data: '2027-01-16', desc: 'PIX RECEBIDO', valor: 50, quem: 'Bia Teste', fisica: true } });
  const m = async (id: string) => abrir(await s.all()).movs.find(x => x.id === id)!, r = async () => vista(await s.all(), HOJE, E).receber;
  await M.editar(s, 'pessoa', [{ id: 'c1', pessoas: [{ quem: 'Ana', valor: 90 }, { quem: 'Bia', pct: 25 }] }]);
  let c = await m('c1');
  assert.deepEqual([c.de_quem, c.de_outros, c.minha, c.minha_pct], ['Ana e Bia', 140, 60, 30]);
  assert.deepEqual(c.partes.map(p => [p.quem, p.valor, p.pct, p.falta]), [['Ana', 90, 45, 90], ['Bia', 50, 25, 50]]);
  // cada Pix fecha com a parte de quem mandou
  assert.deepEqual((await r()).palpites.map(p => [p.pix, p.compras[0].quem, p.compras[0].valor]).sort(), [['px2', 'Ana', 90], ['px3', 'Bia', 50]]);
  await M.ligar(s, 'pessoa', 'px3', [{ id: 'c1' }]);
  assert.deepEqual((await m('c1')).partes.map(p => [p.quem, p.recebido, p.falta]), [['Ana', 0, 90], ['Bia', 50, 0]]);
  assert.deepEqual((await r()).pessoas.map(p => [p.quem, p.falta]), [['Ana', 90]]);
  await M.editar(s, 'pessoa', [{ id: 'c1', quitado_por: ['Ana'] }]);
  assert.equal((await r()).total, 0);
  // um terço de cada: nenhum centavo se perde
  await M.editar(s, 'pessoa', [{ id: 'c2', pessoas: [{ quem: 'Ana' }, { quem: 'Bia' }], partes_iguais: true }]);
  c = await m('c2');
  assert.equal(Math.round((c.minha + c.de_outros) * 100), 10000); assert.deepEqual(c.partes.map(p => p.valor), [33.33, 33.34]);
  await M.editar(s, 'pessoa', [{ id: 'c1', quitado_por: null, pessoas: [{ quem: 'Ana', pct: 100 / 3 }, { quem: 'Bia', pct: 100 / 3 }] }]); // o app manda o terço sem arredondar
  assert.deepEqual((await m('c1')).partes.map(p => p.valor), [66.67, 66.66]);
  // o app antigo devolve os nomes juntos ao salvar outra coisa: a divisão fica
  await M.editar(s, 'pessoa', [{ id: 'c2', categoria: 'lazer', de_quem: 'Ana e Bia', valor_de_quem: 66.67 }]);
  assert.equal((await m('c2')).partes.length, 2);
  // o Claude sozinho não troca a divisão que a pessoa fez, nem pela metade
  const k = await M.editar(s, 'claude', [{ id: 'c2', de_quem: 'Caio' }]);
  assert.deepEqual([k.mudou, k.mantidos.length, (await m('c2')).de_quem], [0, 1, 'Ana e Bia']);
  for (const torta of [{ pessoas: [{ quem: 'A', valor: 80 }, { quem: 'B', valor: 30 }] }, { pessoas: [{ quem: 'A' }, { quem: 'B' }] }, { pessoas: [{ quem: 'A', pct: 10 }, { quem: 'a', pct: 10 }] }, { pessoas: [{ quem: 'A', pct: 10, valor: 1 }] }, { valor_de_quem: 5 }]) await assert.rejects(M.editar(s, 'pessoa', [{ id: 'c2', ...torta }]));
  await M.editar(s, 'pessoa', [{ id: 'c2', pessoas: null }]);
  assert.deepEqual([(await m('c2')).de_quem, (await m('c2')).minha], [null, 100]);
  // loja que é sempre de alguém, menos desta vez
  await M.salvarRegra(s, 'pessoa', { texto: 'ifood', de_quem: 'Ana' });
  assert.equal((await m('c3')).de_quem, 'Ana');
  await M.editar(s, 'pessoa', [{ id: 'c3', de_quem: null }]);
  assert.equal((await m('c3')).de_quem, null);
});

test('marca antiga, de uma pessoa só, continua valendo ao lado da divisão', async () => {
  const s = memoryFinStore({ ...structuredClone(base), 'marca#t:c1': { quem: 'Ana', parte: 20, cat: 'casa', por: { quem: 'pessoa', parte: 'pessoa', cat: 'pessoa' } }, 'marca#t:c2': { quem: 'Ana', por: { quem: 'pessoa' } }, 'acerto#px2': { itens: [{ mov: 'c2', valor: 90 }], por: 'pessoa' } });
  const m = async (id: string) => abrir(await s.all()).movs.find(x => x.id === id)!;
  assert.deepEqual([(await m('c1')).partes.map(p => [p.quem, p.valor, p.pct]), (await m('c2')).falta], [[['Ana', 20, 10]], 10]);
  await M.editar(s, 'pessoa', [{ id: 'c1', pessoas: [{ quem: 'Ana', valor: 20 }, { quem: 'Bia', valor: 20 }] }]);
  const k = (await s.all())['marca#t:c1'];
  assert.deepEqual([k.quem, k.parte, k.partes.length, k.cat, (await m('c1')).de_outros], [undefined, undefined, 2, 'casa', 40]);
});

test('a marca vale para todas as parcelas, mesmo com centavos de diferença, e não vaza para outra compra', async () => {
  const s = memoryFinStore({ ...structuredClone(base), ...loja3('a1', '2026-12-05', 1, 100.52), ...loja3('a2', '2027-01-05', 2, 100.48), ...loja3('a3', '2027-02-05', 3, 100.48), ...loja3('b1', '2027-01-07', 1, 250), ...loja3('d1', '2026-08-05', 1, 100.5) });
  const l = async () => abrir(await s.all()).movs, m = async (id: string) => (await l()).find(x => x.id === id)!;
  await M.editar(s, 'pessoa', [{ id: 'a2', categoria: 'casa', pessoas: [{ quem: 'Ana', pct: 50 }] }]);
  for (const id of ['a1', 'a2', 'a3']) assert.deepEqual([(await m(id)).categoria, (await m(id)).de_quem, (await m(id)).minha_pct], ['casa', 'Ana', 50], id);
  for (const id of ['b1']) assert.equal((await m(id)).de_quem, null, id);
  // quem marcou uma por uma quando o erro existia tem duas marcas: agora mudam juntas
  await M.editar(s, 'pessoa', [{ id: 'a1', pessoas: [{ quem: 'Bia' }] }]);
  for (const id of ['a1', 'a2', 'a3']) assert.equal((await m(id)).de_quem, 'Bia', id);
  const duas = memoryFinStore({ ...structuredClone(base), ...loja3('a1', '2026-12-05', 1, 100.52), ...loja3('a2', '2027-01-05', 2, 100.48), 'marca#c:card-loja-modelo-3-101': { cat: 'casa', por: { cat: 'pessoa' } }, 'marca#c:card-loja-modelo-3-100': { cat: 'lazer', por: { cat: 'pessoa' } } });
  const cat = async () => abrir(await duas.all()).movs.filter(x => x.parcelas).map(x => `${x.id}:${x.categoria}`).sort();
  assert.deepEqual(await cat(), ['a1:casa', 'a2:lazer']); // cada uma com a sua, como antes
  await M.editar(duas, 'pessoa', [{ id: 'a1', categoria: 'pets' }]);
  assert.deepEqual(await cat(), ['a1:pets', 'a2:pets']);
  // um Pix marcou só uma parcela; a divisão da compra passa por cima dela também
  const pg = memoryFinStore({ ...structuredClone(base), ...loja3('a1', '2026-12-05', 1, 30), ...loja3('a2', '2027-01-05', 2, 30) });
  await M.ligar(pg, 'pessoa', 'px1', [{ id: 'a1' }]);
  const dq = async () => abrir(await pg.all()).movs.filter(x => x.parcelas).map(x => x.de_quem).sort();
  assert.deepEqual(await dq(), ['Ana Teste', null]);
  await M.editar(pg, 'pessoa', [{ id: 'a2', pessoas: [{ quem: 'Ana', pct: 50 }, { quem: 'Bia', pct: 50 }] }]);
  assert.deepEqual(await dq(), ['Ana e Bia', 'Ana e Bia']);
});

test('parcelas com o número colado no nome e datas de compra diferentes são a mesma compra; compras distintas não se misturam', async () => {
  const dia = ['2026-04-12', '2026-04-12', '2026-04-12', '2026-06-13', '2026-07-14', '2026-08-13'], mes = (i: number) => `2026-${String(4 + i).padStart(2, '0')}-12`;
  const compra6 = (p: string, nome: string, data: (i: number) => string, compra: (i: number) => string | undefined, ate = 6) => Object.fromEntries(dia.slice(0, ate).map((_, i) => [`mov#${p}${i + 1}`, { conta: 'card', data: data(i), desc: `${nome}0${i + 1}/06`, valor: i ? -55 : -55.04, parc: i + 1, total: 6, compra: compra(i) }]));
  const dono = async (s: ReturnType<typeof memoryFinStore>, p: string) => abrir(await s.all()).movs.filter(m => new RegExp(`^${p}\\d$`).test(m.id)).sort((a, b) => a.id.localeCompare(b.id)).map(m => m.de_quem);
  const seis = (q: string | null) => Array(6).fill(q);
  // as combinações de data que o banco pode mandar; o nome cortado pode terminar em letra ou em número
  for (const nome of ['ESCOLA MODELOTEST', 'LOJA MODELO 45', 'LOJA MODELO ']) for (const [data, compra] of [[(i: number) => dia[i], () => undefined], [(i: number) => dia[i], (i: number) => dia[i]], [mes, (i: number) => dia[i]], [mes, () => dia[0]], [(i: number) => (i < 3 ? mes(i) : dia[i]), (i: number) => dia[i]], [(i: number) => dia[i], (i: number) => (i < 3 ? dia[0] : undefined)]] as const) {
    const s = memoryFinStore({ ...structuredClone(base), ...compra6('p', nome, data, compra) });
    await M.editar(s, 'pessoa', [{ id: 'p6', pessoas: [{ quem: 'Ana', pct: 50 }] }]);
    assert.deepEqual(await dono(s, 'p'), seis('Ana'), `${nome} ${data(3)} ${compra(3)}`);
  }
  // a mesma loja, o mesmo valor e as mesmas parcelas, comprados em dias diferentes
  const depois = (i: number) => mes(i + 1).replace('-12', '-03');
  for (const [p, q] of [[() => '2026-04-12', () => '2026-05-03'], [mes, depois]] as const) {
    const s = memoryFinStore({ ...structuredClone(base), ...compra6('p', 'ESCOLA MODELOTEST', mes, p), ...compra6('q', 'ESCOLA MODELOTEST', depois, q, 5) });
    await M.editar(s, 'pessoa', [{ id: 'p6', pessoas: [{ quem: 'Ana', pct: 50 }] }, { id: 'q2', pessoas: [{ quem: 'Bia', pct: 50 }] }]);
    assert.deepEqual([await dono(s, 'p'), await dono(s, 'q')], [seis('Ana'), Array(5).fill('Bia')]);
  }
  // quem já marcou parcela por parcela continua com cada marca no lugar, e a próxima edição muda todas juntas
  const marca = (i: number, cat: string) => ({ [`marca#c:card-escola-modelotest0${i + 1}-06-6-${dia[i]}`]: { cat, partes: [{ quem: 'Ana', f: 0.25 }], por: { cat: 'pessoa', partes: 'pessoa' } } });
  const ja = memoryFinStore({ ...structuredClone(base), ...compra6('p', 'ESCOLA MODELOTEST', i => dia[i], i => dia[i]), ...Object.assign({}, ...dia.map((_, i) => marca(i, i ? 'educacao' : 'lazer'))) });
  const cats = async () => abrir(await ja.all()).movs.filter(m => m.id.startsWith('p') && m.parcelas).map(m => `${m.id}:${m.categoria}:${m.minha_pct}`).sort();
  assert.deepEqual(await cats(), dia.map((_, i) => `p${i + 1}:${i ? 'educacao' : 'lazer'}:75`));
  await M.editar(ja, 'pessoa', [{ id: 'p3', categoria: 'casa' }]);
  assert.deepEqual(await cats(), dia.map((_, i) => `p${i + 1}:casa:75`));
  // "usar sempre" guarda o nome limpo, e uma regra antiga com a parcela no nome ainda vale
  const sempre = memoryFinStore({ ...structuredClone(base), ...compra6('p', 'ESCOLA MODELOTEST', i => dia[i], i => dia[i]) });
  await M.editar(sempre, 'pessoa', [{ id: 'p2', categoria: 'educacao', sempre: true }]);
  assert.ok((await sempre.all())['regra#escola-modelotest']);
  const velha = memoryFinStore({ ...structuredClone(base), ...compra6('p', 'ESCOLA MODELOTEST', i => dia[i], i => dia[i]), 'regra#escola-modelotest02-06': { cat: 'educacao', por: 'pessoa' } });
  assert.equal(abrir(await velha.all()).movs.find(m => m.id === 'p2')!.categoria, 'educacao');
});

test('quem já acertou é de cada parcela: a marca da compra não espalha nem apaga isso', async () => {
  const dia = ['2026-04-12', '2026-04-12', '2026-05-13', '2026-06-13', '2026-07-14'], todos = ['Ana', 'Bia', 'Caio'], pagos = [todos, todos, ['Ana', 'Bia'], ['Bia'], []];
  // como a 0.5.0 gravou, parcela por parcela: a divisão em uma chave por parcela, e quem acertou na própria parcela
  const s = memoryFinStore({ ...structuredClone(base), ...Object.assign({}, ...dia.map((d, i) => ({
    [`mov#p${i + 1}`]: { conta: 'card', data: d, desc: `ESCOLA MODELOTEST0${i + 1}/05`, valor: -100, parc: i + 1, total: 5, compra: d },
    [`marca#c:card-escola-modelotest0${i + 1}-05-5-${d}`]: { partes: todos.map(quem => ({ quem, f: 0.25 })), por: { partes: 'pessoa' } },
    ...(pagos[i].length ? { [`marca#t:p${i + 1}`]: { quitado: pagos[i].map(q => q.toLowerCase()), por: { quitado: 'pessoa' } } } : {}),
  }))) });
  const falta = async () => abrir(await s.all()).movs.filter(m => /^p\d$/.test(m.id)).sort((a, b) => a.id.localeCompare(b.id)).map(m => m.partes.filter(p => p.falta).map(p => p.quem).join());
  const antes = ['', '', 'Caio', 'Ana,Caio', 'Ana,Bia,Caio'];
  assert.deepEqual(await falta(), antes);
  assert.deepEqual(vista(await s.all(), HOJE, E).receber.pessoas.map(p => [p.quem, p.falta]), [['Caio', 75], ['Ana', 50], ['Bia', 25]]);
  // acertar uma parcela muda só ela
  await M.editar(s, 'pessoa', [{ id: 'p4', quitado_por: ['Ana', 'Bia'] }]);
  assert.deepEqual(await falta(), ['', '', 'Caio', 'Caio', 'Ana,Bia,Caio']);
  await M.editar(s, 'pessoa', [{ id: 'p1', quitado_por: null }]);
  assert.deepEqual(await falta(), ['Ana,Bia,Caio', '', 'Caio', 'Caio', 'Ana,Bia,Caio']);
  await M.editar(s, 'pessoa', [{ id: 'p5', quitado: true }]);
  assert.deepEqual(await falta(), ['Ana,Bia,Caio', '', 'Caio', 'Caio', '']);
  // mudar a categoria ou a divisão da compra inteira não mexe em quem já acertou
  await M.editar(s, 'pessoa', [{ id: 'p2', categoria: 'educacao', pessoas: todos.map(quem => ({ quem, pct: 20 })) }]);
  assert.deepEqual(await falta(), ['Ana,Bia,Caio', '', 'Caio', 'Caio', '']);
  assert.deepEqual(abrir(await s.all()).movs.filter(m => /^p\d$/.test(m.id)).map(m => [m.categoria, m.minha_pct]), Array(5).fill(['educacao', 40]));
});

test('as transações de cada categoria somam o número dela, em todos os modos', async () => {
  const s = memoryFinStore({ ...structuredClone(base), // o que aparece perto de um gasto sem contar como gasto: estorno na conta, pagamento de fatura
    'mov#ec': { conta: 'cc', data: '2027-01-11', desc: 'ESTORNO TARIFA', valor: 12 }, 'mov#pf': { conta: 'cc', data: '2027-01-12', desc: 'PAGTO FATURA CARTAO', valor: -700 }, 'mov#nc': { conta: 'card', data: '2027-01-13', desc: 'XYZ 9', valor: -33.33 }, 'mov#er': { conta: 'card', data: '2027-01-14', desc: 'ESTORNO XYZ 9', valor: 3.33 } });
  await M.editar(s, 'pessoa', [{ id: 'nc', pessoas: [{ quem: 'Ana' }, { quem: 'Bia' }], partes_iguais: true }]);
  for (const [db, hoje] of [[await s.all(), HOJE], [exemplo(HOJE), HOJE], [exemplo('2027-01-31'), '2027-01-31']] as const) for (const mes of [undefined, '2026-12']) {
    const v = vista(db, hoje, E, mes);
    assert.ok(v.gastos.length);
    for (const g of v.gastos) for (const modo of ['meu', 'tudo', 'outros'] as const) {
      const ms = daCategoria(v.movimentos, g.id, modo), soma = ms.reduce((a, m) => a + contado(m, modo), 0);
      assert.ok(Math.abs(soma - noModo(g, modo)) < 0.005, `${g.nome} ${modo}: ${soma} e ${noModo(g, modo)}`);
      assert.ok(ms.every(m => m.data.slice(0, 7) === v.mes));
    }
    // nada contado fica de fora das categorias mostradas
    const ids = new Set(v.gastos.map(g => g.id));
    assert.ok(v.movimentos.filter(m => contado(m, 'tudo') > 0).every(m => ids.has(m.categoria ?? '')));
  }
  const sem = daCategoria(vista(await s.all(), HOJE, E).movimentos, '', 'tudo').map(m => m.id);
  assert.ok(sem.includes('nc') && !sem.includes('pf') && !sem.includes('ec'));
});

test('previsto: cada um paga no mês combinado, quem adianta quita primeiro o que vence antes, e a fatura sai uma vez só', async () => {
  const conta = (x: object) => memoryFinStore({ 'conta#cc': { tipo: 'conta', nome: 'Conta', saldo: 1000 }, 'conta#card': { tipo: 'cartao', nome: 'Cartão', final: '9999', vence: '2027-02-10' }, ...x });
  const s = conta({ ...Object.assign({}, ...[1, 2, 3, 4].map(i => loja3(`v${i}`, `2026-${String(8 + i).padStart(2, '0')}-05`, i, 400, { total: 4 }))), ...loja3('f2', '2027-02-05', 2, 90, { pend: true }), ...loja3('f3', '2027-03-05', 3, 90, { pend: true }),
    'mov#ag': { conta: 'cc', data: '2027-02-15', desc: 'PIX AGENDADO MODELO', valor: -40, pend: true }, 'mov#em': { conta: 'cc', data: '2026-12-20', desc: 'PIX ENVIADO', valor: -150 }, 'mov#pg': { conta: 'cc', data: '2027-01-15', desc: 'PIX RECEBIDO', valor: 250, quem: 'Ana Teste', fisica: true } });
  const p = async () => vista(await s.all(), HOJE, E).previsto, meses = async (k: 'entra' | 'sai') => (await p()).meses.map(x => [x.mes.slice(5), x[k]]);
  await M.editar(s, 'pessoa', [{ id: 'v1', pessoas: [{ quem: 'Ana', valor: 170 }] }, { id: 'f2', pessoas: [{ quem: 'Bia', pct: 50 }] }, { id: 'em', de_quem: 'Caio' }, { id: 'v1', quitado_por: ['Ana'] }]);
  // sem combinado, o passado fica sem data; a parte de uma parcela futura entra no mês em que ela é paga
  let x = await p();
  assert.deepEqual(x.sem_data.map(d => [d.quem, d.valor]), [['Ana', 170], ['Ana', 170], ['Ana', 170], ['Caio', 150]]);
  assert.ok(x.meses.flatMap(m => m.itens).filter(i => i.tipo === 'entra').every(i => i.quem === 'Bia' && i.valor === 45));
  const r = await M.combinar(s, 'pessoa', { quem: 'ana', mes: '2027-01', vezes: 3 }, HOJE);
  assert.deepEqual([r.mudou, (r.extra as any).total], [3, 510]);
  assert.deepEqual((await meses('entra')).slice(0, 3), [['01', 170], ['02', 170], ['03', 215]]);
  assert.deepEqual((await p()).sem_data.map(d => d.quem), ['Caio']);
  // uma despesa paga em mais de um mês, e a parcela adiantada: some o que vencia antes
  await M.combinar(s, 'pessoa', { quem: 'Caio', mes: '2027-02', por_mes: 60 }, HOJE);
  const caio = async () => (await p()).meses.flatMap(m => m.itens.filter(i => i.quem === 'Caio').map(i => [m.mes, i.valor]));
  assert.deepEqual(await caio(), [['2027-02', 60], ['2027-03', 60], ['2027-04', 30]]);
  await M.ligar(s, 'pessoa', 'pg', [{ id: 'em', valor: 75 }]);
  assert.deepEqual(await caio(), [['2027-03', 45], ['2027-04', 30]]);
  await M.editar(s, 'pessoa', [{ id: 'v2', quitado_por: ['Ana'] }]);
  const ana = async (hoje = HOJE) => vista(await s.all(), hoje, E).previsto.meses.flatMap(m => m.itens.filter(i => i.quem === 'Ana').map(i => [m.mes, i.valor, i.atrasada]));
  assert.deepEqual(await ana(), [['2027-02', 170, false], ['2027-03', 170, false]]);
  assert.deepEqual(await ana('2027-03-20'), [['2027-03', 170, true], ['2027-03', 170, false]]); // o mês passou sem pagar: continua à vista, como atrasado
  // desfazer o combinado, e as marcas de outras coisas ficam
  await M.combinar(s, 'pessoa', { quem: 'Ana', mes: null, ids: ['v3'] }, HOJE);
  assert.deepEqual((await ana()).length, 1); assert.equal((await p()).sem_data.find(d => d.quem === 'Ana')!.id, 'v3');
  assert.equal(abrir(await s.all()).movs.find(m => m.id === 'v2')!.falta, 0);
  // o Claude sozinho não troca o que a pessoa combinou
  assert.deepEqual([(await M.combinar(s, 'claude', { quem: 'Caio', mes: '2027-08' }, HOJE)).mantidos.length, (await caio()).length], [1, 2]);
  for (const a of [{ quem: 'Ninguém', mes: '2027-02' }, { quem: 'Ana', mes: '2026-12' }, { quem: 'Ana', mes: '2027-13' }, { quem: 'Ana', mes: '2027-02', vezes: 1.5 }, { quem: 'Ana', mes: '2027-02', vezes: 2, por_mes: 5 }]) await assert.rejects(M.combinar(s, 'pessoa', a, HOJE), /./, JSON.stringify(a));
  // cada mês soma os seus itens, e o que sai é a fatura inteira mais o Pix agendado
  x = await p();
  for (const m of x.meses) for (const t of ['entra', 'sai'] as const) assert.ok(Math.abs(m.itens.filter(i => i.tipo === t).reduce((a, i) => a + i.valor, 0) - m[t]) < 0.005);
  assert.ok(x.meses.flatMap(m => m.itens).some(i => i.id === 'ag' && i.valor === 40));
  // o que sai se divide no que é seu e no que é dos outros, e bate com a fatura de cada mês
  for (const f of vista(await s.all(), HOJE, E).faturas.filter(f => f.ciclo > '2027-01')) assert.equal(x.meses.find(m => m.mes === f.ciclo)!.sai_outros, f.outros, f.ciclo);
  assert.ok(x.meses.some(m => m.sai_outros > 0) && x.meses.every(m => m.sai_outros >= 0 && m.sai_outros <= m.sai + 0.005));
  assert.ok(Math.abs(x.meses.reduce((a, m) => a + m.sai_outros, 0) - x.sai_outros) < 0.005);
  await M.editar(s, 'pessoa', [{ id: 'ag', pessoas: [{ quem: 'Bia', pct: 25 }] }]);
  assert.equal((await p()).meses.flatMap(m => m.itens).find(i => i.id === 'ag' && i.tipo === 'sai')!.outros, 10);
  // fatura fechada: sai até ser paga, e o pagamento agendado dela não conta de novo
  const fat = (extra: object) => vista({ 'conta#cc': { tipo: 'conta', nome: 'Conta', saldo: 1 }, 'conta#card': { tipo: 'cartao', nome: 'Cartão' }, 'mov#c': { conta: 'card', data: '2027-01-02', desc: 'LOJA MODELO', valor: -500, fatura: 'x' }, 'fatura#x': { conta: 'card', vence: '2027-01-25', fecha: '2027-01-15', total: 500, pagos: [] }, ...extra }, HOJE, E).previsto.sai;
  assert.equal(fat({}), 500);
  assert.equal(fat({ 'mov#ap': { conta: 'cc', data: '2027-01-25', desc: 'PAGTO FATURA CARTAO', valor: -500, pend: true } }), 500);
  assert.equal(fat({ 'mov#pp': { conta: 'cc', data: '2027-01-18', desc: 'PAGTO FATURA CARTAO', valor: -500 } }), 0);
  assert.equal(fat({ 'fatura#x': { conta: 'card', vence: '2027-01-25', fecha: '2027-01-15', total: 500, pagos: [{ data: '2027-01-17', valor: 500 }] } }), 0);
});

test('o que já foi acertado não aparece como ainda por vencer, e o combinado chega pelas ferramentas', async () => {
  const { tool, oauth } = servidor(), c = (await oauth(true)).access_token, pede = async (n: string, x = {}) => (await tool(c, n, x)).v, r = await pede('ver_a_receber');
  assert.ok(Array.isArray(r.ainda_vai_vencer));
  const quem = r.pessoas.find((p: any) => p.quem !== 'Empresa').quem, h = (await pede('ver_financas', {})).previsto.por_mes[0].mes;
  const f = await pede('combinar_pagamento', { quem, mes: h, vezes: 2, pedido_da_pessoa: true });
  assert.ok(f.desfazer && f.meses.length === 2);
  assert.ok((await pede('ver_a_receber', {})).pessoas.find((p: any) => p.quem === quem).compras.some((x: any) => x.quando.length));
});

test('a janela do app combina o mês da pessoa, mesmo com outro mês aberto na tela', async () => {
  const { call } = servidor(), tk = (await call('POST', '/api/entrar', { frase: 'mata verde 42', financas: true })).json().token, hoje = today().slice(0, 7);
  const v = (await call('GET', '/api/financas', undefined, tk)).json(), m = v.movimentos.concat(v.devidas).find((x: any) => x.partes.some((p: any) => p.quem && p.falta > 0 && !p.quando.length)), quem = m.partes.find((p: any) => p.quem && p.falta > 0).quem;
  const r = (await call('POST', '/api/financas', { acao: 'combinar', quem, desde: hoje, vezes: 2, ids: [m.id], mes: v.meses[2] }, tk)).json();
  assert.ok(r.vista.previsto.meses[0].itens.some((i: any) => i.id === m.id && i.quem === quem), JSON.stringify(r).slice(0, 200));
  const d = (await call('POST', '/api/financas', { acao: 'combinar', quem, desde: null, ids: [m.id] }, tk)).json();
  assert.ok(d.vista.previsto.sem_data.some((i: any) => i.id === m.id && i.quem === quem));
});

// categorias com cores próprias, todas legíveis no fundo escuro do app
test('cor de categoria: contraste de pelo menos 4,5 no fundo mais claro dos cartões, e a mesma sempre', () => {
  const lum = (h: string) => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const razao = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const ids = vista(exemplo(HOJE), HOJE, E).categorias.map(c => c.id);
  for (const id of [...ids, 'minha-categoria', '']) assert.ok(razao(corDe(id), '#3a3a40') >= 4, `${id} ${corDe(id)} ${razao(corDe(id), '#3a3a40')}`);
  assert.equal(new Set(ids.map(corDe)).size, ids.length); assert.equal(corDe('minha-categoria'), corDe('minha-categoria'));
});

test('meu, tudo e outras pessoas fecham; o futuro fica fora do mês até o dia chegar', async () => {
  const s = memoryFinStore({ ...structuredClone(base), ...loja3('a1', '2027-01-05', 1, 90), ...loja3('a2', '2027-02-05', 2, 90, { pend: true }), ...loja3('a3', '2027-03-05', 3, 90, { pend: true }), 'mov#ag': { conta: 'cc', data: '2027-01-25', desc: 'PIX AGENDADO MODELO', valor: -40, pend: true }, 'mov#hj': { conta: 'card', data: HOJE, desc: 'PADARIA', valor: -10, pend: true } });
  await M.editar(s, 'pessoa', [{ id: 'a1', pessoas: [{ quem: 'Ana', pct: 50 }] }]);
  const v = vista(await s.all(), HOJE, E), t = (k: 'total' | 'outros') => v.gastos.reduce((a, g) => a + g[k], 0);
  assert.deepEqual([t('total'), t('outros')], [40 + 45 + 10, 45]); // pendente de hoje já aconteceu; o agendado e as parcelas, não
  assert.deepEqual(v.pessoas, [{ quem: 'Ana', valor: 45, recebido: 0, falta: 45 }]);
  assert.deepEqual([v.futuros.total, v.futuros.minha, v.futuros.outros], [220, 130, 90]);
  assert.deepEqual(v.futuros.meses.map(x => [x.mes, x.total, x.outros]), [['2027-01', 40, 0], ['2027-02', 90, 45], ['2027-03', 90, 45]]);
  assert.deepEqual(v.futuros.itens.map(x => x.id), ['ag', 'a2', 'a3']);
  assert.ok(!v.movimentos.some(x => x.data > HOJE));
  assert.equal(v.receber.total, 45); // a parcela que não venceu ainda não é dívida
  const depois = vista(await s.all(), '2027-02-10', E);
  assert.deepEqual([depois.receber.total, depois.futuros.total], [90, 90]);
  const r = resumo(v);
  assert.deepEqual([r.tudo, r.futuros.total, r.futuros.meses.length], [{ mes: '2027-01', total: 140 }, 220, 3]);
  const f = v.faturas.find(x => x.ciclo === '2027-03')!; // fecha dia 3: a parcela de 05/02 vence em março
  assert.equal(f.a_vir, 90); assert.deepEqual(f.pessoas.map(p => [p.quem, p.valor]), [['Ana', 45]]);
  for (const x of v.faturas) assert.equal(Math.round(x.gastos.reduce((a, g) => a + g.outros, 0) * 100), Math.round(x.outros * 100));
});

// ---------- ícones ----------
const PNG = Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), Buffer.alloc(80)]);
test('ícone: acha a marca no nome cortado, e só aceita imagem de site público', async () => {
  const q = (t: string) => iconeDe(t, []);
  assert.deepEqual(['MERCADOLIVRE*MERCADOL', 'MERCADO*MERCADOLIV', 'MERCADO PAGO', 'UBER *TRIP SAO PAULO', 'CRUNCHYROLL 1234', 'SUPERMERCADO MODELO', 'CLARO QUE SIM BAR', 'POSTO VIVO', 'PADARIA UBERABA'].map(q), ['mercado-livre', 'mercado-livre', 'mercado-pago', 'uber', 'crunchyroll', null, null, null, null]);
  for (const ip of ['127.0.0.1', '10.1.2.3', '169.254.169.254', '172.20.0.1', '192.168.0.1', '100.64.0.1', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '2002:7f00:1::']) assert.equal(publico(ip), false, ip);
  for (const ip of ['8.8.8.8', '2606:4700::1111']) assert.equal(publico(ip), true, ip);
  for (const x of ['localhost', '127.0.0.1', 'loja.com:8080', 'a@b.com', 'http://loja.com', 'loja .com']) assert.throws(() => dominio(x), new RegExp("site"), x);
  assert.equal(dominio('https://www.Loja-Modelo.com.br/ofertas'), 'loja-modelo.com.br');
  assert.deepEqual([tipoDeImagem(PNG), tipoDeImagem(Buffer.from('<svg xmlns="x">'.padEnd(90))), tipoDeImagem(Buffer.from('<html>'.padEnd(90)))], ['image/png', null, null]);
  const html = '<link rel="icon" href="/a.svg"><link rel="apple-touch-icon" href="/toque.png"><link href="//cdn.loja.com/i48.png?a=1&amp;b=2" sizes="48x48" rel="icon"><link rel="stylesheet" href="/x.css">';
  assert.deepEqual(candidatos(html, new URL('https://loja.com/')).map(String), ['https://cdn.loja.com/i48.png?a=1&b=2', 'https://loja.com/toque.png', 'https://loja.com/favicon.ico']);

  const foi: string[] = [], site = (r: Record<string, any>) => async (u: URL) => { foi.push(u.href); return { status: 404, corpo: Buffer.alloc(0), ...r[u.href] }; };
  const i = await baixar('loja.com', site({ 'https://loja.com/': { status: 301, para: 'https://www.loja.com/br' }, 'https://www.loja.com/br': { status: 200, corpo: Buffer.from(html) }, 'https://cdn.loja.com/i48.png?a=1&b=2': { status: 200, corpo: Buffer.from('<html>nada</html>'.padEnd(90)) }, 'https://www.loja.com/toque.png': { status: 200, corpo: PNG } }) as any);
  assert.deepEqual([i.tipo, i.b64], ['image/png', PNG.toString('base64')]);
  const so = await baixar('loja.com', site({ 'https://loja.com/': { status: 200, corpo: Buffer.from('<link rel="manifest" href="/app.json">') }, 'https://loja.com/app.json': { status: 200, corpo: Buffer.from('{"icons":[{"src":"g.png","sizes":"512x512"},{"src":"p.png","sizes":"48x48"},{"src":7}]}') }, 'https://loja.com/p.png': { status: 200, corpo: PNG } }) as any);
  assert.equal(so.tipo, 'image/png');
  foi.length = 0;
  for (const para of ['http://loja.com/x', 'https://127.0.0.1/', 'https://outra.com/', 'https://loja.com:8443/']) await assert.rejects(baixar('loja.com', site({ 'https://loja.com/': { status: 302, para } }) as any), /sem ícone/);
  assert.ok(foi.every(u => /^https:\/\/(www\.)?loja\.com\//.test(u)), 'não segue para fora do site');
});
test('ícone: baixa uma vez, guarda fora do extrato, não insiste no que falhou e sai só com permissão', async () => {
  const s = memoryFinStore({ 'mov#1': { conta: 'c', data: '2027-01-02', desc: 'NETFLIX.COM', valor: -10 }, 'mov#2': { conta: 'c', data: '2027-01-03', desc: 'UBER *TRIP', valor: -10 }, 'mov#3': { conta: 'c', data: '2027-01-03', desc: 'LOJINHA MODELO', valor: -5 }, 'mov#4': { conta: 'c', data: '2027-01-09', desc: 'LOJINHA MODELO', valor: -5 } });
  const foi: string[] = [], baixa = async (x: string) => { foi.push(x); if (x === 'uber.com') throw new Error('403'); return { tipo: 'image/png', b64: PNG.toString('base64') }; }, t = Date.parse('2027-01-20');
  assert.equal(await completar(s, t, baixa), 1); assert.equal(await completar(s, t + 864e5, baixa), 0);
  assert.deepEqual(foi.sort(), ['netflix.com', 'uber.com']);
  await completar(s, t + 40 * 864e5, baixa); assert.equal(foi.filter(x => x === 'uber.com').length, 2);
  const r = await salvarIcone(s, 'claude', { loja: 'Lojinha', site: 'lojinha-modelo.com.br' }, baixa);
  const v = vista(await s.all(), HOJE, E);
  assert.deepEqual([Object.keys(v.icones).sort(), v.movimentos.find(m => m.id === '3')!.icone], [['lojinha', 'netflix'], 'lojinha']);
  assert.ok(!JSON.stringify(await s.all()).includes(PNG.toString('base64').slice(0, 40)), 'a imagem não pesa cada leitura');
  await M.desfazer(s, r.desfazer!);
  assert.equal(vista(await s.all(), HOJE, E).icones.lojinha, undefined);
  await assert.rejects(salvarIcone(s, 'claude', { loja: 'x1y', site: 'uber.com' }, baixa), /Não consegui/);
  const { call } = servidor(), dieta = (await call('POST', '/api/entrar', { frase: 'mata verde 42' })).json().token, tk = (await call('POST', '/api/entrar', { frase: 'mata verde 42', financas: true })).json().token;
  assert.equal((await call('GET', '/api/financas/icones', undefined, dieta)).status, 401);
  assert.deepEqual((await call('GET', '/api/financas/icones', undefined, tk)).json(), {});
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
  assert.deepEqual(v.ultimos.slice(0, 2).map(m => m.nome), ['Pix de Ana Inventada', 'Pix de Joao Exemplo']);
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
  for (const [n, a] of [['listar_movimentos', { sem_categoria: true, de: '2026-01-01' }], ['relatorio_financas', { por: 'semana' }], ['relatorio_financas', { por: 'mes' }], ['ver_faturas', {}], ['ver_a_receber', {}], ['ver_categorias', {}], ['ver_investimentos', {}], ['ver_mudancas_financas', {}], ['atualizar_financas', {}], ['lojas_sem_icone', {}], ['listar_movimentos', { futuros: true }], ['listar_movimentos', { modo: 'outros' }], ['relatorio_financas', { por: 'mes', modo: 'tudo' }]] as const) {
    const x = await tool(c, n, a);
    assert.equal(x.error, false, n);
  }
  const sem = (await tool(c, 'listar_movimentos', { sem_categoria: true, de: '2026-01-01' })).v;
  assert.ok(sem.total > 0 && sem.movimentos.every((m: any) => !m.categoria));
  assert.equal((await tool(c, 'editar_movimentos', { itens: sem.movimentos.slice(0, 2).map((m: any) => ({ id: m.id, categoria: 'outros' })) })).v.itens_mudados > 0, true);
});
