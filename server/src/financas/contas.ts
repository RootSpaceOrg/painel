// As contas das finanças, puras: recebem o banco inteiro e devolvem o que as telas e o Claude mostram. Testes: server/test/financas.test.ts.
import { cleanId, shiftDay } from '../../../app/src/lib/fit.ts';
import type { Ativo, Caixa, Divida, Estado, Fatura, Investido, Movimento, Palpite, QuemMarcou, TipoMov, VistaFinancas } from '../../../app/src/lib/financas.ts';
import type { FinDb } from './banco.ts';
import { categorias, contem, loja, palpite } from './categorias.ts';

export const r2 = (x: number) => Math.round((x + Number.EPSILON * Math.sign(x)) * 100) / 100;
const soma = (xs: number[]) => r2(xs.reduce((a, b) => a + b, 0));
export const de = <T = any>(db: FinDb, tipo: string): (T & { id: string })[] => Object.keys(db).filter(k => k.startsWith(tipo + '#')).map(k => ({ ...db[k], id: k.slice(tipo.length + 1) }));
const dias = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const mais = (mes: string, n: number) => { const t = +mes.slice(0, 4) * 12 + +mes.slice(5, 7) - 1 + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; };
const noDia = (mes: string, dia: number) => `${mes}-${String(Math.min(dia, new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7), 0)).getUTCDate())).padStart(2, '0')}`;
export const EMPRESA = /^(a )?empresa$/i;

// ---------- marcas ----------
/** Parcelas da mesma compra dividem a marca: dizer "essa é do João" uma vez vale para as doze. */
export function chaves(m: any, id: string) {
  const own = `marca#t:${id}`;
  return { own, compra: m.total > 1 ? `marca#c:${cleanId(`${m.conta.slice(0, 8)}-${loja(m.desc).slice(0, 30)}-${m.total}-${m.compra ?? Math.round(Math.abs(m.valor))}`)}` : own };
}
export const DA_COMPRA = ['cat', 'quem', 'parte', 'nome', 'nota']; // campos que valem para todas as parcelas; o resto é só deste movimento

// ---------- tipo de cada movimento ----------
const TEXTO = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const FATURA = /\bfatura\b|pag\w*\s+(de\s+|do\s+)?cart(ao)?\b|cartao\s+(de\s+)?cred|\bint(ernet)?\s+(personn?|uniclas\w*|itau)\b.*\b(mc|visa|master|plat|black|gold)|\b(uniclass|itaucard|personnalite)\b.*\b(mc|visa|master|plat|black|gold)/;
const RENDE = /\brend(imento)?s?\b|juros s(obre|\/)? ?(o )?cap|dividendo|\bjs?cp\b/;
const INVESTE = /\baplic(?!ativ)|\bresg|\bapl\b|\bres aplic|\bcdb\b|\blci\b|\blca\b|tesouro|corretora(?! (de )?seg)|\bprev\b|\bbolsa\b(?! (de )?(estud|famil|atleta))|compra de acoes/;
/** Conta da corretora do próprio banco: no Itaú, "COR" abre a descrição. A palavra seguinte confirma, para "Cor e Arte Tintas" seguir sendo loja. */
const CORRETORA = /\bitaucor\b|^cor (oper\w*|liq\w*|b3|compra|venda|resg\w*|amort\w*|td)\b/;
/** O que a corretora ou o governo cobram é custo de verdade, não dinheiro que mudou de lugar. */
const CUSTO = /custodia|corretagem|emolument|\btaxa\b|\btx\b|tarifa|\biof\b|\birr?f?\b|imposto/;
/** Pix ou TED para uma corretora de valores (de seguros não). */
const VALORES = /\b(cctvm|ctvm|dtvm)\b|(corretora|distribuidora) .*(titulos|valores)/;
function tipoDe(m: any, cartao: boolean, pagos: Set<string>, id: string): { tipo: TipoMov; entrada: string | null } {
  const t = TEXTO(m.desc), op = m.op ?? '', dica = m.dica ?? '';
  const investe = !CUSTO.test(t) && (INVESTE.test(t) || CORRETORA.test(t) || (!m.fisica && VALORES.test(TEXTO(m.quem ?? ''))));
  const e = (tipo: TipoMov, entrada: string | null = null) => ({ tipo, entrada });
  if (cartao) return m.valor < 0 ? e('gasto') : op.startsWith('PAGAMENTO') || /\bpag(amento|to)?\b/.test(t) ? e('pagamento') : e('estorno');
  if (m.valor < 0) {
    if (pagos.has(id) || FATURA.test(t) || dica === 'Credit card payment') return e('fatura');
    if (m.proprio || dica.startsWith('Same person')) return e('interna');
    return investe ? e('investimento') : e('gasto');
  }
  if (m.proprio || dica.startsWith('Same person')) return e('interna');
  if (op === 'RENDIMENTO_APLIC_FINANCEIRA' || RENDE.test(t) || dica.startsWith('Proceeds')) return e('entrada', 'rendimentos');
  if (op === 'RESGATE_APLIC_FINANCEIRA' || investe) return e('investimento');
  if (/estorno|devoluc/.test(t) || op === 'ESTORNO') return e('estorno');
  return e('entrada', op === 'FOLHA_PAGAMENTO' || op === 'PORTABILIDADE_SALARIO' || /salario|folha/.test(t) || dica === 'Salary' ? 'trabalho' : 'outras');
}

/** Saídas da conta que são o pagamento de uma fatura conectada: mesmo valor, até 5 dias de distância. Cada pagamento casa uma vez. */
function casados(db: FinDb, movs: any[], contas: Map<string, any>) {
  const pagos = [
    ...movs.filter(m => contas.get(m.conta)?.tipo === 'cartao' && m.valor > 0 && ((m.op ?? '').startsWith('PAGAMENTO') || /\bpag/.test(TEXTO(m.desc)))).map(m => ({ data: m.data, valor: m.valor })),
  ];
  for (const f of de(db, 'fatura')) for (const p of f.pagos ?? []) if (!pagos.some(x => x.valor === p.valor && Math.abs(dias(x.data, p.data)) <= 5)) pagos.push(p);
  const livres = [...pagos], out = new Set<string>();
  for (const m of movs) {
    if (m.valor >= 0 || contas.get(m.conta)?.tipo === 'cartao' || m.quem) continue; // Pix com nome de gente não é fatura
    const i = livres.findIndex(p => Math.abs(p.valor + m.valor) < 0.005 && Math.abs(dias(p.data, m.data)) <= 5);
    if (i >= 0) { livres.splice(i, 1); out.add(m.id); }
  }
  return { ids: out, sabe: pagos.length > 0 };
}

// ---------- faturas ----------
/** Em que fatura cada compra cai: a que o banco disse; sem isso, pela data de fechamento do cartão. */
function ciclos(db: FinDb) {
  const por = new Map<string, any[]>();
  for (const f of de(db, 'fatura')) por.set(f.conta, [...(por.get(f.conta) ?? []), f]);
  for (const l of por.values()) l.sort((a, b) => a.vence.localeCompare(b.vence));
  const fecho = (conta: any) => {
    const ult = por.get(conta?.id)?.at(-1), vence = ult?.vence ?? conta?.vence ?? null, fecha = ult?.fecha ?? (vence ? shiftDay(vence, -7) : null);
    return fecha && vence ? { dia: +fecha.slice(8), folga: Math.max(1, dias(fecha, vence)) } : { dia: 31, folga: 7 };
  };
  return {
    por, fecho,
    de(m: any, conta: any): string {
      const fs = por.get(m.conta) ?? [], f = m.fatura && fs.find(x => x.id === m.fatura);
      if (f) return f.vence.slice(0, 7);
      const { dia, folga } = fecho(conta), mes = m.data.slice(0, 7), c = m.data <= noDia(mes, dia) ? noDia(mes, dia) : noDia(mais(mes, 1), dia);
      let ciclo = shiftDay(c, folga).slice(0, 7);
      // a fatura desse mês já fechou sem esta compra, e ela é do finzinho: caiu na seguinte
      const fechada = fs.find(x => x.vence.slice(0, 7) === ciclo);
      if (fechada && !m.manual && fs.some(x => x.temMovs) && dias(m.data, fechada.fecha ?? shiftDay(fechada.vence, -folga)) <= 10) ciclo = mais(ciclo, 1);
      return ciclo;
    },
  };
}

// ---------- o banco inteiro, já com as marcas ----------
export interface Livro { movs: Movimento[]; visiveis: Movimento[]; contas: any[]; ciclos: ReturnType<typeof ciclos>; db: FinDb; nomes: Map<string, string> }
export function abrir(db: FinDb): Livro {
  const contas = de(db, 'conta'), porId = new Map(contas.map(c => [c.id, c]));
  // valores e datas corrigidos entram antes de tudo: é com eles que as contas são feitas
  const crus = de(db, 'mov').map(m => {
    const k = chaves(m, m.id), a = db[k.compra] ?? {}, b = k.own === k.compra ? {} : db[k.own] ?? {}, mk = { ...a, ...b, por: { ...a.por, ...b.por } };
    return { ...m, mk, valor: mk.valor ?? m.valor, data: mk.data ?? m.data };
  });
  const { ids: pagos, sabe } = casados(db, crus.filter(m => !m.mk.oculta), porId);
  for (const f of de(db, 'fatura')) if (crus.some(m => m.fatura === f.id)) db[`fatura#${f.id}`].temMovs = true;
  const cs = ciclos(db), regras = de(db, 'regra').sort((a, b) => b.id.length - a.id.length);
  const nomes = new Map(categorias(db).map(c => [c.id, c.nome]));
  const volta = new Map<string, { id: string; valor: number }[]>(), gastoPix = new Map<string, number>();
  for (const a of de(db, 'acerto')) {
    for (const i of a.itens) volta.set(i.mov, [...(volta.get(i.mov) ?? []), { id: a.id, valor: i.valor }]);
    gastoPix.set(a.id, soma(a.itens.map((i: any) => i.valor)));
  }

  const movs: Movimento[] = crus.map(m => {
    const mk = m.mk, conta = porId.get(m.conta), cartao = conta?.tipo === 'cartao', chave = loja(m.desc), regra = regras.find(r => contem(chave, r.id));
    const auto = tipoDe(m, cartao, pagos, m.id);
    // quem já disse a categoria ou o dono de uma saída disse que ela é gasto: o palpite de investimento não passa por cima
    const disse = (['cat', 'quem'] as const).some(c => (mk[c] != null && mk.por?.[c] === 'pessoa') || (regra?.por === 'pessoa' && regra[c] != null));
    const tipo: TipoMov = mk.tipo ?? regra?.tipo ?? (auto.tipo === 'investimento' && m.valor < 0 && disse ? 'gasto' : auto.tipo);
    let cat: string | null = null, por: QuemMarcou | null = null;
    if (tipo === 'gasto' || tipo === 'estorno' || tipo === 'fatura') {
      if (mk.cat !== undefined && mk.cat !== null) { cat = mk.cat; por = mk.por?.cat ?? 'pessoa'; }
      else if (regra?.cat) { cat = regra.cat; por = 'regra'; }
      else if (tipo === 'fatura') cat = sabe && !pagos.has(m.id) ? 'outro-cartao' : null; // fatura de um cartão que não está aqui: o gasto só aparece assim
      else { cat = palpite(chave, m.mcc) ?? (m.quem && m.fisica && m.valor < 0 ? 'pessoas' : null); por = cat ? 'sugestao' : null; }
      if (cat && !nomes.has(cat)) { cat = null; por = null; }
    }
    const abs = Math.abs(m.valor), pix = volta.get(m.id) ?? [], recebido = soma(pix.map(p => p.valor));
    const quem = m.valor < 0 ? (mk.quem !== undefined ? mk.quem : regra?.quem ?? null) : null;
    const outros = m.valor < 0 ? r2(Math.min(abs, Math.max(quem ? mk.parte ?? abs : 0, recebido))) : 0;
    return {
      id: m.id, data: m.data, nome: mk.nome ?? m.nome ?? chama(m), descricao: m.desc, valor: m.valor, tipo, entrada: tipo === 'entrada' ? mk.entrada ?? auto.entrada ?? 'outras' : null,
      conta: m.conta, conta_nome: conta ? `${conta.nome}${conta.final ? ` ${conta.final}` : ''}` : 'Lançado à mão', cartao, fatura: cartao ? cs.de(m, conta) : null,
      parcela: m.parc ?? null, parcelas: m.total > 1 ? m.total : null, pendente: !!m.pend,
      categoria: cat, categoria_nome: cat ? nomes.get(cat)! : 'Sem categoria', categoria_por: por,
      de_quem: quem, de_outros: outros, recebido, falta: mk.quitado ? 0 : r2(outros - recebido),
      nota: mk.nota ?? null, manual: !!m.manual, oculta: !!mk.oculta, editada: ['valor', 'data', 'nome', 'tipo'].some(k => mk[k] !== undefined), pix: m.valor < 0 ? pix : (db[`acerto#${m.id}`]?.itens ?? []).map((i: any) => ({ id: i.mov, valor: i.valor })),
    };
  }).sort((a, b) => b.data.localeCompare(a.data) || a.id.localeCompare(b.id));
  return { movs, visiveis: movs.filter(m => !m.oculta), contas, ciclos: cs, db, nomes };
}
const MIUDAS = new Set(['a', 'com', 'da', 'das', 'de', 'do', 'dos', 'e', 'em', 'na', 'no', 'para', 'por']), SIGLAS = new Set(['CDB', 'DOC', 'FGTS', 'FII', 'INSS', 'IOF', 'IPTU', 'IPVA', 'IR', 'LCA', 'LCI', 'TED']);
/** "POSTO DO JOAO 03/12" -> "Posto do Joao": sem a data colada no fim nem a gritaria do banco. */
const limpa = (d: string) => {
  const s = d.replace(/\s*\d{2}\/\d{2}\s*$/, '').replace(/\s{2,}/g, ' ').trim();
  return s !== s.toUpperCase() ? s : s.split(' ').map((w, i) => (SIGLAS.has(w) ? w : i && MIUDAS.has(w.toLowerCase()) ? w.toLowerCase() : w.charAt(0) + w.slice(1).toLowerCase())).join(' ');
};
/** O banco corta o nome no Pix; quando ele diz quem foi, vale o nome inteiro. */
const chama = (m: any) => (m.quem && /^pix\b/i.test(m.desc) ? `Pix ${m.valor > 0 ? 'de' : 'para'} ${limpa(m.quem)}` : limpa(m.desc));

// ---------- o que entrou, o que saiu ----------
/** Movimento da conta entre dois dias. Transferência entre contas suas e aplicação não são entrada nem saída. */
export function caixa(l: Livro, de: string, ate: string): Caixa {
  const ms = l.visiveis.filter(m => !m.cartao && m.data >= de && m.data <= ate);
  const c: Caixa = { entrou: 0, saiu: 0, sobra: 0, guardou: 0, entradas: { trabalho: 0, reembolsos: 0, rendimentos: 0, outras: 0 }, saidas: { faturas: 0, outras: 0 } };
  for (const m of ms) {
    if (m.tipo === 'entrada' || (m.tipo === 'estorno' && m.valor > 0)) {
      const volta = m.tipo === 'estorno' || m.entrada === 'reembolsos' ? m.valor : Math.min(m.valor, soma(m.pix.map(p => p.valor)));
      c.entradas.reembolsos += volta;
      if (m.valor > volta) c.entradas[(m.entrada && m.entrada !== 'reembolsos' ? m.entrada : 'outras') as keyof Caixa['entradas']] += m.valor - volta;
    } else if (m.tipo === 'fatura') c.saidas.faturas -= m.valor;
    else if (m.tipo === 'gasto') c.saidas.outras -= m.valor;
    else if (m.tipo === 'investimento') c.guardou -= m.valor;
  }
  for (const o of [c.entradas, c.saidas] as Record<string, number>[]) for (const k in o) o[k] = r2(o[k]);
  c.entrou = soma(Object.values(c.entradas)); c.saiu = soma(Object.values(c.saidas)); c.sobra = r2(c.entrou - c.saiu); c.guardou = r2(c.guardou);
  return c;
}
/** Quanto de um movimento é gasto seu. Fatura conectada fica fora: o gasto são as compras dela, e contar as duas dobraria. */
export const meu = (m: Movimento) => (m.tipo === 'gasto' ? r2(-m.valor - m.de_outros) : m.tipo === 'estorno' && m.cartao ? -m.valor : m.tipo === 'fatura' && m.categoria ? r2(-m.valor - m.de_outros) : 0);
/** Gastos seus por categoria, pela data da compra (parcela conta no mês dela). */
export function gastos(l: Livro, de: string, ate: string, antes?: [string, string]) {
  const t = new Map<string, { total: number; anterior: number }>();
  const passa = (a: string, b: string, k: 'total' | 'anterior') => {
    for (const m of l.visiveis) if (m.data >= a && m.data <= b) { const v = meu(m); if (v) { const c = m.categoria ?? '', x = t.get(c) ?? { total: 0, anterior: 0 }; x[k] += v; t.set(c, x); } }
  };
  passa(de, ate, 'total'); if (antes) passa(...antes, 'anterior');
  return [...t].map(([id, x]) => ({ id, nome: l.nomes.get(id) ?? 'Sem categoria', total: r2(x.total), anterior: r2(x.anterior) })).filter(x => x.total > 0 || x.anterior > 0).sort((a, b) => b.total - a.total);
}

export function faturas(l: Livro, hoje: string): Fatura[] {
  const por = new Map<string, Movimento[]>();
  for (const m of l.visiveis) if (m.fatura && m.tipo !== 'pagamento') por.set(m.fatura, [...(por.get(m.fatura) ?? []), m]);
  const fechadas = [...l.ciclos.por.entries()].flatMap(([conta, fs]) => fs.map(f => ({ ...f, conta })));
  const todos = [...new Set([...por.keys(), ...fechadas.map(f => f.vence.slice(0, 7))])].sort().reverse();
  return todos.map(ciclo => {
    const ms = por.get(ciclo) ?? [];
    const cartoes = l.contas.filter(c => c.tipo === 'cartao').flatMap(c => {
      const f = fechadas.find(x => x.conta === c.id && x.vence.slice(0, 7) === ciclo), xs = ms.filter(m => m.conta === c.id);
      if (!f && !xs.length) return [];
      const { dia, folga } = l.ciclos.fecho(c), prev = [mais(ciclo, -1), ciclo].map(m => shiftDay(noDia(m, dia), folga)).find(d => d.slice(0, 7) === ciclo) ?? null;
      return [{ nome: c.nome, final: c.final ?? '', total: f ? f.total : soma(xs.map(m => -m.valor)), vence: f?.vence ?? prev, fechada: !!f }];
    }).sort((a, b) => b.total - a.total);
    const total = soma(cartoes.map(c => c.total)), outros = soma(ms.map(m => m.de_outros));
    return {
      ciclo, total, minha: r2(total - outros), outros, recebido: soma(ms.map(m => m.recebido)), empresa: soma(ms.filter(m => EMPRESA.test(m.de_quem ?? '')).map(m => m.de_outros)),
      aberta: cartoes.some(c => !c.fechada) && (cartoes.every(c => !c.vence) || cartoes.some(c => !c.fechada && c.vence! >= hoje)), vence: cartoes.map(c => c.vence).filter(Boolean).sort()[0] ?? null,
      cartoes: cartoes.map(({ fechada, ...c }) => c),
    };
  });
}
/** A fatura que interessa agora: a próxima a vencer. */
export function cicloAtual(l: Livro, fs: Fatura[], hoje: string) {
  return [...fs].reverse().find(f => f.vence && f.vence >= hoje && f.total > 0)?.ciclo ?? fs[0]?.ciclo ?? hoje.slice(0, 7);
}

// ---------- o que os outros devem ----------
const mesmo = (a: string, b: string) => { const x = cleanId(a).split('-'), y = cleanId(b).split('-'); return x[0] === y[0] && (x.length === 1 || y.length === 1 || x.slice(1).some(w => w.length > 2 && y.includes(w))); };
export function receber(l: Livro, hoje: string): { total: number; pessoas: Divida[]; palpites: Palpite[] } {
  const abertas = l.visiveis.filter(m => m.falta > 0 && m.data <= hoje), por = new Map<string, Divida>();
  for (const m of abertas) {
    const nome = m.de_quem ?? 'Sem nome', k = cleanId(nome), d = por.get(k) ?? { quem: nome, falta: 0, compras: [] };
    d.falta = r2(d.falta + m.falta); d.compras.push({ id: m.id, nome: m.nome, data: m.data, falta: m.falta }); por.set(k, d);
  }
  const pessoas = [...por.values()].sort((a, b) => b.falta - a.falta);

  // Pix que entrou e ainda não foi ligado a nada: fecha com o que alguém deve, ou com uma compra do mesmo valor?
  const palpites: Palpite[] = [], usadas = new Set<string>();
  for (const p of l.visiveis) {
    if (p.tipo !== 'entrada' || p.entrada !== 'outras' || p.pix.length || dias(p.data, hoje) > 90) continue;
    const cru = l.db[`mov#${p.id}`], quem = cru?.quem ? limpa(cru.quem) : p.nome, firma = !!cru?.quem && !cru.fisica;
    const conta = (ms: Movimento[], v: (m: Movimento) => number) => ms.filter(m => !usadas.has(m.id) && m.data <= p.data).slice(0, 14).map(m => ({ m, v: v(m) }));
    const dela = conta(abertas.filter(m => m.de_quem && (mesmo(m.de_quem, quem) || (firma && EMPRESA.test(m.de_quem)))), m => m.falta);
    let achou = combina(dela, p.valor);
    if (!achou) { const igual = l.visiveis.filter(m => m.tipo === 'gasto' && !m.de_outros && Math.abs(-m.valor - p.valor) < 0.005 && m.data <= p.data && dias(m.data, p.data) <= 45 && !usadas.has(m.id)); if (igual.length === 1) achou = [{ m: igual[0], v: p.valor }]; }
    if (!achou) continue;
    achou.forEach(x => usadas.add(x.m.id));
    palpites.push({ pix: p.id, quem, valor: p.valor, data: p.data, compras: achou.map(({ m, v }) => ({ id: m.id, nome: m.nome, data: m.data, valor: v })) });
    if (palpites.length >= 12) break;
  }
  return { total: soma(pessoas.map(p => p.falta)), pessoas, palpites };
}
/** Compras que somam exatamente o Pix (as mais novas primeiro). */
function combina(xs: { m: Movimento; v: number }[], alvo: number): { m: Movimento; v: number }[] | null {
  const c = Math.round(alvo * 100), vs = xs.map(x => Math.round(x.v * 100));
  const vai = (i: number, falta: number): number[] | null => {
    if (falta === 0) return [];
    if (falta < 0 || i === vs.length) return null;
    const com = vai(i + 1, falta - vs[i]);
    return com ? [i, ...com] : vai(i + 1, falta);
  };
  return xs.length ? vai(0, c)?.map(i => xs[i]) ?? null : null;
}

// ---------- investimentos ----------
const TIPOS: Record<string, string> = { fii: 'Fundos imobiliários', acao: 'Ações', bdr: 'BDRs', etf: 'ETFs', tesouro: 'Tesouro Direto', cdb: 'CDB', lci: 'LCI e LCA', cri: 'CRI e CRA', renda: 'Outra renda fixa', fundo: 'Fundos', previdencia: 'Previdência', outro: 'Outros' };
export const TIPOS_ATIVO = Object.keys(TIPOS);
// Final 11 não diz o que é: fundo imobiliário, ETF e unit (pacote de ações da mesma empresa) usam o mesmo. Lista de units da B3, jan/2027.
const UNITS = new Set(['ALUP11', 'BPAC11', 'BRBI11', 'ENGI11', 'IGTI11', 'KLBN11', 'PPLA11', 'RBNS11', 'SANB11', 'SAPR11', 'TAEE11']);
export function tipoAtivo(type: string, sub: string, x: { nome?: string; codigo?: string; isin?: string; emissor?: string } = {}): string {
  const nome = `${x.codigo ?? ''} ${x.nome ?? ''}`.trim();
  if (type === 'EQUITY' && ['STOCK', 'REAL_ESTATE_FUND'].includes(sub)) {
    const t = TEXTO(`${nome} ${x.emissor ?? ''}`), classe = /^BR\w{4}([A-Z]{3})/.exec(x.isin ?? '')?.[1]; // no ISIN: CDA = unit, CTF = cota de fundo
    if (classe === 'CDA' || UNITS.has(nome.slice(0, 6).toUpperCase())) return 'acao';
    if (sub === 'REAL_ESTATE_FUND') return 'fii'; // no resto, vale o que a Pluggy diz
    if (/\betf\b|ishares|\bit now\b|f(un)?do (de )?indice/.test(t)) return 'etf';
    return classe === 'CTF' || /\bfii\b|\bf(un)?do\b.*\bimob/.test(t) ? 'fii' : 'acao';
  }
  if (sub === 'REAL_ESTATE_FUND') return 'fii';
  if (type === 'EQUITY') return sub === 'BDR' ? 'bdr' : 'outro';
  if (type === 'ETF' || sub === 'ETF_FUND') return 'etf';
  if (type === 'SECURITY') return 'previdencia';
  if (type === 'MUTUAL_FUND') return 'fundo';
  if (type === 'FIXED_INCOME') return sub === 'TREASURY' || /tesouro/i.test(nome) ? 'tesouro' : sub === 'CDB' ? 'cdb' : ['LCI', 'LCA'].includes(sub) ? 'lci' : ['CRI', 'CRA'].includes(sub) ? 'cri' : 'renda';
  return 'outro';
}
export function ativos(db: FinDb, ocultos = false): (Ativo & { oculto: boolean })[] {
  return de(db, 'inv').map(i => {
    const v = { ...i, ...db[`marca#i:${i.id}`] }, tipo = TIPOS[v.tipo] ? v.tipo : 'outro';
    return {
      id: i.id, nome: v.nome, codigo: v.codigo ?? null, tipo, tipo_nome: TIPOS[tipo], saldo: r2(v.saldo), quantidade: v.qtd ?? null, aplicado: v.aplicado ?? null,
      rendeu: v.rendeu ?? (v.aplicado ? r2(v.saldo - v.aplicado) : null), emissao: v.emissao ?? null, vencimento: v.vence ?? null, taxa: v.taxa ?? null, emissor: v.emissor ?? null, manual: !!i.manual, oculto: !!v.oculta,
    };
  }).filter(a => ocultos || (!a.oculto && a.saldo > 0)).sort((a, b) => b.saldo - a.saldo);
}
export function investido(db: FinDb, hoje: string): Investido {
  const as = ativos(db), total = soma(as.map(a => a.saldo));
  const tipos = [...new Set(as.map(a => a.tipo))].map(tipo => ({ tipo, nome: TIPOS[tipo], total: soma(as.filter(a => a.tipo === tipo).map(a => a.saldo)) })).sort((a, b) => b.total - a.total);
  const linha = de(db, 'patr').map(p => ({ data: p.id, total: p.total as number })).filter(p => p.data < hoje).sort((a, b) => a.data.localeCompare(b.data)).slice(-365);
  if (as.length) linha.push({ data: hoje, total });
  return { total, tipos, ativos: as.map(({ oculto, ...a }) => a), linha };
}

// ---------- tudo junto ----------
const fim = (mes: string) => noDia(mes, 31);
export function vista(db: FinDb, hoje: string, estado: Estado, pedido = ''): VistaFinancas {
  const l = abrir(db), meses = [...new Set([hoje.slice(0, 7), ...l.visiveis.filter(m => m.data <= hoje).map(m => m.data.slice(0, 7))])].sort().reverse();
  const mes = meses.includes(pedido) ? pedido : meses.find(m => m <= hoje.slice(0, 7)) ?? hoje.slice(0, 7), fs = faturas(l, hoje);
  const correntes = l.contas.filter(c => c.tipo === 'conta');
  const atual = mes === hoje.slice(0, 7), antes = mais(mes, -1);
  return {
    estado, hoje, mes, meses, saldo: correntes.length ? soma(correntes.map(c => c.saldo ?? 0)) : null,
    caixa: caixa(l, `${mes}-01`, atual ? hoje : fim(mes)),
    historico: [5, 4, 3, 2, 1, 0].map(n => mais(mes, -n)).filter(m => m >= meses.at(-1)!).map(m => { const c = caixa(l, `${m}-01`, m === hoje.slice(0, 7) ? hoje : fim(m)); return { mes: m, entrou: c.entrou, saiu: c.saiu, faturas: c.saidas.faturas }; }),
    ciclo: cicloAtual(l, fs, hoje), faturas: fs.slice(0, 24),
    // mês em andamento contra o mesmo pedaço do mês passado, para a comparação ser justa
    gastos: gastos(l, `${mes}-01`, atual ? hoje : fim(mes), [`${antes}-01`, atual ? noDia(antes, +hoje.slice(8)) : fim(antes)]),
    passado: { mes: antes, gastos: meses.includes(antes) ? gastos(l, `${antes}-01`, fim(antes)) : [] },
    receber: receber(l, hoje),
    movimentos: l.visiveis.filter(m => m.data.slice(0, 7) === mes && m.data <= hoje && m.tipo !== 'pagamento').slice(0, 400),
    ultimos: l.visiveis.filter(m => m.data <= hoje && m.tipo !== 'pagamento').slice(0, 10),
    categorias: categorias(db), investido: investido(db, hoje), acessos: [],
  };
}
/** Só o que cabe nos widgets da tela inicial. */
export function resumo(v: VistaFinancas) {
  const f = v.faturas.find(x => x.ciclo === v.ciclo);
  const g = [{ mes: v.mes, gastos: v.gastos }, v.passado].map(x => ({ mes: x.mes, itens: x.gastos.filter(y => y.total > 0) })), m = g[0].itens.length || !g[1].itens.length ? g[0] : g[1]; // começo do mês ainda vazio mostra o anterior
  return {
    hoje: v.hoje, mes: v.mes, atualizar: v.estado.atualizar, ligado: v.estado.ligado, aviso: v.estado.aviso, saldo: v.saldo, caixa: v.caixa, historico: v.historico,
    fatura: f ? { ciclo: f.ciclo, total: f.total, minha: f.minha, outros: f.outros, vence: f.vence, aberta: f.aberta } : null,
    gastos_mes: m.mes, gastos: m.itens.slice(0, 8).map(({ nome, total }) => ({ nome, total })), gasto_total: soma(m.itens.map(x => x.total)),
    receber: { total: v.receber.total, pessoas: v.receber.pessoas.slice(0, 6).map(p => ({ quem: p.quem, falta: p.falta })), palpites: v.receber.palpites.length },
    extrato: v.ultimos.slice(0, 8).map(m => ({ data: m.data, nome: m.nome, valor: m.valor })),
    investido: { total: v.investido.total, tipos: v.investido.tipos.map(({ nome, total }) => ({ nome, total })), linha: v.investido.linha.slice(-90) },
  };
}
