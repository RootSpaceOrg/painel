// As contas das finanças, puras: recebem o banco inteiro e devolvem o que as telas e o Claude mostram. Testes: server/test/financas.test.ts.
import { cleanId, shiftDay } from '../../../app/src/lib/fit.ts';
import type { Aporte, Ativo, Caixa, Combinado, Devedor, Divida, Estado, Fatura, FonteRenda, Futuros, Gasto, Investido, Movimento, PagamentoRenda, Palpite, Parte, Previsao, Previsto, QuemMarcou, Renda, TipoMov, VistaFinancas } from '../../../app/src/lib/financas.ts';
import type { FinDb } from './banco.ts';
import { corDe, corDoTipo, crescimento } from '../../../app/src/lib/financas.ts';
import { categorias, contem, loja, lojaCrua, palpite } from './categorias.ts';
import { iconeDe, iconeDoAtivo, prontos, proprios } from './icones.ts';

export const r2 = (x: number) => Math.round((x + Number.EPSILON * Math.sign(x)) * 100) / 100;
const soma = (xs: number[]) => r2(xs.reduce((a, b) => a + b, 0));
export const de = <T = any>(db: FinDb, tipo: string): (T & { id: string })[] => Object.keys(db).filter(k => k.startsWith(tipo + '#')).map(k => ({ ...db[k], id: k.slice(tipo.length + 1) }));
const dias = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const mais = (mes: string, n: number) => { const t = +mes.slice(0, 4) * 12 + +mes.slice(5, 7) - 1 + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; };
const noDia = (mes: string, dia: number) => `${mes}-${String(Math.min(dia, new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7), 0)).getUTCDate())).padStart(2, '0')}`;
export const EMPRESA = /^(a )?empresa$/i;

// ---------- marcas ----------
const semParcela = (m: any): string => String(m.desc).replace(new RegExp(`0?${m.parc}\\s*/\\s*0?${m.total}\\s*$`), ' ');
const daCompra = (m: any) => `marca#c:${cleanId(`${m.conta.slice(0, 8)}-${lojaCrua(m.desc).slice(0, 30)}-${m.total}-${m.compra ?? Math.round(Math.abs(m.valor))}`)}`;
/** Onde ficam as marcas de um movimento. Parcelas da mesma compra dividem a marca: dizer "essa é do João" uma vez vale para as doze.
 *  `compra` traz a chave deste movimento primeiro e depois as das outras parcelas: o banco arredonda a primeira, e por centavos a chave mudava. */
export interface Chaves { own: string; compra: string[]; irmas: string[] }
export function familias(db: FinDb): (id: string) => Chaves {
  const grupos = new Map<string, any[]>(), por = new Map<string, Chaves>();
  for (const m of de(db, 'mov')) if (m.total > 1) { const k = `${m.conta}|${loja(semParcela(m))}|${m.total}`; grupos.set(k, [...(grupos.get(k) ?? []), m]); }
  const mes = (d: string) => +d.slice(0, 4) * 12 + +d.slice(5, 7), inicio = (m: any) => mes(m.data) - (m.parc ?? 1);
  // o "dia da compra" que o banco manda nas parcelas seguintes às vezes é o dia da própria parcela: só vale como prova se combina com o número dela
  const compradaEm = (m: any) => (m.compra && (m.parc === 1 || m.compra !== m.data) && Math.abs(mes(m.compra) - inicio(m) - 1) <= 1 ? m.compra : null);
  /** 0 = com certeza a mesma compra; quanto maior, menos parecida; null = outra. */
  const longe = (a: any, b: any): number | null => {
    const v = Math.abs(Math.abs(a.valor) - Math.abs(b.valor));
    if (a.parc === b.parc || v > Math.max(0.05, a.total * 0.01) + 0.001) return null;
    if (a.compra && a.compra === b.compra) return v;
    const x = compradaEm(a), y = compradaEm(b);
    if (x && y) return null; // duas compras iguais em dias diferentes
    const d = a.data === b.data ? 0 : Math.abs(inicio(a) - inicio(b)); // uns bancos datam todas no dia da compra, outros uma por mês
    return d <= 1 ? d * 10 + v : Infinity;
  };
  /** Perto de alguma parcela já reunida, e em conflito com nenhuma. */
  const cabeEm = (c: any[], m: any): number | null => { const ds = c.map(x => longe(x, m)), d = ds.includes(null) ? Infinity : Math.min(...(ds as number[])); return d === Infinity ? null : d; };
  for (const ms of grupos.values()) {
    const compras: any[][] = [];
    for (const m of ms.sort((a, b) => a.data.localeCompare(b.data) || (a.parc ?? 0) - (b.parc ?? 0) || a.id.localeCompare(b.id))) {
      const cabe = compras.map(c => ({ c, d: cabeEm(c, m) })).filter(x => x.d !== null).sort((a, b) => a.d! - b.d!)[0];
      if (cabe) cabe.c.push(m); else compras.push([m]);
    }
    for (const c of compras) for (const m of c) por.set(m.id, { own: `marca#t:${m.id}`, compra: [...new Set([daCompra(m), ...c.map(daCompra)])], irmas: c.map(x => `marca#t:${x.id}`) });
  }
  return id => por.get(id) ?? { own: `marca#t:${id}`, compra: [`marca#t:${id}`], irmas: [] };
}
/** De quem é a compra, em um campo só: `partes` é a lista atual; `quem` e `parte` são de marcas antigas, de uma pessoa só. Valem juntos. */
export const DONO = ['quem', 'parte', 'partes'];
const junta = (marcas: any[]) => marcas.filter(Boolean).reduce((a, m) => {
  const x = { ...a, por: { ...a.por } };
  if (DONO.some(c => m[c] !== undefined)) for (const c of DONO) { delete x[c]; delete x.por[c]; }
  return { ...x, ...m, por: { ...x.por, ...m.por } };
}, { por: {} });
export const regraDe = (regras: any[], desc: string) => { const chave = loja(desc), crua = lojaCrua(desc); return regras.find(r => contem(chave, r.id) || contem(crua, r.id)); };
export const regrasDe = (db: FinDb) => de(db, 'regra').sort((a, b) => b.id.length - a.id.length);
export const DA_COMPRA = ['cat', ...DONO, 'nome', 'nota']; // campos que valem para todas as parcelas; o resto é só deste movimento

// ---------- tipo de cada movimento ----------
const TEXTO = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const FATURA = /\bfatura\b|pag\w*\s+(de\s+|do\s+)?cart(ao)?\b|cartao\s+(de\s+)?cred|\bint(ernet)?\s+(personn?|uniclas\w*|itau)\b.*\b(mc|visa|master|plat|black|gold)|\b(uniclass|itaucard|personnalite)\b.*\b(mc|visa|master|plat|black|gold)/;
const RENDE = /\brend(imento)?s?\b|juros s(obre|\/)? ?(o )?cap|dividendo|\bjs?cp\b/;
const INVESTE = /\baplic(?!ativ)|\bresg|\bapl\b|\bres aplic|\bcdb\b|\blci\b|\blca\b|tesouro|corretora(?! (de )?seg)|\bprev\b|\bbolsa\b(?! (de )?(estud|famil|atleta))|compra de acoes/;
/** Conta da corretora do próprio banco: no Itaú, "COR" abre a descrição. A palavra seguinte confirma, para "Cor e Arte Tintas" seguir sendo loja. */
const CORRETORA = /\bitaucor\b|^(?:saida |entrada )?cor (oper\w*|liq\w*|b3|compra|venda|resg\w*|amort\w*|td)\b/;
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

// ---------- de quem é cada pedaço ----------
const pct = (v: number, total: number) => (total ? r2((v / total) * 100) : 0);
export const lista = (xs: string[]) => (xs.length < 2 ? xs[0] ?? '' : `${xs.slice(0, -1).join(', ')} e ${xs.at(-1)}`);
/** Divide a compra entre as pessoas marcadas e desconta os Pix de cada uma. A fração é guardada, não o valor: serve para toda parcela, mesmo com centavos de diferença. */
function reparte(abs: number, mk: any, daRegra: string | undefined, pix: { valor: number; quem: string | null; pagou: string | null; firma: boolean }[]): Parte[] {
  const donos: { quem: string | null; f: number }[] = mk.partes ?? (mk.quem ? [{ quem: mk.quem, f: mk.parte != null ? Math.min(1, mk.parte / abs) : 1 }] : daRegra ? [{ quem: daRegra, f: 1 }] : []);
  let ate = 0, antes = 0; // arredonda o acumulado: três terços fecham com o total, sem centavo perdido
  const ps = donos.map(d => { ate += d.f; const v = r2(Math.min(1, ate) * abs), valor = r2(v - antes); antes = v; return { quem: d.quem, valor, recebido: 0 }; });
  let solto = 0;
  const poe = (p: { valor: number; recebido: number }, v: number) => { const x = Math.min(v, r2(p.valor - p.recebido)); p.recebido = r2(p.recebido + x); return r2(v - x); };
  for (const x of pix) { // primeiro o Pix de quem é dono de um pedaço
    const p = ps.find(q => q.quem && x.quem && cleanId(q.quem) === cleanId(x.quem)) ?? ps.find(q => q.quem && !x.quem && x.pagou && (mesmo(q.quem, x.pagou) || (x.firma && EMPRESA.test(q.quem))));
    solto = r2(solto + (p ? poe(p, x.valor) : x.valor));
  }
  for (const p of ps) solto = poe(p, solto); // o que sobrou cobre quem ainda deve
  if (solto > 0) { if (!ps.length) ps.push({ quem: null, valor: 0, recebido: 0 }); ps[0].valor = r2(ps[0].valor + solto); ps[0].recebido = r2(ps[0].recebido + solto); } // voltou mais do que estava marcado
  const pago = (q: string | null) => mk.quitado === true || (Array.isArray(mk.quitado) && !!q && mk.quitado.includes(cleanId(q)));
  return ps.filter(p => p.valor > 0).map(p => { const falta = pago(p.quem) ? 0 : r2(p.valor - p.recebido); return { ...p, pct: pct(p.valor, abs), falta, quando: aindaVem(mk.combinado?.[cleanId(p.quem ?? '')], falta) }; });
}
/** O combinado, menos o que já foi pago. Quem adianta quita primeiro o que vence antes. */
function aindaVem(xs: Combinado[] | undefined, falta: number): Combinado[] {
  let sobra = r2(soma((xs ?? []).map(x => x.valor)) - falta);
  return [...(xs ?? [])].sort((a, b) => a.mes.localeCompare(b.mes)).flatMap(x => { const tira = Math.min(x.valor, Math.max(0, sobra)), valor = r2(x.valor - tira); sobra = r2(sobra - tira); return valor > 0 ? [{ mes: x.mes, valor }] : []; });
}

// ---------- o banco inteiro, já com as marcas ----------
export interface Livro { movs: Movimento[]; visiveis: Movimento[]; contas: any[]; ciclos: ReturnType<typeof ciclos>; db: FinDb; nomes: Map<string, string> }
export function abrir(db: FinDb): Livro {
  const contas = de(db, 'conta'), porId = new Map(contas.map(c => [c.id, c]));
  // valores e datas corrigidos entram antes de tudo: é com eles que as contas são feitas
  const fam = familias(db);
  const crus = de(db, 'mov').map(m => {
    const k = fam(m.id), mk = junta([...[...k.compra].reverse().map(x => db[x]), ...(k.compra[0] === k.own ? [] : [db[k.own]])]);
    return { ...m, mk, valor: mk.valor ?? m.valor, data: mk.data ?? m.data };
  });
  const { ids: pagos, sabe } = casados(db, crus.filter(m => !m.mk.oculta), porId);
  for (const f of de(db, 'fatura')) if (crus.some(m => m.fatura === f.id)) db[`fatura#${f.id}`].temMovs = true;
  const cs = ciclos(db), regras = regrasDe(db), icones = proprios(db);
  const nomes = new Map(categorias(db).map(c => [c.id, c.nome]));
  const volta = new Map<string, { id: string; valor: number; quem?: string }[]>(), gastoPix = new Map<string, number>();
  for (const a of de(db, 'acerto')) {
    for (const i of a.itens) volta.set(i.mov, [...(volta.get(i.mov) ?? []), { id: a.id, valor: i.valor, ...(i.quem ? { quem: i.quem } : {}) }]);
    gastoPix.set(a.id, soma(a.itens.map((i: any) => i.valor)));
  }

  const movs: Movimento[] = crus.map(m => {
    const mk = m.mk, conta = porId.get(m.conta), cartao = conta?.tipo === 'cartao', chave = loja(m.desc), regra = regraDe(regras, m.desc);
    const auto = tipoDe(m, cartao, pagos, m.id);
    // quem já disse a categoria ou o dono de uma saída disse que ela é gasto: o palpite de investimento não passa por cima
    const disse = ['cat', 'quem', 'partes'].some(c => (mk[c] != null && (c !== 'partes' || mk.partes.length) && mk.por?.[c] === 'pessoa') || (regra?.por === 'pessoa' && regra[c] != null));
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
    const partes = m.valor < 0 ? reparte(abs, mk, regra?.quem, pix.map(p => ({ valor: p.valor, quem: p.quem ?? null, pagou: db[`mov#${p.id}`]?.quem ?? null, firma: !db[`mov#${p.id}`]?.fisica }))) : [];
    const outros = soma(partes.map(p => p.valor)), nomesP = partes.flatMap(p => (p.quem ? [p.quem] : []));
    return {
      id: m.id, data: m.data, nome: mk.nome ?? m.nome ?? chama(m), descricao: m.desc, valor: m.valor, tipo, entrada: tipo === 'entrada' ? mk.entrada ?? auto.entrada ?? 'outras' : null,
      conta: m.conta, conta_nome: conta ? `${conta.nome}${conta.final ? ` ${conta.final}` : ''}` : 'Lançado à mão', cartao, fatura: cartao ? cs.de(m, conta) : null,
      parcela: m.parc ?? null, parcelas: m.total > 1 ? m.total : null, pendente: !!m.pend,
      categoria: cat, categoria_nome: cat ? nomes.get(cat)! : 'Sem categoria', categoria_por: por,
      de_quem: nomesP.length ? lista(nomesP) : null, de_outros: outros, recebido, falta: soma(partes.map(p => p.falta)), partes, minha: m.valor < 0 ? r2(abs - outros) : 0, minha_pct: m.valor < 0 ? pct(abs - outros, abs) : 0,
      icone: m.fisica ? null : iconeDe(`${m.desc} ${m.nome ?? ''}`, icones),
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
/** Quanto de um movimento é gasto de outras pessoas. Seu + dos outros = tudo. */
export const deles = (m: Movimento) => (m.tipo === 'gasto' || (m.tipo === 'fatura' && m.categoria) ? m.de_outros : 0);
/** Gastos por categoria, pela data da compra (parcela conta no mês dela). `total` e `anterior` são seus; `outros` e `outros_antes`, das outras pessoas; os dois juntos são tudo. */
export function gastos(l: Livro, de: string, ate: string, antes?: [string, string]): Gasto[] {
  const no = (a: string, b: string) => l.visiveis.filter(m => m.data >= a && m.data <= b);
  return porCategoria(l, no(de, ate), antes ? no(...antes) : []);
}
function porCategoria(l: Livro, agora: Movimento[], antes: Movimento[] = []): Gasto[] {
  const t = new Map<string, { total: number; outros: number; anterior: number; outros_antes: number }>();
  const passa = (ms: Movimento[], a: 'total' | 'anterior', b: 'outros' | 'outros_antes') => {
    for (const m of ms) { const v = meu(m), o = deles(m); if (v || o) { const c = m.categoria ?? '', x = t.get(c) ?? { total: 0, outros: 0, anterior: 0, outros_antes: 0 }; x[a] += v; x[b] += o; t.set(c, x); } }
  };
  passa(agora, 'total', 'outros'); passa(antes, 'anterior', 'outros_antes');
  return [...t].map(([id, x]) => ({ id, nome: l.nomes.get(id) ?? 'Sem categoria', total: r2(x.total), outros: r2(x.outros), anterior: r2(x.anterior), outros_antes: r2(x.outros_antes) }))
    .filter(x => x.total > 0 || x.outros > 0 || x.anterior > 0 || x.outros_antes > 0).sort((a, b) => b.total - a.total || b.outros - a.outros);
}
/** Quanto é de cada pessoa nestes movimentos, e quanto já voltou. */
export function porPessoa(ms: Movimento[]): Devedor[] {
  const t = new Map<string, Devedor>();
  for (const m of ms) if (deles(m)) for (const p of m.partes) {
    const quem = p.quem ?? 'Sem nome', k = cleanId(quem), d = t.get(k) ?? { quem, valor: 0, recebido: 0, falta: 0 };
    d.valor = r2(d.valor + p.valor); d.recebido = r2(d.recebido + p.recebido); d.falta = r2(d.falta + p.falta); t.set(k, d);
  }
  return [...t.values()].sort((a, b) => b.valor - a.valor);
}
/** O que já tem data mas ainda não aconteceu: parcelas dos próximos meses e Pix agendado. Fica fora do gasto do mês até o dia chegar. */
export function futuros(l: Livro, hoje: string): Futuros {
  const itens = l.visiveis.filter(m => m.data > hoje && (meu(m) || deles(m)) && m.valor < 0).sort((a, b) => a.data.localeCompare(b.data) || a.id.localeCompare(b.id));
  const minha = soma(itens.map(meu)), outros = soma(itens.map(deles));
  const meses = [...new Set(itens.map(m => m.data.slice(0, 7)))].map(mes => { const ms = itens.filter(m => m.data.slice(0, 7) === mes), a = soma(ms.map(meu)), b = soma(ms.map(deles)); return { mes, total: r2(a + b), minha: a, outros: b }; });
  return { total: r2(minha + outros), minha, outros, meses, pessoas: porPessoa(itens), itens: itens.slice(0, 300) };
}

/** O dinheiro que já se sabe que vai entrar e sair, no mês em que passa pela conta. Sai: faturas a vencer, com as parcelas que caem nelas, e Pix agendado.
 *  Entra: o que os outros devem, no mês combinado. A parte deles numa parcela futura, sem combinado, entra no mês em que ela é paga. */
export function previsto(l: Livro, fs: Fatura[], hoje: string): Previsto {
  const agora = hoje.slice(0, 7), por = new Map<string, Previsao[]>(), sem_data: Previsao[] = [];
  const poe = (mes: string, p: Omit<Previsao, 'atrasada'>) => { const m = mes < agora ? agora : mes; por.set(m, [...(por.get(m) ?? []), { ...p, atrasada: mes < agora }]); };
  for (const f of fs) for (const c of f.cartoes) {
    if (c.total <= 0 || c.paga || (c.vence ? c.vence < hoje : f.ciclo < agora)) continue;
    poe(f.ciclo, { tipo: 'sai', id: null, nome: `Fatura ${c.nome}${c.final ? ` ${c.final}` : ''}`, quem: null, valor: c.total, outros: Math.min(c.total, c.outros), data: c.vence, icone: null, categoria: null });
  }
  for (const m of l.visiveis) {
    const de = { id: m.id, nome: m.nome, outros: 0, data: m.data, icone: m.icone, categoria: m.categoria };
    if (!m.cartao && m.data > hoje) {
      if (m.valor < 0 && (meu(m) || deles(m))) poe(m.data.slice(0, 7), { ...de, tipo: 'sai', quem: null, valor: -m.valor, outros: deles(m) });
      else if (m.tipo === 'entrada') poe(m.data.slice(0, 7), { ...de, tipo: 'entra', quem: null, valor: m.valor });
    }
    for (const p of m.partes) if (p.falta > 0) {
      const x = { ...de, tipo: 'entra' as const, quem: p.quem ?? 'Sem nome' };
      for (const q of p.quando) poe(q.mes, { ...x, valor: q.valor });
      const resto = r2(p.falta - soma(p.quando.map(q => q.valor)));
      if (resto > 0 && m.data > hoje) poe(m.fatura ?? m.data.slice(0, 7), { ...x, valor: resto }); else if (resto > 0) sem_data.push({ ...x, valor: resto, atrasada: false });
    }
  }
  const ult = [...por.keys()].sort().at(-1), meses: Previsto['meses'] = [], tot = (xs: Previsao[], t: string) => soma(xs.filter(x => x.tipo === t).map(x => x.valor));
  for (let m = agora; ult && m <= ult && meses.length < 36; m = mais(m, 1)) {
    const itens = (por.get(m) ?? []).sort((a, b) => a.tipo.localeCompare(b.tipo) || +b.atrasada - +a.atrasada || b.valor - a.valor);
    meses.push({ mes: m, entra: tot(itens, 'entra'), sai: tot(itens, 'sai'), sai_outros: soma(itens.map(i => i.outros)), itens });
  }
  return { entra: soma(meses.map(m => m.entra)), sai: soma(meses.map(m => m.sai)), sai_outros: soma(meses.map(m => m.sai_outros)), meses, sem_data: sem_data.sort((a, b) => b.valor - a.valor) };
}

export function faturas(l: Livro, hoje: string): Fatura[] {
  const por = new Map<string, Movimento[]>();
  for (const m of l.visiveis) if (m.fatura && m.tipo !== 'pagamento') por.set(m.fatura, [...(por.get(m.fatura) ?? []), m]);
  const pagou = (c: any, f: any) => !!f && (l.movs.some(m => Math.abs(Math.abs(m.valor) - f.total) < 0.01 && ((m.tipo === 'fatura' && m.valor < 0) || (m.tipo === 'pagamento' && m.conta === c.id)) && m.data > (f.fecha ?? shiftDay(f.vence, -10)) && m.data <= hoje)
    || (f.pagos ?? []).some((p: any) => Math.abs(p.valor - f.total) < 0.01 && p.data > (f.fecha ?? shiftDay(f.vence, -10))));
  const fechadas = [...l.ciclos.por.entries()].flatMap(([conta, fs]) => fs.map(f => ({ ...f, conta })));
  const todos = [...new Set([...por.keys(), ...fechadas.map(f => f.vence.slice(0, 7))])].sort().reverse();
  return todos.map(ciclo => {
    const ms = por.get(ciclo) ?? [];
    const cartoes = l.contas.filter(c => c.tipo === 'cartao').flatMap(c => {
      const f = fechadas.find(x => x.conta === c.id && x.vence.slice(0, 7) === ciclo), xs = ms.filter(m => m.conta === c.id);
      if (!f && !xs.length) return [];
      const { dia, folga } = l.ciclos.fecho(c), prev = [mais(ciclo, -1), ciclo].map(m => shiftDay(noDia(m, dia), folga)).find(d => d.slice(0, 7) === ciclo) ?? null;
      return [{ nome: c.nome, final: c.final ?? '', total: f ? f.total : soma(xs.map(m => -m.valor)), outros: soma(xs.map(m => m.de_outros)), vence: f?.vence ?? prev, fechada: !!f, paga: pagou(c, f) }];
    }).sort((a, b) => b.total - a.total);
    const total = soma(cartoes.map(c => c.total)), outros = soma(ms.map(m => m.de_outros));
    return {
      ciclo, total, minha: r2(total - outros), outros, recebido: soma(ms.map(m => m.recebido)), empresa: soma(ms.flatMap(m => m.partes.filter(p => EMPRESA.test(p.quem ?? '')).map(p => p.valor))),
      a_vir: soma(ms.filter(m => m.data > hoje).map(m => -m.valor)), gastos: porCategoria(l, ms).map(({ id, nome, total, outros }) => ({ id, nome, total, outros })), pessoas: porPessoa(ms),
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
export const mesmo = (a: string, b: string) => { const x = cleanId(a).split('-'), y = cleanId(b).split('-'); return x[0] === y[0] && (x.length === 1 || y.length === 1 || x.slice(1).some(w => w.length > 2 && y.includes(w))); };
export function receber(l: Livro, hoje: string): { total: number; pessoas: Divida[]; palpites: Palpite[] } {
  const abertas = l.visiveis.filter(m => m.falta > 0 && m.data <= hoje), por = new Map<string, Divida>();
  for (const m of abertas) for (const p of m.partes) if (p.falta > 0) {
    const nome = p.quem ?? 'Sem nome', k = cleanId(nome), d = por.get(k) ?? { quem: nome, falta: 0, compras: [] };
    d.falta = r2(d.falta + p.falta); d.compras.push({ id: m.id, nome: m.nome, data: m.data, falta: p.falta, valor: p.valor, pct: p.pct, icone: m.icone, categoria: m.categoria, quando: p.quando }); por.set(k, d);
  }
  const pessoas = [...por.values()].sort((a, b) => b.falta - a.falta);

  // Pix que entrou e ainda não foi ligado a nada: fecha com o que alguém deve, ou com uma compra do mesmo valor?
  const palpites: Palpite[] = [], usadas = new Set<string>();
  for (const p of l.visiveis) {
    if (p.tipo !== 'entrada' || p.entrada !== 'outras' || p.pix.length || dias(p.data, hoje) > 90) continue;
    const cru = l.db[`mov#${p.id}`], quem = cru?.quem ? limpa(cru.quem) : p.nome, firma = !!cru?.quem && !cru.fisica;
    const dela = abertas.filter(m => m.data <= p.data).flatMap(m => m.partes.filter(x => x.falta > 0 && x.quem && !usadas.has(`${m.id}|${x.quem}`) && (mesmo(x.quem, quem) || (firma && EMPRESA.test(x.quem)))).map(x => ({ m, v: x.falta, de: x.quem }))).slice(0, 14);
    let achou: Achado[] | null = combina(dela, p.valor);
    if (!achou) { const igual = l.visiveis.filter(m => m.tipo === 'gasto' && !m.de_outros && Math.abs(-m.valor - p.valor) < 0.005 && m.data <= p.data && dias(m.data, p.data) <= 45 && !usadas.has(m.id)); if (igual.length === 1) achou = [{ m: igual[0], v: p.valor }]; }
    if (!achou) continue;
    achou.forEach(x => usadas.add(x.de ? `${x.m.id}|${x.de}` : x.m.id));
    palpites.push({ pix: p.id, quem, valor: p.valor, data: p.data, compras: achou.map(({ m, v, de }) => ({ id: m.id, nome: m.nome, data: m.data, valor: v, ...(de ? { quem: de } : {}) })) });
    if (palpites.length >= 12) break;
  }
  return { total: soma(pessoas.map(p => p.falta)), pessoas, palpites };
}
/** Compras que somam exatamente o Pix (as mais novas primeiro). */
interface Achado { m: Movimento; v: number; de?: string | null }
function combina(xs: Achado[], alvo: number): Achado[] | null {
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
type Guardado = Omit<Ativo, 'icone' | 'pct' | 'valorizou' | 'renda'> & { oculto: boolean }; // o que se sabe do ativo sem olhar o resto da carteira
export function ativos(db: FinDb, ocultos = false): Guardado[] {
  return de(db, 'inv').map(i => {
    const v = { ...i, ...db[`marca#i:${i.id}`] }, tipo = TIPOS[v.tipo] ? v.tipo : 'outro';
    return {
      id: i.id, nome: v.nome, codigo: v.codigo ?? null, tipo, tipo_nome: TIPOS[tipo], saldo: r2(v.saldo), quantidade: v.qtd ?? null, aplicado: v.aplicado ?? null,
      rendeu: v.rendeu ?? (v.aplicado ? r2(v.saldo - v.aplicado) : null), emissao: v.emissao ?? null, vencimento: v.vence ?? null, taxa: v.taxa ?? null, emissor: v.emissor ?? null, manual: !!i.manual, oculto: !!v.oculta,
    };
  }).filter(a => ocultos || (!a.oculto && a.saldo > 0)).sort((a, b) => b.saldo - a.saldo);
}
/** Cada ativo num dia: quanto vale, a base (unidades, ou o que foi aplicado na renda fixa, marcada com 1). É o que separa valorização de dinheiro novo. */
type Retrato = Record<string, [number, number | null, 1?]>;
const FIXA = ['cdb', 'lci', 'cri', 'renda'];
export const retrato = (db: FinDb): Retrato => Object.fromEntries(ativos(db, true).map(a => [a.id, a.aplicado && (FIXA.includes(a.tipo) || !a.quantidade) ? [a.saldo, a.aplicado, 1] : [a.saldo, a.quantidade]]));
/** Quanto um ativo valorizou entre dois dias. O que entrou ou saiu por compra e venda não conta. null = não dá para saber. */
export function valorizou(antes: Retrato[string] | undefined, depois: Retrato[string] | undefined): number | null {
  if (!antes || !depois) return 0; // comprado depois ou vendido: só conta enquanto estava na carteira
  const [s0, b0, aplicado] = antes, [s1, b1] = depois;
  if (!b0 || !b1 || aplicado !== depois[2]) return null;
  if (aplicado && b1 >= b0) return s1 - b1 - (s0 - b0); // aplicou mais: o dinheiro novo sai da conta
  // desdobramento e grupamento mudam a quantidade e quase não mudam o valor: não são compra nem venda
  if (!aplicado && b0 !== b1 && s0 > 0 && Math.abs(s1 / s0 - 1) < Math.abs(b1 / b0 - 1) / 2) return s1 - s0;
  return (s1 / b1 - s0 / b0) * Math.min(b0, b1);
}
const CODIGO = /\b[A-Z]{4}\d{1,2}\b/;
const PROVENTO: [RegExp, string][] = [[/\bjs?cp\b|juros s/, 'JCP'], [/dividendo/, 'Dividendo'], [/rend/, 'Rendimento']];
/** O que caiu na conta nos últimos 12 meses, e de qual investimento veio. */
function renda(l: Livro, as: Guardado[], hoje: string, icones: string[]): Renda {
  const mes = hoje.slice(0, 7), meses = Array.from({ length: 12 }, (_, i) => mais(mes, i - 11)), por = new Map<string, FonteRenda>();
  const itens: PagamentoRenda[] = [];
  for (const m of l.visiveis) {
    if (m.tipo !== 'entrada' || m.entrada !== 'rendimentos' || m.data > hoje || m.data.slice(0, 7) < meses[0]) continue;
    const lido = CODIGO.exec(m.descricao.toUpperCase())?.[0] ?? null;
    // o banco corta o fim do nome: "TEST1" só vira TEST11 se houver um só na carteira que comece assim
    const a = lido ? as.find(x => x.codigo === lido) ?? (x => (x.length === 1 ? x[0] : undefined))(as.filter(x => x.codigo?.startsWith(lido))) : undefined;
    const codigo = a?.codigo ?? lido, id = a?.id ?? codigo ?? 'conta', texto = TEXTO(m.descricao), que = PROVENTO.find(([r]) => r.test(texto))?.[1] ?? 'Rendimento';
    itens.push({ id: m.id, data: m.data, valor: m.valor, fonte: id, que: codigo ? que : 'Rendimento' });
    const f = por.get(id) ?? { id, nome: codigo ? a?.nome ?? codigo : 'Conta e poupança', codigo, tipo: a?.tipo ?? (codigo ? (/11$/.test(codigo) && que === 'Rendimento' ? 'fii' : 'acao') : 'conta'), icone: codigo ? iconeDoAtivo(a ?? { codigo }, icones) : null, na_carteira: !!a || !codigo, total: 0, vezes: 0, ultimo: m.data, pct: null };
    f.total = r2(f.total + m.valor); f.vezes++; por.set(id, f);
  }
  for (const f of por.values()) { const a = as.find(x => x.id === f.id); if (a && a.saldo > 0) f.pct = Math.round((f.total / a.saldo) * 1000) / 10; }
  const noMes = meses.map(x => ({ mes: x, total: soma(itens.filter(i => i.data.slice(0, 7) === x).map(i => i.valor)) }));
  // a média é dos meses completos que o extrato cobre: o mês em andamento e os anteriores ao começo do extrato puxariam para baixo
  const inicio = l.movs.at(-1)?.data ?? hoje, cheios = noMes.filter(x => x.mes < mes && `${x.mes}-01` >= `${inicio.slice(0, 7)}-01`);
  const completos = cheios.length && inicio.slice(8) > '03' && cheios[0].mes === inicio.slice(0, 7) ? cheios.slice(1) : cheios;
  return { total: soma(itens.map(i => i.valor)), media: completos.length ? r2(soma(completos.map(x => x.total)) / completos.length) : null, meses: noMes, fontes: [...por.values()].sort((a, b) => b.total - a.total), itens };
}
/** Dinheiro que foi para investimentos e que voltou, mês a mês, pelo extrato. */
function aportes(l: Livro, hoje: string): Aporte[] {
  const mes = hoje.slice(0, 7), ms = l.visiveis.filter(m => m.tipo === 'investimento' && m.data <= hoje);
  return Array.from({ length: 12 }, (_, i) => mais(mes, i - 11)).map(x => { const d = ms.filter(m => m.data.slice(0, 7) === x); return { mes: x, aplicou: soma(d.filter(m => m.valor < 0).map(m => -m.valor)), resgatou: soma(d.filter(m => m.valor > 0).map(m => m.valor)) }; });
}
export function investido(db: FinDb, hoje: string, l: Livro = abrir(db)): Investido {
  const meus = proprios(db), as = ativos(db), total = soma(as.map(a => a.saldo));
  const tipos = [...new Set(as.map(a => a.tipo))].map(tipo => { const xs = as.filter(a => a.tipo === tipo); return { tipo, nome: TIPOS[tipo], total: soma(xs.map(a => a.saldo)), quantos: xs.length }; }).sort((a, b) => b.total - a.total);
  // a linha soma a valorização dia a dia. Antes de o servidor guardar o retrato de cada ativo, ela fica sem valor
  const fotos = de(db, 'patr').filter(p => p.id < hoje).sort((a, b) => a.id.localeCompare(b.id)).slice(-365), visiveis = new Set(as.map(a => a.id));
  const pontos = [...fotos.map(p => ({ data: p.id as string, total: p.total as number, ativos: p.ativos as Retrato | undefined })), ...(as.length ? [{ data: hoje, total, ativos: retrato(db) as Retrato | undefined }] : [])];
  const ganhou = new Map<string, number>(), cegos = new Set<string>();
  let antes: Retrato | undefined, soma1 = 0, desde: string | null = null;
  const linha = pontos.map(p => {
    if (!p.ativos) return { data: p.data, total: p.total, valorizou: null };
    if (!antes) desde = p.data;
    else for (const id of visiveis) { const g = valorizou(antes[id], p.ativos[id]); if (g === null) cegos.add(id); else if (g) { soma1 += g; ganhou.set(id, (ganhou.get(id) ?? 0) + g); } }
    antes = p.ativos;
    return { data: p.data, total: p.total, valorizou: r2(soma1) };
  });
  const com = as.filter(a => a.aplicado && a.rendeu !== null), aplicado = soma(com.map(a => a.aplicado!)), rendeu = soma(com.map(a => a.rendeu!));
  const r = renda(l, as, hoje, meus), rendeDe = new Map(r.fontes.map(f => [f.id, f.total]));
  return {
    total, tipos, linha,
    ativos: as.map(({ oculto, ...a }) => ({ ...a, icone: iconeDoAtivo(a, meus), pct: total ? Math.round((a.saldo / total) * 1000) / 10 : 0, valorizou: desde && desde < hoje && !cegos.has(a.id) ? r2(ganhou.get(a.id) ?? 0) : null, renda: rendeDe.get(a.id) ?? 0 })),
    desde, cegos: cegos.size, compra: com.length ? { aplicado, rendeu, pct: Math.round((rendeu / aplicado) * 1000) / 10, quantos: com.length, sem: as.length - com.length } : null,
    renda: r, aportes: aportes(l, hoje),
  };
}

/** Papéis que pagaram provento no último ano e não estão na carteira: vendidos depois, ou que o banco não está mandando. */
export function pagaramSemEstar(db: FinDb, hoje: string) {
  const tem = ativos(db, true).map(a => `${a.codigo ?? ''} ${a.nome}`.toUpperCase()), vistos = new Map<string, { codigo: string; ultimo: string; valor: number; vezes: number }>();
  for (const m of abrir(db).visiveis) { // do mais novo para o mais velho
    const codigo = m.entrada === 'rendimentos' && m.data <= hoje && dias(m.data, hoje) <= 366 ? /\b[A-Z]{4}\d{1,2}\b/.exec(m.descricao.toUpperCase())?.[0] : null;
    if (!codigo || tem.some(t => t.includes(codigo))) continue; // o banco corta o nome: "TEST1" também vale por TEST11
    const v = vistos.get(codigo);
    if (v) v.vezes++; else vistos.set(codigo, { codigo, ultimo: m.data, valor: m.valor, vezes: 1 });
  }
  return [...vistos.values()];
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
    meses_tudo: [mes, antes].map(m => ({ mes: m, total: soma(l.visiveis.filter(x => x.data.slice(0, 7) === m && x.data <= hoje).map(x => meu(x) + deles(x))) })),
    passado: { mes: antes, gastos: meses.includes(antes) ? gastos(l, `${antes}-01`, fim(antes)) : [] },
    pessoas: porPessoa(l.visiveis.filter(m => m.data.slice(0, 7) === mes && m.data <= hoje)), futuros: futuros(l, hoje), previsto: previsto(l, fs, hoje), icones: prontos(db),
    receber: receber(l, hoje),
    movimentos: l.visiveis.filter(m => m.data.slice(0, 7) === mes && m.data <= hoje && m.tipo !== 'pagamento').slice(0, 400),
    ultimos: l.visiveis.filter(m => m.data <= hoje && m.tipo !== 'pagamento').slice(0, 10),
    devidas: l.visiveis.filter(m => m.falta > 0 && m.data <= hoje && m.data.slice(0, 7) !== mes).slice(0, 200),
    categorias: categorias(db), investido: investido(db, hoje, l), acessos: [],
  };
}
/** Só o que cabe nos widgets da tela inicial. */
export function resumo(v: VistaFinancas) {
  const f = v.faturas.find(x => x.ciclo === v.ciclo);
  const g = [{ mes: v.mes, gastos: v.gastos }, v.passado].map(x => ({ mes: x.mes, itens: x.gastos.filter(y => y.total > 0) })), m = g[0].itens.length || !g[1].itens.length ? g[0] : g[1]; // começo do mês ainda vazio mostra o anterior
  return {
    hoje: v.hoje, mes: v.mes, atualizar: v.estado.atualizar, ligado: v.estado.ligado, aviso: v.estado.aviso, saldo: v.saldo, caixa: v.caixa, historico: v.historico,
    fatura: f ? { ciclo: f.ciclo, total: f.total, minha: f.minha, outros: f.outros, vence: f.vence, aberta: f.aberta } : null,
    gastos_mes: m.mes, gastos: m.itens.slice(0, 8).map(({ id, nome, total }) => ({ nome, total, cor: corDe(id) })), gasto_total: soma(m.itens.map(x => x.total)),
    tudo: v.meses_tudo.find(x => x.total > 0) ?? v.meses_tudo[0], futuros: { total: v.futuros.total, minha: v.futuros.minha, outros: v.futuros.outros, meses: v.futuros.meses.slice(0, 8).map(({ mes, total }) => ({ mes, total })) },
    previsto: { entra: v.previsto.entra, sai: v.previsto.sai, sai_outros: v.previsto.sai_outros, sem_data: soma(v.previsto.sem_data.map(x => x.valor)), meses: v.previsto.meses.slice(0, 8).map(({ mes, entra, sai, sai_outros }) => ({ mes, entra, sai, sai_outros })) },
    receber: { total: v.receber.total, pessoas: v.receber.pessoas.slice(0, 6).map(p => ({ quem: p.quem, falta: p.falta })), palpites: v.receber.palpites.length },
    extrato: v.ultimos.slice(0, 8).map(m => ({ data: m.data, nome: m.nome, valor: m.valor, neutro: ['interna', 'investimento'].includes(m.tipo) })),
    investido: {
      total: v.investido.total, tipos: v.investido.tipos.map(({ tipo, nome, total }) => ({ nome, total, cor: corDoTipo(tipo) })), linha: v.investido.linha.slice(-90).map(({ data, total }) => ({ data, total })),
      renda: { total: v.investido.renda.total, media: v.investido.renda.media, meses: v.investido.renda.meses }, compra: v.investido.compra && { rendeu: v.investido.compra.rendeu, pct: v.investido.compra.pct },
      ganho: crescimento(v.investido.linha.slice(-90), ''), // só preço; null enquanto não há dois dias para comparar
    },
  };
}
