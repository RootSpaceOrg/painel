// Tudo que muda as finanças passa por aqui: telas e Claude. Nada disto chega ao banco da pessoa; muda só a cópia do painel.
// O que veio do banco nunca é apagado: a mudança fica numa marca ao lado. E cada mudança guarda como era antes, para desfazer.
import { randomBytes } from 'node:crypto';
import { cleanId } from '../../../app/src/lib/fit.ts';
import { date, Invalid, num, str } from '../validate.ts';
import type { FinDb, FinOp, FinStore } from './banco.ts';
import { abrir, mesmo, type Chaves, DA_COMPRA, DONO, familias, type Livro, r2, regraDe, regrasDe, TIPOS_ATIVO } from './contas.ts';
import { categorias, loja } from './categorias.ts';

export type Por = 'pessoa' | 'claude';
const MAX = 1e8, TIPOS = ['gasto', 'estorno', 'entrada', 'fatura', 'interna', 'investimento'], ENTRADAS = ['trabalho', 'reembolsos', 'rendimentos', 'outras'];
const um = (v: unknown, lista: string[], nome: string) => { if (!lista.includes(String(v))) throw new Invalid(`${nome}: use ${lista.join(', ')}.`); return String(v); };
const sim = (v: unknown, nome: string) => { if (typeof v !== 'boolean') throw new Invalid(`${nome}: use true ou false.`); return v; };
const idDe = (v: unknown, nome = 'id') => { const s = String(v ?? ''); if (!/^[\w-]{1,64}$/.test(s)) throw new Invalid(`${nome} inválido.`); return s; };

/** Uma mudança: trabalha numa cópia, junta o que gravar e guarda o antes. */
class Obra {
  novo = new Map<string, any>();
  mantidos: string[] = []; // campos que a pessoa marcou e o Claude sozinho não pode trocar
  db: FinDb; por: Por;
  constructor(db: FinDb, por: Por) { this.db = db; this.por = por; }
  private fam?: (id: string) => Chaves; private livro?: Livro;
  chaves(id: string) { return (this.fam ??= familias(this.db))(id); }
  /** O movimento como estava antes desta mudança, com as marcas. */
  visto(id: string) { return (this.livro ??= abrir(this.db)).movs.find(m => m.id === id); }
  v(k: string) { return this.novo.has(k) ? this.novo.get(k) : this.db[k]; }
  poe(k: string, d: any | null) { this.novo.set(k, d); }
  /** Junta campos numa marca. null tira o campo e volta ao que o banco diz. */
  marca(k: string, campos: Record<string, any>, rotulo: string) {
    const cur = { ...(this.v(k) ?? {}) }, por = { ...(cur.por ?? {}) };
    if (this.por === 'claude' && DONO.some(c => c in campos) && DONO.some(c => por[c] === 'pessoa')) { // o dono vale inteiro: trocar só um pedaço misturaria as duas marcas
      const dono = `${rotulo}: de quem é`; if (!this.mantidos.includes(dono)) this.mantidos.push(dono);
      campos = Object.fromEntries(Object.entries(campos).filter(([c]) => !DONO.includes(c)));
    }
    for (const [c, x] of Object.entries(campos)) {
      if (this.por === 'claude' && por[c] === 'pessoa') { if (!this.mantidos.includes(`${rotulo}: ${c}`)) this.mantidos.push(`${rotulo}: ${c}`); continue; }
      if (x === null) { delete cur[c]; delete por[c]; } else { cur[c] = x; por[c] = this.por; }
    }
    this.poe(k, Object.keys(por).length ? { ...cur, por } : null);
  }
}
export interface Feito { mudou: number; mantidos: string[]; desfazer: string | null; extra?: any }
let ultimo = 0; // duas mudanças no mesmo milésimo ainda têm ordem
export async function mudar(store: FinStore, por: Por, o_que: string, fn: (o: Obra) => any): Promise<Feito> {
  const o = new Obra(await store.all(), por), extra = fn(o), antes: FinDb = {}, ops: FinOp[] = [];
  for (const [sk, data] of o.novo) if (JSON.stringify(data) !== JSON.stringify(o.db[sk] ?? null)) { antes[sk] = o.db[sk] ?? null; ops.push({ sk, data }); }
  if (!ops.length) return { mudou: 0, mantidos: o.mantidos, desfazer: null, extra };
  ultimo = Math.max(Date.now(), ultimo + 1);
  const agora = new Date(ultimo).toISOString(), id = `${agora.replace(/\D/g, '').slice(0, 17)}-${randomBytes(3).toString('hex')}`;
  ops.push({ sk: `hist#${id}`, data: { quando: agora, por, o_que, antes }, ttl: Math.floor(Date.now() / 1000) + 180 * 86400 });
  await store.write(ops);
  return { mudou: ops.length - 1, mantidos: o.mantidos, desfazer: id, extra };
}
const pega = (o: Obra, id: unknown) => { const i = idDe(id), m = o.v(`mov#${i}`); if (!m) throw new Invalid(`Não achei o movimento ${i}.`); return { id: i, m }; };

// ---------- movimentos ----------
export interface Pessoa { quem: string; valor?: number; pct?: number }
export interface EdicaoMov { id: string; categoria?: string | null; de_quem?: string | null; valor_de_quem?: number | null; pessoas?: Pessoa[] | null; partes_iguais?: boolean; quitado?: boolean | null; quitado_por?: string[] | null; tipo?: string | null; entrada?: string | null; nome?: string | null; valor?: number | null; data?: string | null; nota?: string | null; oculta?: boolean | null; sempre?: boolean }
/** A divisão pedida, em frações da compra. O que não for de ninguém da lista é da pessoa. */
function divide(ps: unknown, abs: number, iguais?: unknown): { quem: string; f: number }[] {
  if (!Array.isArray(ps) || ps.length > 12) throw new Invalid('pessoas: mande uma lista de até 12.');
  if (new Set(ps.map(p => cleanId(str(p?.quem, 'quem', 60)))).size !== ps.length) throw new Invalid('pessoas: o mesmo nome apareceu duas vezes.');
  const out = ps.map(p => {
    const quem = str(p.quem, 'quem', 60), temV = p.valor != null, temP = p.pct != null;
    if (iguais === true) { if (temV || temP) throw new Invalid('partes_iguais: mande só os nomes, sem valor nem pct.'); return { quem, f: 1 / (ps.length + 1) }; }
    if (temV && temP) throw new Invalid(`${quem}: mande valor ou pct, não os dois.`);
    if (!temV && !temP && ps.length > 1) throw new Invalid(`${quem}: diga valor ou pct, ou use partes_iguais.`);
    return { quem, f: temV ? num(p.valor, 'valor', 0.01, MAX) / abs : temP ? num(p.pct, 'pct', 0.01, 100) && Number(p.pct) / 100 : 1 };
  });
  const soma = out.reduce((a, p) => a + p.f, 0);
  if (soma > 1 + 0.005 / abs + 1e-4) throw new Invalid('As partes somam mais do que a compra.');
  return soma > 1 ? out.map(p => ({ ...p, f: p.f / soma })) : out;
}
/** O que gravar quando a edição fala de quem é a compra. undefined = nada muda. */
function dono(o: Obra, e: EdicaoMov, m: any, abs: number): any[] | null | undefined {
  const minha = () => (regraDe(regrasDe(o.db), m.desc)?.quem ? [] : null); // com regra da loja, "é minha" precisa ficar escrito
  if (e.pessoas !== undefined) return e.pessoas === null || !e.pessoas.length ? minha() : divide(e.pessoas, abs, e.partes_iguais);
  if (e.de_quem === undefined && e.valor_de_quem === undefined) return undefined;
  if (e.de_quem === null) return minha();
  const cur = o.visto(e.id), ps = (cur?.partes ?? []).filter(p => p.quem);
  if (ps.length > 1) { // tela antiga, que só conhece uma pessoa, devolve os nomes juntos ao salvar outra coisa
    if (e.de_quem === cur!.de_quem) return undefined;
    if (e.de_quem === undefined) throw new Invalid('Esta compra é de mais de uma pessoa. Mande a divisão inteira em pessoas.');
  }
  const quem = e.de_quem !== undefined ? str(e.de_quem, 'de_quem', 60) : ps[0]?.quem;
  if (!quem) throw new Invalid('valor_de_quem: diga também de quem é.');
  if (e.valor_de_quem == null) return [{ quem, f: e.valor_de_quem === undefined && ps.length === 1 ? Math.min(1, ps[0].valor / abs) : 1 }];
  return divide([{ quem, valor: e.valor_de_quem }], abs);
}
export const editar = (store: FinStore, por: Por, itens: EdicaoMov[]) => mudar(store, por, `editou ${itens?.length} movimento(s)`, o => {
  if (!Array.isArray(itens) || !itens.length || itens.length > 200) throw new Invalid('itens: mande de 1 a 200.');
  const cats = new Set(categorias(o.db).map(c => c.id));
  for (const e of itens) {
    const { id, m } = pega(o, e.id), k = o.chaves(id), c: Record<string, any> = {}, so: Record<string, any> = {};
    const poe = (campo: string, v: any) => { (DA_COMPRA.includes(campo) ? c : so)[campo] = v; };
    const nn = <T>(v: T | null, f: (v: T) => any) => (v === null ? null : f(v as T));
    if (e.categoria !== undefined) poe('cat', nn(e.categoria, v => { if (!cats.has(v)) throw new Invalid(`Categoria "${v}" não existe.`); return v; }));
    const ps = dono(o, e, m, Math.abs(num(e.valor ?? o.v(k.own)?.valor ?? m.valor, 'valor', -MAX, MAX)) || Math.abs(m.valor));
    if (ps !== undefined) { c.partes = ps; c.quem = null; c.parte = null; }
    if (e.quitado_por !== undefined) { if (e.quitado_por !== null && (!Array.isArray(e.quitado_por) || e.quitado_por.length > 12)) throw new Invalid('quitado_por: mande uma lista de nomes.'); poe('quitado', e.quitado_por?.length ? e.quitado_por.map(v => cleanId(str(v, 'quitado_por', 60))) : null); }
    else if (e.quitado !== undefined) poe('quitado', e.quitado === false ? null : nn(e.quitado, v => sim(v, 'quitado')));
    if (e.tipo !== undefined) poe('tipo', nn(e.tipo, v => um(v, TIPOS, 'tipo')));
    if (e.entrada !== undefined) poe('entrada', nn(e.entrada, v => um(v, ENTRADAS, 'entrada')));
    if (e.nota !== undefined) poe('nota', nn(e.nota, v => str(v, 'nota', 300)));
    if (e.oculta !== undefined) poe('oculta', e.oculta === false ? null : nn(e.oculta, v => sim(v, 'oculta')));
    // lançado à mão: o próprio registro muda. Do banco: a correção fica na marca
    const campos = { ...(e.nome !== undefined ? { nome: nn(e.nome, v => str(v, 'nome', 80)) } : {}), ...(e.valor !== undefined ? { valor: nn(e.valor, v => num(v, 'valor', -MAX, MAX)) } : {}), ...(e.data !== undefined ? { data: nn(e.data, v => date(v)) } : {}) } as Record<string, any>;
    if (campos.valor === 0) throw new Invalid('valor: não pode ser zero. Para tirar, exclua.');
    if (m.manual) { const { nome, ...resto } = campos, n = { ...m }; if (nome) n.desc = nome; for (const x in resto) if (resto[x] !== null) n[x] = resto[x]; o.poe(`mov#${id}`, n); }
    else for (const x in campos) poe(x, campos[x]);
    const rotulo = m.nome ?? m.desc;
    if (k.compra[0] === k.own) { if (Object.keys(c).length + Object.keys(so).length) o.marca(k.own, { ...c, ...so }, rotulo); }
    else {
      if (Object.keys(so).length) o.marca(k.own, so, rotulo);
      if (Object.keys(c).length) { // parcelas: uma marca para todas. Se o banco já gerou mais de uma, todas ficam iguais
        const ja = k.compra.filter(x => o.v(x));
        for (const x of ja.length ? ja : [k.compra[0]]) o.marca(x, c, rotulo);
        if (c.partes !== undefined) for (const x of k.irmas) if (DONO.some(f => o.v(x)?.[f] !== undefined)) o.marca(x, { quem: null, parte: null, partes: null }, rotulo);
      }
    }
    if (e.sempre) regra(o, loja(m.desc), { ...(e.categoria !== undefined ? { cat: e.categoria } : {}), ...(e.de_quem !== undefined ? { quem: e.de_quem } : {}), ...(e.tipo !== undefined ? { tipo: e.tipo } : {}) }, rotulo);
  }
});
export const adicionar = (store: FinStore, por: Por, a: any) => mudar(store, por, 'incluiu um movimento', o => {
  const id = `m-${Date.now().toString(36)}${randomBytes(2).toString('hex')}`, valor = num(a.valor, 'valor', -MAX, MAX);
  if (!valor) throw new Invalid('valor: não pode ser zero.');
  let conta = 'mao';
  if (a.conta) { conta = idDe(a.conta, 'conta'); if (!o.v(`conta#${conta}`)) throw new Invalid('Essa conta não existe. Veja as contas em ver_financas.'); }
  o.poe(`mov#${id}`, { conta, data: date(a.data), desc: str(a.nome, 'nome', 80), valor, manual: true });
  const c: Record<string, any> = {};
  if (a.categoria) { if (!categorias(o.db).some(x => x.id === a.categoria)) throw new Invalid(`Categoria "${a.categoria}" não existe.`); c.cat = a.categoria; }
  if (a.pessoas?.length) c.partes = divide(a.pessoas, Math.abs(valor), a.partes_iguais);
  else if (a.de_quem) c.partes = divide([{ quem: a.de_quem, ...(a.valor_de_quem ? { valor: a.valor_de_quem } : {}) }], Math.abs(valor));
  if (a.nota) c.nota = str(a.nota, 'nota', 300);
  if (a.tipo) c.tipo = um(a.tipo, TIPOS, 'tipo');
  if (Object.keys(c).length) o.marca(`marca#t:${id}`, c, a.nome);
  return { id };
});
/** Do banco: some das telas e das contas, e o sync não traz de volta. Lançado à mão: apaga de verdade (dá para desfazer). */
export const excluir = (store: FinStore, por: Por, ids: unknown[]) => mudar(store, por, `excluiu ${ids?.length} movimento(s)`, o => {
  if (!Array.isArray(ids) || !ids.length || ids.length > 200) throw new Invalid('ids: mande de 1 a 200.');
  for (const x of ids) {
    const { id, m } = pega(o, x);
    if (m.manual) { o.poe(`mov#${id}`, null); if (o.v(`marca#t:${id}`)) o.poe(`marca#t:${id}`, null); } else o.marca(`marca#t:${id}`, { oculta: true }, m.desc);
    solta(o, id);
  }
});
/** Tira o movimento de qualquer acerto: o Pix volta a contar como entrada, a compra volta a estar em aberto. */
function solta(o: Obra, id: string) {
  if (o.v(`acerto#${id}`)) o.poe(`acerto#${id}`, null);
  for (const k of Object.keys(o.db)) if (k.startsWith('acerto#') && o.v(k)?.itens.some((i: any) => i.mov === id)) { const itens = o.v(k).itens.filter((i: any) => i.mov !== id); o.poe(k, itens.length ? { ...o.v(k), itens } : null); }
}
export const restaurar = (store: FinStore, por: Por, ids: unknown[]) => editar(store, por, (Array.isArray(ids) ? ids : []).map(id => ({ id: String(id), oculta: false })));

/** Em que meses uma pessoa vai pagar o que deve. Sem ids, vale para tudo o que ela deve hoje, da compra mais antiga para a mais nova. mes null desfaz o combinado. */
export const combinar = (store: FinStore, por: Por, a: { quem: string; mes?: string | null; vezes?: number; por_mes?: number; ids?: unknown[] }, hoje: string) => mudar(store, por, 'combinou um pagamento', o => {
  const pedido = str(a.quem, 'quem', 60), l = abrir(o.db), ids = a.ids?.length ? a.ids.map(x => pega(o, x).id) : null;
  const devem = l.visiveis.filter(m => (ids ? ids.includes(m.id) : m.data <= hoje)).flatMap(m => m.partes.filter(p => p.quem && p.falta > 0).map(p => ({ m, p, k: cleanId(p.quem!) })));
  const nomes = new Map(devem.map(d => [d.k, d.p.quem!])), certos = nomes.has(cleanId(pedido)) ? [cleanId(pedido)] : [...nomes].filter(([, n]) => mesmo(n, pedido)).map(([k]) => k);
  if (certos.length !== 1) throw new Invalid(certos.length ? `Há mais de uma pessoa com esse nome: ${certos.map(k => nomes.get(k)).join(', ')}.` : `${pedido} não deve nada ${ids ? 'nessas compras' : 'hoje'}.${nomes.size ? ` Quem deve: ${[...nomes.values()].join(', ')}.` : ''}`);
  const k = certos[0], dela = devem.filter(d => d.k === k).sort((x, y) => x.m.data.localeCompare(y.m.data) || (x.m.parcela ?? 0) - (y.m.parcela ?? 0) || x.m.id.localeCompare(y.m.id)), total = r2(dela.reduce((s, d) => s + d.p.falta, 0));
  const meses: { mes: string; valor: number }[] = [];
  if (a.mes !== null) {
    const mes = str(a.mes, 'mes', 7); if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) throw new Invalid('mes: use AAAA-MM.');
    if (mes < hoje.slice(0, 7)) throw new Invalid('mes: escolha este mês ou um adiante.');
    if (a.vezes !== undefined && a.por_mes !== undefined) throw new Invalid('Mande vezes ou por_mes, não os dois.');
    const em = (n: number) => { const t = +mes.slice(0, 4) * 12 + +mes.slice(5, 7) - 1 + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; };
    if (a.por_mes !== undefined) { const v = num(a.por_mes, 'por_mes', 0.01, MAX); if (total / v > 120) throw new Invalid('por_mes: passaria de 10 anos.'); for (let r = total, n = 0; r > 0; r = r2(r - v), n++) meses.push({ mes: em(n), valor: r2(Math.min(v, r)) }); }
    else { const n = a.vezes === undefined ? 1 : num(a.vezes, 'vezes', 1, 120); if (!Number.isInteger(n)) throw new Invalid('vezes: use um número inteiro.'); for (let i = 0, antes = 0; i < n; i++) { const ate = r2((total * (i + 1)) / n); meses.push({ mes: em(i), valor: r2(ate - antes) }); antes = ate; } }
  }
  const fila = meses.map(x => ({ ...x }));
  for (const d of dela) {
    const plano: { mes: string; valor: number }[] = [];
    for (let r = d.p.falta; r > 0 && fila.length;) { const v = Math.min(r, fila[0].valor); if (v > 0) plano.push({ mes: fila[0].mes, valor: r2(v) }); r = r2(r - v); fila[0].valor = r2(fila[0].valor - v); if (fila[0].valor <= 0) fila.shift(); }
    const key = o.chaves(d.m.id).own, { [k]: _, ...outros } = o.v(key)?.combinado ?? {}, novo = plano.length ? { ...outros, [k]: plano } : outros;
    o.marca(key, { combinado: Object.keys(novo).length ? novo : null }, d.m.nome);
  }
  return { quem: nomes.get(k), total, meses, compras: dela.length };
});

/** Liga um Pix recebido às compras que ele pagou. Sem valor, cobre cada compra até o Pix acabar. Lista vazia desliga. */
export const ligar = (store: FinStore, por: Por, pixId: unknown, compras: { id: string; valor?: number; quem?: string }[]) => mudar(store, por, 'ligou um Pix a compras', o => {
  const { id, m } = pega(o, pixId);
  if (!Array.isArray(compras) || compras.length > 60) throw new Invalid('compras: mande uma lista de até 60.');
  const l = abrir(o.db), p = l.movs.find(x => x.id === id)!;
  if (p.valor <= 0) throw new Invalid('O primeiro tem de ser um valor que entrou.');
  if (!compras.length) { o.poe(`acerto#${id}`, null); return; }
  let resta = p.valor;
  const itens = compras.map(c => {
    const x = l.movs.find(y => y.id === idDe(c.id, 'compra'));
    if (!x || x.valor >= 0) throw new Invalid(`A compra ${c.id} não existe ou não é uma saída.`);
    const outros = r2(x.pix.filter(q => q.id !== id).reduce((a, q) => a + q.valor, 0)), livre = r2(-x.valor - outros);
    // numa compra dividida, este Pix é de quem? De quem foi dito, ou da pessoa da lista com o nome de quem pagou
    const dela = x.partes.find(p => p.quem && (c.quem !== undefined ? cleanId(p.quem) === cleanId(str(c.quem, 'quem', 60)) : m.quem && mesmo(p.quem, m.quem)));
    if (c.quem !== undefined && !dela) throw new Invalid(`"${x.nome}" não tem parte de ${c.quem}.`);
    const meus = x.pix.filter(q => q.id === id).reduce((a, q) => a + q.valor, 0), daPessoa = dela && x.partes.length > 1 ? r2(Math.min(dela.falta + meus, livre)) : 0;
    const valor = c.valor !== undefined ? num(c.valor, 'valor', 0.01, MAX) : r2(Math.min(resta, daPessoa || (x.de_quem && x.de_outros > outros ? x.de_outros - outros : livre)));
    if (valor <= 0) throw new Invalid(`O Pix não chega para "${x.nome}", ou ela já foi paga.`);
    if (valor > livre + 0.005) throw new Invalid(`"${x.nome}" só tem ${livre} em aberto.`);
    resta = r2(resta - valor);
    if (!x.de_quem && m.quem) o.marca(o.chaves(x.id).own, { partes: [{ quem: m.quem, f: Math.min(1, r2(outros + valor) / -x.valor) }], quem: null, parte: null }, x.nome);
    return { mov: x.id, valor, ...(dela && x.partes.length > 1 ? { quem: dela.quem } : {}) };
  });
  if (resta < -0.005) throw new Invalid('As compras somam mais do que o Pix.');
  if (new Set(itens.map(i => i.mov)).size !== itens.length) throw new Invalid('A mesma compra apareceu duas vezes.');
  o.poe(`acerto#${id}`, { itens, por });
  return { sobrou: resta };
});

// ---------- categorias e regras ----------
function regra(o: Obra, chave: string, campos: Record<string, any>, nome: string) {
  const k = `regra#${chave}`, cur = o.v(k);
  if (cur?.por === 'pessoa' && o.por === 'claude') { o.mantidos.push(`regra de ${nome}`); return; }
  const n = { ...cur, ...campos, por: o.por, nome };
  for (const c of ['cat', 'quem', 'tipo']) if (n[c] === null) delete n[c];
  o.poe(k, n.cat || n.quem || n.tipo ? n : null);
}
export const salvarRegra = (store: FinStore, por: Por, a: any) => mudar(store, por, 'salvou uma regra', o => {
  const chave = cleanId(str(a.texto, 'texto', 60)), c: Record<string, any> = {};
  if (chave.length < 3) throw new Invalid('texto: use pelo menos 3 letras.');
  if (a.categoria !== undefined) { if (a.categoria !== null && !categorias(o.db).some(x => x.id === a.categoria)) throw new Invalid(`Categoria "${a.categoria}" não existe.`); c.cat = a.categoria; }
  if (a.de_quem !== undefined) c.quem = a.de_quem === null ? null : str(a.de_quem, 'de_quem', 60);
  if (a.tipo !== undefined) c.tipo = a.tipo === null ? null : um(a.tipo, TIPOS, 'tipo');
  if (!Object.keys(c).length) throw new Invalid('Diga a categoria, o dono ou o tipo.');
  regra(o, chave, c, a.texto);
  return { id: chave };
});
export const apagarRegra = (store: FinStore, por: Por, id: unknown) => mudar(store, por, 'apagou uma regra', o => { const k = `regra#${idDe(id)}`; if (!o.v(k)) throw new Invalid('Essa regra não existe.'); o.poe(k, null); });
export const salvarCategoria = (store: FinStore, por: Por, a: any) => mudar(store, por, 'salvou uma categoria', o => {
  const nome = str(a.nome, 'nome', 40), id = a.id ? idDe(a.id) : cleanId(nome);
  o.poe(`cat#${id}`, { nome });
  return { id };
});
export const apagarCategoria = (store: FinStore, por: Por, idv: unknown, para?: string | null) => mudar(store, por, 'apagou uma categoria', o => {
  const id = idDe(idv), cats = categorias(o.db);
  if (!cats.some(c => c.id === id)) throw new Invalid('Essa categoria não existe.');
  if (para && (para === id || !cats.some(c => c.id === para))) throw new Invalid('mover_para: categoria inválida.');
  o.poe(`cat#${id}`, { apagada: true });
  for (const k in o.db) if ((k.startsWith('marca#') || k.startsWith('regra#')) && o.db[k].cat === id) {
    const { cat, ...resto } = o.db[k], por = { ...resto.por };
    if (para) o.poe(k, { ...o.db[k], cat: para });
    else if (k.startsWith('regra#')) o.poe(k, resto.quem || resto.tipo ? resto : null);
    else { delete por.cat; o.poe(k, Object.keys(por).length ? { ...resto, por } : null); }
  }
});

// ---------- investimentos ----------
export const salvarAtivo = (store: FinStore, por: Por, a: any) => mudar(store, por, a.id ? 'editou um investimento' : 'incluiu um investimento', o => {
  const c: Record<string, any> = {}, opc = (k: string, campo: string, f: (v: any) => any) => { if (a[k] !== undefined) c[campo] = a[k] === null ? null : f(a[k]); };
  opc('nome', 'nome', v => str(v, 'nome', 80)); opc('tipo', 'tipo', v => um(v, TIPOS_ATIVO, 'tipo')); opc('codigo', 'codigo', v => str(v, 'codigo', 20));
  opc('saldo', 'saldo', v => num(v, 'saldo', 0, MAX)); opc('aplicado', 'aplicado', v => num(v, 'aplicado', 0, MAX)); opc('quantidade', 'qtd', v => num(v, 'quantidade', 0, 1e9));
  opc('emissao', 'emissao', v => date(v, 'emissao')); opc('vencimento', 'vence', v => date(v, 'vencimento')); opc('taxa', 'taxa', v => str(v, 'taxa', 60)); opc('emissor', 'emissor', v => str(v, 'emissor', 60));
  opc('oculto', 'oculta', v => sim(v, 'oculto') || null);
  if (!a.id) {
    if (!c.nome || !c.tipo || c.saldo === undefined) throw new Invalid('Para incluir: nome, tipo e saldo.');
    const id = `m-${Date.now().toString(36)}${randomBytes(2).toString('hex')}`;
    o.poe(`inv#${id}`, { ...Object.fromEntries(Object.entries(c).filter(([, v]) => v !== null)), manual: true });
    return { id };
  }
  const id = idDe(a.id), cur = o.v(`inv#${id}`);
  if (!cur) throw new Invalid('Esse investimento não existe.');
  if (!Object.keys(c).length) throw new Invalid('Diga o que mudar.');
  if (cur.manual) o.poe(`inv#${id}`, Object.fromEntries(Object.entries({ ...cur, ...c }).filter(([, v]) => v !== null))); else o.marca(`marca#i:${id}`, c, cur.nome);
  return { id };
});
export const excluirAtivo = (store: FinStore, por: Por, idv: unknown) => mudar(store, por, 'excluiu um investimento', o => {
  const id = idDe(idv), cur = o.v(`inv#${id}`);
  if (!cur) throw new Invalid('Esse investimento não existe.');
  if (cur.manual) o.poe(`inv#${id}`, null); else o.marca(`marca#i:${id}`, { oculta: true }, cur.nome);
});

// ---------- histórico ----------
export const historico = (db: FinDb, n = 20) => Object.keys(db).filter(k => k.startsWith('hist#')).sort().reverse().slice(0, n).map(k => ({ id: k.slice(5), quando: db[k].quando, por: db[k].por, o_que: db[k].o_que, itens: Object.keys(db[k].antes).length }));
/** Volta ao que era antes de uma mudança (a última, sem id). O próprio desfazer entra no histórico. */
export const desfazer = (store: FinStore, id?: string) => mudar(store, 'pessoa', 'desfez uma mudança', o => {
  const k = id ? `hist#${idDe(id)}` : Object.keys(o.db).filter(x => x.startsWith('hist#')).sort().pop();
  if (!k || !o.db[k]) throw new Invalid('Não há o que desfazer.');
  for (const [sk, antes] of Object.entries(o.db[k].antes)) if (!sk.startsWith('mov#') || antes === null || (antes as any).manual) o.poe(sk, antes);
  return { desfeito: o.db[k].o_que };
});
