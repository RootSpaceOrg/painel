// O que o Claude lê e muda nas finanças. Só aparece com dados para quem autorizou o conector marcando "Finanças".
import { shiftDay, monday } from '../../../app/src/lib/fit.ts';
import { today } from '../../../app/src/lib/util.ts';
import type { Movimento } from '../../../app/src/lib/financas.ts';
import { cleanId } from '../../../app/src/lib/fit.ts';
import { date, Invalid, num } from '../validate.ts';
import type { FinStore } from './banco.ts';
import { abrir, ativos, caixa, de, deles, futuros, gastos, investido, meu, pagaramSemEstar, porPessoa, r2, receber, TIPOS_ATIVO, vista } from './contas.ts';
import { categorias } from './categorias.ts';
import * as M from './mudar.ts';
import { salvarIcone, semIcone } from './icones.ts';
import { atualizar, estado, type Chave } from './sync.ts';

export interface FinCtx { store: FinStore; chave: Chave }
interface Tool { name: string; title: string; description: string; inputSchema: object; annotations: object; run(a: any, c: FinCtx): Promise<unknown> }
const S = (description: string, extra = {}) => ({ type: 'string', description, ...extra }), Sn = (description: string) => ({ type: ['string', 'null'], description });
const N = (description: string) => ({ type: 'number', description }), Nn = (description: string) => ({ type: ['number', 'null'], description }), B = (description: string) => ({ type: 'boolean', description });
const obj = (properties: object, required: string[] = []) => ({ type: 'object', properties, required, additionalProperties: false });
const lista = (items: object, description: string) => ({ type: 'array', items, description, minItems: 1, maxItems: 200 });
const read = { readOnlyHint: true, openWorldHint: false }, write = { readOnlyHint: false, destructiveHint: false, openWorldHint: false }, destroy = { readOnlyHint: false, destructiveHint: true, openWorldHint: false };
const PEDIDO = B('true só se a pessoa disse isto na conversa. Sem isso vale como decisão sua: não troca o que ela mesma marcou, e volta em "mantidos".');
const por = (a: any): M.Por => (a.pedido_da_pessoa === true ? 'pessoa' : 'claude');
const DESFAZ = ' Devolve o id para desfazer_financas.';
const PESSOAS = { type: ['array', 'null'], maxItems: 12, description: 'Divide a compra: quem deve cada pedaço, com valor ou pct. Só os outros: o que sobrar é da pessoa. Uma pessoa sem valor nem pct fica com tudo. Troca a divisão inteira; null = é toda da pessoa.', items: obj({ quem: S('Nome, ou "Empresa"'), valor: N('Em reais, desta compra ou parcela'), pct: N('De 0 a 100') }, ['quem']) };
const IGUAIS = B('true = divide igual entre a pessoa e todos de pessoas (mande só os nomes)');
const somas = (gs: { total: number; outros: number }[]) => { const s = (k: 'total' | 'outros') => r2(gs.reduce((a, g) => a + g[k], 0)); return { meu: s('total'), outras_pessoas: s('outros'), tudo: r2(s('total') + s('outros')) }; };
const TIPO = S('gasto, estorno, entrada, fatura (pagamento de fatura), interna (entre contas da própria pessoa) ou investimento. null volta ao automático.');

const out = (m: Movimento) => Object.fromEntries(Object.entries({
  id: m.id, data: m.data, nome: m.nome, descricao_do_banco: m.descricao !== m.nome ? m.descricao : null, valor: m.valor, tipo: m.tipo, entrada: m.entrada, conta: m.conta_nome, fatura: m.fatura, parcela: m.parcelas ? `${m.parcela}/${m.parcelas}` : null,
  categoria: m.categoria, categoria_por: m.categoria_por, de_quem: m.de_quem, de_outros: m.de_outros || null, ja_voltou: m.recebido || null, falta_voltar: m.falta || null,
  ...(m.partes.length ? { divisao: m.partes.map(p => ({ quem: p.quem, valor: p.valor, pct: p.pct, ja_voltou: p.recebido, falta: p.falta, ...(p.quando.length ? { combinou_pagar: p.quando } : {}) })), parte_da_pessoa: { valor: m.minha, pct: m.minha_pct } } : {}), futuro: m.data > today() || null, ligado_a: m.pix.length ? m.pix : null,
  nota: m.nota, pendente: m.pendente || null, manual: m.manual || null, excluida: m.oculta || null, editada: m.editada || null,
}).filter(([, v]) => v !== null));
const feito = (f: M.Feito) => ({ itens_mudados: f.mudou, ...(f.mantidos.length ? { mantidos: f.mantidos, aviso: 'A pessoa marcou estes à mão. Só troque se ela pedir.' } : {}), ...(f.desfazer ? { desfazer: f.desfazer } : {}), ...(f.extra ?? {}) });
const periodo = (a: any) => { const h = today(); if (a.mes) { if (!/^\d{4}-\d\d$/.test(a.mes)) throw new Invalid('mes: use AAAA-MM.'); return [`${a.mes}-01`, `${a.mes}-31`]; } return [a.de ? date(a.de, 'de') : `${h.slice(0, 7)}-01`, a.ate ? date(a.ate, 'ate') : h]; };
async function estadoDe(c: FinCtx) {
  const db = await c.store.all(), e = estado(db, !!(await c.chave()));
  return { db, e, atualizado: { ultima_leitura_do_banco: e.ultima, ...(e.aviso ? { aviso: e.aviso } : {}), ...(!e.ligado ? { aviso: 'O Itaú ainda não está conectado: falta a chave da Pluggy no servidor.' } : e.atualizar ? { dica: 'Faz mais de 6 h. Use atualizar_financas para trazer o que há de novo.' } : {}) } };
}

export const FIN_TOOLS: Tool[] = [
  {
    name: 'ver_financas', title: 'Ver o mês', annotations: read, inputSchema: obj({ mes: S('AAAA-MM. Sem isso, o mês atual.') }),
    description: 'Resumo do mês: saldo, entradas e saídas, gastos por categoria (meu, de outras pessoas e tudo), o que ainda vai acontecer, fatura atual (parte da pessoa e parte de outros), quanto falta receber, total investido e as contas. Comece por aqui.',
    async run(a, c) {
      const { db, e, atualizado } = await estadoDe(c), v = vista(db, today(), e, a.mes), f = v.faturas.find(x => x.ciclo === v.ciclo);
      return {
        mes: v.mes, atualizado, saldo_em_conta: v.saldo, caixa: v.caixa, gastos_do_mes: somas(v.gastos), gastos_da_pessoa_por_categoria: v.gastos, outras_pessoas_no_mes: v.pessoas, futuros: { total: v.futuros.total, da_pessoa: v.futuros.minha, de_outras_pessoas: v.futuros.outros, por_mes: v.futuros.meses, por_pessoa: v.futuros.pessoas },
        previsto: { entra: v.previsto.entra, sai: v.previsto.sai, sai_minha_parte: r2(v.previsto.sai - v.previsto.sai_outros), sai_de_outros: v.previsto.sai_outros, por_mes: v.previsto.meses.map(({ mes, entra, sai, sai_outros }) => ({ mes, entra, sai, sai_minha_parte: r2(sai - sai_outros), sai_de_outros: sai_outros })), a_receber_sem_data: v.previsto.sem_data.map(({ quem, nome, valor, id }) => ({ quem, nome, valor, id })) }, sem_categoria: v.movimentos.filter(m => meu(m) && !m.categoria).length,
        explicacao: 'caixa = dinheiro que passou pela conta (pagar a fatura é saída). gastos = compras pela data; não some os dois. Em cada categoria, total = da pessoa e outros = de outras pessoas. futuros = parcelas e Pix com data adiante: ainda não aconteceram e não estão nos gastos nem no a_receber. previsto = o gráfico Futuros: dinheiro que já se sabe que vai passar pela conta em cada mês. Sai: faturas a vencer, inteiras, e Pix agendado; sai_minha_parte + sai_de_outros = sai. Entra: o que os outros devem, no mês combinado (combinar_pagamento); sem combinado fica em a_receber_sem_data.',
        fatura_atual: f ?? null, a_receber: { total: v.receber.total, pessoas: v.receber.pessoas.map(p => ({ quem: p.quem, falta: p.falta })), palpites_de_pix: v.receber.palpites.length }, investido: v.investido.total,
        contas: de(db, 'conta').map(x => ({ id: x.id, nome: x.nome, final: x.final, tipo: x.tipo, saldo: x.tipo === 'cartao' ? undefined : x.saldo, limite: x.limite, limite_livre: x.livre })), meses_com_dados: v.meses,
      };
    },
  },
  {
    name: 'listar_movimentos', title: 'Listar movimentos', annotations: read,
    description: 'Extrato da conta e dos cartões, do mais novo para o mais velho. Valor negativo saiu, positivo entrou. O que ainda vai acontecer fica de fora: peça com futuros: true. Por fatura, vem tudo. Para organizar sozinho, use sem_categoria: true.',
    inputSchema: obj({
      de: S('AAAA-MM-DD. Sem data, o mês atual.'), ate: S('AAAA-MM-DD'), mes: S('AAAA-MM, no lugar de de/ate'), texto: S('Parte do nome, da descrição, da nota ou da pessoa'), categoria: S('id da categoria'), sem_categoria: B('Só gastos sem categoria'),
      a_conferir: B('Só categorias que são palpite automático'), fatura: S('AAAA-MM: só compras dessa fatura'), conta: S('id da conta'), de_quem: S('Só compras dessa pessoa'), tipo: S('gasto, estorno, entrada, fatura, pagamento, interna, investimento'),
      modo: S('meu = só com parte da pessoa; outros = só com parte de outras pessoas', { enum: ['meu', 'tudo', 'outros'] }), futuros: B('true = só o que ainda vai acontecer: parcelas dos próximos meses e Pix agendado'), excluidas: B('Mostra só as excluídas, para restaurar'), limite: N('Até 200 (padrão 60)'), pular: N('Para a próxima página'),
    }),
    async run(a, c) {
      const { db, atualizado } = await estadoDe(c), l = abrir(db), q = a.texto ? cleanId(a.texto) : '', h = today(), [ini, fim] = a.fatura || (a.futuros && !a.de && !a.mes) ? ['', '9999'] : periodo(a);
      const ms = (a.excluidas ? l.movs.filter(m => m.oculta) : l.visiveis).filter(m =>
        (a.excluidas && !a.de && !a.mes ? true : m.data >= ini && m.data <= fim) && (!a.fatura || m.fatura === a.fatura) && (!q || cleanId(`${m.nome} ${m.descricao} ${m.nota ?? ''} ${m.de_quem ?? ''}`.slice(0, 400)).includes(q) || contemTudo(m, q)) &&
        (!a.categoria || m.categoria === a.categoria) && (!a.sem_categoria || (meu(m) !== 0 && !m.categoria)) && (!a.a_conferir || m.categoria_por === 'sugestao') && (!a.conta || m.conta === a.conta) && (!a.tipo || m.tipo === a.tipo) && (!a.de_quem || m.partes.some(p => cleanId(p.quem ?? '') === cleanId(a.de_quem))) &&
        (a.fatura && a.futuros === undefined ? true : a.futuros ? m.data > h : m.data <= h) && (!a.modo || a.modo === 'tudo' || (a.modo === 'meu' ? meu(m) !== 0 : deles(m) !== 0)));
      const pular = num(a.pular ?? 0, 'pular', 0, 1e6), limite = num(a.limite ?? 60, 'limite', 1, 200);
      return { total: ms.length, soma: r2(ms.reduce((s, m) => s + m.valor, 0)), atualizado, movimentos: ms.slice(pular, pular + limite).map(out), ...(ms.length > pular + limite ? { proxima: pular + limite } : {}) };
    },
  },
  {
    name: 'relatorio_financas', title: 'Totais por semana ou mês', annotations: read,
    description: 'Entradas, saídas e gastos (meu, de outras pessoas e tudo) por categoria em cada semana (segunda a domingo) ou mês do período, com os maiores gastos. Use para relatório falado ou para montar um gráfico.',
    inputSchema: obj({ por: S('semana ou mes', { enum: ['semana', 'mes'] }), de: S('AAAA-MM-DD. Sem isso: 8 semanas ou 6 meses atrás.'), ate: S('AAAA-MM-DD. Sem isso, hoje.'), modo: S('De quem são os gastos por categoria e os maiores gastos. Padrão: meu', { enum: ['meu', 'tudo', 'outros'] }) }, ['por']),
    async run(a, c) {
      const { db, atualizado } = await estadoDe(c), l = abrir(db), h = today(), ate = a.ate && date(a.ate, 'ate') < h ? a.ate : h, doModo = (v: number, o: number) => (a.modo === 'outros' ? o : a.modo === 'tudo' ? r2(v + o) : v), val = (m: Movimento) => doModo(meu(m), deles(m)), semana = a.por !== 'mes';
      let ini = a.de ? date(a.de, 'de') : semana ? shiftDay(monday(h), -49) : `${shiftDay(`${h.slice(0, 7)}-01`, -150).slice(0, 7)}-01`;
      const ps: any[] = [];
      for (let d = semana ? monday(ini) : `${ini.slice(0, 7)}-01`; d <= ate && ps.length < 60;) {
        const prox = semana ? shiftDay(d, 7) : `${shiftDay(d, 32).slice(0, 7)}-01`, f = shiftDay(prox, -1) < ate ? shiftDay(prox, -1) : ate, cx = caixa(l, d, f), gs = gastos(l, d, f);
        ps.push({ de: d, ate: f, entrou: cx.entrou, saiu: cx.saiu, faturas_pagas: cx.saidas.faturas, guardou: cx.guardou, gasto_da_pessoa: somas(gs).meu, gasto_de_outras_pessoas: somas(gs).outras_pessoas, gasto_tudo: somas(gs).tudo, por_categoria: Object.fromEntries(gs.map(g => [g.nome, doModo(g.total, g.outros)] as const).filter(x => x[1] > 0)) });
        d = prox;
      }
      const maiores = l.visiveis.filter(m => m.data >= (ps[0]?.de ?? ini) && m.data <= ate && val(m) > 0).sort((x, y) => val(y) - val(x)).slice(0, 10).map(m => ({ data: m.data, nome: m.nome, valor: val(m), da_pessoa: meu(m), categoria: m.categoria_nome }));
      return { atualizado, modo: a.modo ?? 'meu', periodos: ps, maiores_gastos: maiores };
    },
  },
  {
    name: 'ver_faturas', title: 'Ver faturas', annotations: read, inputSchema: obj({ quantas: N('Padrão 6') }),
    description: 'Cada fatura de cartão: total, quanto é da pessoa, quanto é de outros e de quem, quanto já voltou por Pix, os gastos por categoria, cada cartão, e a_vir: parcelas dela que ainda não entraram. Traz também quanto foi pago de fatura por mês.',
    async run(a, c) { const { db, e, atualizado } = await estadoDe(c), v = vista(db, today(), e); return { atualizado, atual: v.ciclo, faturas: v.faturas.slice(0, num(a.quantas ?? 6, 'quantas', 1, 24)), pago_por_mes: v.historico.map(x => ({ mes: x.mes, pago: x.faturas })) }; },
  },
  {
    name: 'ver_a_receber', title: 'Quem deve à pessoa', annotations: read, inputSchema: obj({}),
    description: 'Compras de outras pessoas que ainda não voltaram, por pessoa (valor e pct da parte dela), o que ainda vai vencer de cada uma (fora o que já foi acertado), em que mês combinou pagar (quando), e palpites de qual Pix recebido pagou qual compra. Confirme o palpite com a pessoa e use ligar_pix.',
    async run(_a, c) { const { db, atualizado } = await estadoDe(c), l = abrir(db); return { atualizado, ...receber(l, today()), ainda_vai_vencer: futuros(l, today()).pessoas.filter(p => p.falta > 0).map(p => ({ quem: p.quem, valor: p.falta })) }; },
  },
  {
    name: 'combinar_pagamento', title: 'Combinar quando alguém paga', annotations: write,
    description: 'Diz em que mês ou meses uma pessoa vai pagar o que deve; aparece no gráfico Futuros como dinheiro a entrar. Sem ids, vale para tudo o que ela deve hoje, começando pela compra mais antiga. Ex.: deve 300 e paga 100 por mês a partir de fevereiro: mes 2027-02 e vezes 3 (ou por_mes 100). Troca o combinado anterior dessas compras. Quando ela paga (ligar_pix, quitado_por), o que vence antes sai primeiro.' + DESFAZ,
    inputSchema: obj({ quem: S('Nome, como em ver_a_receber'), mes: Sn('Primeiro mês, AAAA-MM. null desfaz o combinado.'), vezes: N('Em quantos meses, em partes iguais. Sem isso, tudo no primeiro.'), por_mes: N('Ou quanto por mês, até acabar'), ids: { type: 'array', items: { type: 'string' }, maxItems: 100, description: 'Só estas compras. Aceita também parcela futura.' }, pedido_da_pessoa: PEDIDO }, ['quem', 'mes']),
    run: async (a, c) => feito(await M.combinar(c.store, por(a), a, today())),
  },
  {
    name: 'editar_movimentos', title: 'Editar movimentos', annotations: write,
    description: 'Muda um ou vários de uma vez: categoria, de quem é a compra, tipo, nome, valor, data, nota. Mande só os campos que mudam; null volta ao que o banco disse. Numa compra parcelada, categoria e divisão valem para todas as parcelas: mande uma só. Dividida entre várias pessoas: use pessoas.' + DESFAZ,
    inputSchema: obj({
      itens: lista(obj({
        id: S('id do movimento'), categoria: Sn('id da categoria'), de_quem: Sn('Nome de quem deve pagar esta compra. Use "Empresa" para reembolso da empresa. null = é da pessoa.'), valor_de_quem: Nn('Se só uma parte é do outro, quanto. Sem isso, tudo.'),
        pessoas: PESSOAS, partes_iguais: IGUAIS, quitado: B('true = já acertaram por fora, não cobrar ninguém'), quitado_por: { type: ['array', 'null'], items: { type: 'string' }, maxItems: 12, description: 'Só estas pessoas já acertaram por fora. Troca a lista inteira.' }, tipo: { ...TIPO, type: ['string', 'null'] }, entrada: Sn('Só para dinheiro que entrou: trabalho, reembolsos, rendimentos ou outras'), nome: Sn('Nome mais claro'), valor: Nn('Corrige o valor; negativo = saiu'), data: Sn('AAAA-MM-DD'), nota: Sn('Anotação'),
        sempre: B('Cria uma regra: tudo desta loja, passado e futuro, fica com esta categoria, dono ou tipo'),
      }, ['id']), 'De 1 a 200'), pedido_da_pessoa: PEDIDO,
    }, ['itens']),
    run: async (a, c) => feito(await M.editar(c.store, por(a), a.itens)),
  },
  {
    name: 'incluir_movimento', title: 'Incluir movimento', annotations: write,
    description: 'Lança à mão algo que o banco não mostra, como dinheiro vivo ou outro banco. Negativo = saiu.' + DESFAZ,
    inputSchema: obj({ nome: S('O que foi'), valor: N('Negativo = saiu, positivo = entrou'), data: S('AAAA-MM-DD'), conta: S('id de uma conta ou cartão. Sem isso, fora do banco.'), categoria: S('id'), de_quem: S('Se a compra é de outra pessoa'), valor_de_quem: N('Parte do outro'), pessoas: PESSOAS, partes_iguais: IGUAIS, tipo: TIPO, nota: S('Anotação'), pedido_da_pessoa: PEDIDO }, ['nome', 'valor', 'data']),
    run: async (a, c) => feito(await M.adicionar(c.store, por(a), a)),
  },
  {
    name: 'excluir_movimentos', title: 'Excluir movimentos', annotations: destroy, inputSchema: obj({ ids: lista(S('id'), 'De 1 a 200'), pedido_da_pessoa: PEDIDO }, ['ids']),
    description: 'Tira das telas e das contas. O que veio do banco fica guardado e pode voltar com restaurar_movimentos. Só quando a pessoa pedir.' + DESFAZ,
    run: async (a, c) => feito(await M.excluir(c.store, por(a), a.ids)),
  },
  {
    name: 'restaurar_movimentos', title: 'Restaurar movimentos', annotations: write, inputSchema: obj({ ids: lista(S('id'), 'listar_movimentos com excluidas: true') }, ['ids']),
    description: 'Traz de volta movimentos do banco que foram excluídos.', run: async (a, c) => feito(await M.restaurar(c.store, 'pessoa', a.ids)),
  },
  {
    name: 'ligar_pix', title: 'Ligar Pix a compras', annotations: write,
    description: 'Diz quais compras um Pix recebido pagou. Um Pix pode pagar várias compras, e uma compra pode ser paga por vários. O que sobrar continua como entrada. Lista vazia desliga.' + DESFAZ,
    inputSchema: obj({ pix_id: S('id do dinheiro que entrou'), compras: { type: 'array', maxItems: 60, items: obj({ id: S('id da compra'), valor: N('Quanto deste Pix é dela. Sem isso, o que falta.'), quem: S('Numa compra dividida, de quem é a parte paga. Sem isso, pelo nome de quem mandou o Pix.') }, ['id']) }, pedido_da_pessoa: PEDIDO }, ['pix_id', 'compras']),
    run: async (a, c) => feito(await M.ligar(c.store, por(a), a.pix_id, a.compras)),
  },
  {
    name: 'ver_categorias', title: 'Categorias e regras', annotations: read, inputSchema: obj({}), description: 'Categorias com os ids, e as regras por loja com quem criou cada uma.',
    async run(_a, c) { const { db } = await estadoDe(c); return { categorias: categorias(db), regras: de(db, 'regra').map(r => ({ id: r.id, categoria: r.cat, de_quem: r.quem, tipo: r.tipo, criada_por: r.por })) }; },
  },
  {
    name: 'salvar_categoria', title: 'Criar ou renomear categoria', annotations: write, inputSchema: obj({ nome: S('Nome'), id: S('Só para renomear'), pedido_da_pessoa: PEDIDO }, ['nome']), description: 'Cria uma categoria, ou renomeia a do id.' + DESFAZ,
    run: async (a, c) => feito(await M.salvarCategoria(c.store, por(a), a)),
  },
  {
    name: 'apagar_categoria', title: 'Apagar categoria', annotations: destroy, inputSchema: obj({ id: S('id'), mover_para: S('id da categoria que recebe os movimentos. Sem isso, ficam sem categoria.'), pedido_da_pessoa: PEDIDO }, ['id']), description: 'Só quando a pessoa pedir.' + DESFAZ,
    run: async (a, c) => feito(await M.apagarCategoria(c.store, por(a), a.id, a.mover_para)),
  },
  {
    name: 'salvar_regra', title: 'Salvar regra por loja', annotations: write, description: 'Tudo cujo nome tiver estas palavras, passado e futuro, fica com a categoria, o dono ou o tipo. A marca feita num movimento vence a regra.' + DESFAZ,
    inputSchema: obj({ texto: S('Palavras do nome da loja, ex.: "uber"'), categoria: Sn('id'), de_quem: Sn('Nome'), tipo: { ...TIPO, type: ['string', 'null'] }, pedido_da_pessoa: PEDIDO }, ['texto']),
    run: async (a, c) => feito(await M.salvarRegra(c.store, por(a), a)),
  },
  { name: 'apagar_regra', title: 'Apagar regra', annotations: destroy, inputSchema: obj({ id: S('id (ver_categorias)'), pedido_da_pessoa: PEDIDO }, ['id']), description: 'Apaga uma regra por loja.' + DESFAZ, run: async (a, c) => feito(await M.apagarRegra(c.store, por(a), a.id)) },
  {
    name: 'ver_investimentos', title: 'Ver investimentos', annotations: read, inputSchema: obj({ excluidos: B('Inclui os excluídos') }),
    description: 'Cada investimento com tipo, saldo, quanto foi aplicado, emissão, vencimento, taxa e emissor quando o banco informa; total por tipo e a evolução do total. Campo que falta = o banco não informou: não invente. renda = o que caiu na conta em 12 meses, por mês e por investimento (media = dos meses completos; pct = sobre o valor de hoje). aportes = dinheiro que foi para investimentos e que voltou. compra = ganho desde a compra, só onde o banco diz quanto foi aplicado. valorizou = só variação de preço, sem compras nem vendas, contada a partir de desde; null = ainda não dá para saber, e cegos = quantos ficam de fora dessa conta. Em conferencia, o que pode faltar: o que o banco deu como encerrado (vendido ou transferido), o que ele não liberou (recursos e avisos) e papéis que pagaram provento no último ano e não estão na carteira, o que não prova que a pessoa ainda os tem.',
    async run(a, c) { const { db, atualizado } = await estadoDe(c), { linha, ativos: as, renda: { itens, ...renda }, ...r } = investido(db, today()); return { atualizado, ...r, renda, ativos: a.excluidos ? ativos(db, true) : as, evolucao: linha.filter((_, i) => i % Math.ceil(linha.length / 60) === 0 || i === linha.length - 1), conferencia: { ...(db.estado?.carteira ?? {}), pagaram_e_nao_estao: pagaramSemEstar(db, today()) } }; },
  },
  {
    name: 'salvar_investimento', title: 'Incluir ou editar investimento', annotations: write, description: 'Sem id, inclui um que o banco não mostra (outra corretora, por exemplo). Com id, corrige; null volta ao que o banco disse. Não compra nem vende nada.' + DESFAZ,
    inputSchema: obj({ id: S('Só para editar'), nome: Sn('Nome'), tipo: { type: ['string', 'null'], description: TIPOS_ATIVO.join(', ') }, codigo: Sn('Ticker'), saldo: Nn('Valor hoje, em reais'), aplicado: Nn('Quanto foi aplicado'), quantidade: Nn('Quantidade'), emissao: Sn('AAAA-MM-DD'), vencimento: Sn('AAAA-MM-DD'), taxa: Sn('ex.: 110% CDI'), emissor: Sn('Banco ou empresa'), oculto: B('false traz de volta um excluído'), pedido_da_pessoa: PEDIDO }),
    run: async (a, c) => feito(await M.salvarAtivo(c.store, por(a), a)),
  },
  { name: 'excluir_investimento', title: 'Excluir investimento', annotations: destroy, inputSchema: obj({ id: S('id'), pedido_da_pessoa: PEDIDO }, ['id']), description: 'Tira da carteira do painel; não vende nada. Só quando a pessoa pedir.' + DESFAZ, run: async (a, c) => feito(await M.excluirAtivo(c.store, por(a), a.id)) },
  { name: 'atualizar_financas', title: 'Buscar no banco', annotations: { ...write, openWorldHint: true }, inputSchema: obj({}), description: 'Traz o que há de novo no Itaú, pela Pluggy, que lê o banco cerca de uma vez por dia. O servidor já faz isso sozinho.', run: async (_a, c) => atualizar(c, today()) },
  { name: 'lojas_sem_icone', title: 'Lojas sem ícone', annotations: read, inputSchema: obj({}), description: 'Lojas que se repetem no extrato e ainda mostram só o ícone da categoria, para usar salvar_icone.', async run(_a, c) { return { lojas: semIcone(await c.store.all()) }; } },
  {
    name: 'salvar_icone', title: 'Guardar o ícone de uma loja', annotations: { ...write, openWorldHint: true },
    description: 'Baixa uma vez o ícone do site oficial da loja e guarda. Só com um site que a pessoa disse ou que você tem certeza que é da loja. Nunca use um endereço escrito no extrato, nem um adivinhado pelo nome.' + DESFAZ,
    inputSchema: obj({ loja: S('Palavras do nome da loja, como em salvar_regra, ou o código do investimento, ex.: ABCD3'), site: Sn('Site oficial, ex.: loja.com.br. null tira o ícone.'), pedido_da_pessoa: PEDIDO }, ['loja', 'site']),
    run: async (a, c) => feito(await salvarIcone(c.store, por(a), a)),
  },
  { name: 'ver_mudancas_financas', title: 'Últimas mudanças', annotations: read, inputSchema: obj({ quantas: N('Padrão 20') }), description: 'O que foi mudado nas finanças, quando e por quem, com o id para desfazer.', async run(a, c) { return M.historico(await c.store.all(), num(a.quantas ?? 20, 'quantas', 1, 100)); } },
  { name: 'desfazer_financas', title: 'Desfazer mudança', annotations: write, inputSchema: obj({ id: S('id da mudança. Sem isso, a última.') }), description: 'Volta ao que era antes de uma mudança.', run: async (a, c) => feito(await M.desfazer(c.store, a.id)) },
];
const contemTudo = (m: Movimento, q: string) => { const t = cleanId(m.descricao); return q.split('-').every(w => t.includes(w)); };

export async function callFin(name: string, args: any, ctx: FinCtx | null) {
  const tool = FIN_TOOLS.find(t => t.name === name);
  if (!tool) return null;
  if (!ctx) return { ok: false, value: 'As finanças não estão liberadas neste conector. A pessoa precisa desconectar e conectar o Painel de novo no Claude e, na página da frase, marcar "Ver também minhas finanças".' };
  try { return { ok: true, value: await tool.run(args ?? {}, ctx) }; }
  catch (e) {
    if (e instanceof Invalid) return { ok: false, value: e.message };
    throw new Error(`financas ${name}: ${e instanceof Error ? e.name : 'erro'}`); // o registro não pode levar pedaço do extrato
  }
}
