// Ferramentas do conector: o que o Claude (e o assistente do Grove) consegue ler e mudar numa conversa.
import {
  cleanId, configFor, dayTotals, daysOf, foodsOf, itemFor, monday, realMaintenance, shiftDay, sumItems, templatesOf, weekPlan, weekSummary, weekWeights, weekday, lastWeight,
  type Config, type Db, type Extras, type Item,
} from '../../app/src/lib/fit.ts';
import { today } from '../../app/src/lib/util.ts';
import { allOf, type Op, type Store } from './store.ts';
import { date, Invalid, item, num, op, str } from './validate.ts';

interface Tool { name: string; title: string; description: string; inputSchema: object; annotations: object; run(a: any, c: Ctx): Promise<unknown> }
interface Ctx { store: Store; db: Db; save(ops: Op[]): Promise<void> }

const S = (description: string, extra = {}) => ({ type: 'string', description, ...extra });
const N = (description: string) => ({ type: 'number', description });
const Nn = (description: string) => ({ type: ['number', 'null'], description });
const obj = (properties: object, required: string[] = []) => ({ type: 'object', properties, required, additionalProperties: false });
const DATA = S('Dia no formato AAAA-MM-DD. Sem isso, é hoje.');
const ITENS = {
  type: 'array', minItems: 1, description: 'Um item por alimento. Os valores são da quantidade comida, não de 100 g.',
  items: obj({
    nome: S('Alimento com a quantidade falada, ex.: "Ovo cozido (3 médios)"'), gramas: N('Peso total comido, em gramas (estime se a pessoa falou em unidades)'),
    kcal: N('Calorias dessa quantidade'), proteina: N('g'), carboidrato: N('g'), gordura: N('g'),
    alimento_id: S('Se veio de buscar_alimentos: com o id e as gramas, o cálculo é feito aqui e o resto pode ficar vazio.'),
  }, ['nome', 'gramas']),
};
const DIAS = ['segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado', 'domingo'];
const read = { readOnlyHint: true, openWorldHint: false };
const write = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
const destroy = { readOnlyHint: false, destructiveHint: true, openWorldHint: false };

const br = (m: { kcal: number; p: number; c: number; f: number }) => ({ kcal: m.kcal, proteina: m.p, carboidrato: m.c, gordura: m.f });
const minus = (a: any, b: any) => ({ kcal: a.kcal - b.kcal, p: Math.round(a.p - b.p), c: Math.round(a.c - b.c), f: Math.round(a.f - b.f) });
const mealOut = (m: any) => ({ id: m.id, nome: m.name, ...br(sumItems(m.items)), itens: m.items.map((i: Item) => ({ nome: i.name, gramas: i.grams, ...br(i) })) });

function dayView(db: Db, d: string) {
  const days = daysOf(db), w = weekSummary(db, days, monday(d), today()), t = w.plan.days[weekday(d)], eaten = dayTotals(days[d]);
  return {
    data: d, dia: DIAS[weekday(d)], meta: br(t), comido: br(eaten), falta: br(minus(t, eaten)), peso_do_dia: days[d]?.weight ?? null,
    refeicoes: (days[d]?.meals ?? []).map(mealOut),
    semana: { saldo_kcal: w.balance, ajuste_sugerido_por_dia: w.adjust, dias_sem_registro: w.missing },
  };
}
function weekView(db: Db, mon: string) {
  const w = weekSummary(db, daysOf(db), mon, today());
  return {
    semana: `${mon} a ${shiftDay(mon, 6)}`, meta_da_semana_kcal: w.plan.kcal, media_por_dia: br(w.plan.base), comido_kcal: w.eaten,
    saldo_kcal: w.balance, explicacao_do_saldo: 'Soma de (comido − meta) nos dias que já passaram e têm registro. Positivo = comeu acima.',
    dias_que_faltam: w.ahead, ajuste_sugerido_por_dia: w.adjust, dias_sem_registro: w.missing, media_comida: w.avg, distribuicao_so_desta_semana: w.plan.custom,
    dias: w.days.map((d, i) => ({ dia: DIAS[i], data: d.date, meta_kcal: d.target.kcal, comido: d.logged ? br(d.eaten) : null })),
  };
}
function configView(db: Db, mon = monday(today())) {
  const c = configFor(db, mon), days = daysOf(db), p = weekPlan(db, days, mon);
  return {
    vale_a_partir_da_semana: mon,
    configurado: {
      kcal_media: c.kcal, manutencao: c.maintenance, deficit_percentual: c.deficit, proteina_g: c.protein, gordura_g: c.fat, carboidrato_g: c.carbs,
      proteina_g_por_kg: c.proteinGkg, gordura_g_por_kg: c.fatGkg, peso_meta: c.targetWeight, peso_inicial: c.startWeight,
      distribuicao: Object.fromEntries(DIAS.map((d, i) => [d, c.extras[i]])),
    },
    explicacao: 'null = calculado sozinho. Na distribuição, o número é quanto o dia fica acima (+) ou abaixo (−) da média; null divide a compensação, e a semana sempre soma a mesma coisa.',
    resultado: { peso_usado: p.base.weight, manutencao_usada: p.base.maintenance, media_por_dia: br(p.base), semana_kcal: p.kcal, dias: p.days.map((d, i) => ({ dia: DIAS[i], ...br(d) })) },
    gasto_real_estimado: realMaintenance(days, today()),
  };
}
function warnings(db: Db) {
  const p = weekPlan(db, daysOf(db), monday(today())), out: string[] = [];
  const min = Math.min(...p.days.map(d => d.kcal)), floor = Math.round(22 * p.base.weight);
  if (min < floor) out.push(`Há dia com ${min} kcal, abaixo do gasto em repouso aproximado (${floor}). Confirme com a pessoa se é isso mesmo; para manter tão baixo, vale um nutricionista.`);
  const sum = p.base.p * 4 + p.base.c * 4 + p.base.f * 9;
  if (Math.abs(sum - p.base.kcal) > 60) out.push(`Os macros somam ${sum} kcal, diferente da meta de ${p.base.kcal}. Ajuste um dos macros ou deixe um deles como null.`);
  return out;
}

function toItems(list: any, db: Db): Item[] {
  if (!Array.isArray(list) || !list.length) throw new Invalid('Mande pelo menos um item.');
  const foods = foodsOf(db);
  return list.map(i => {
    const grams = num(i.gramas ?? 0, 'gramas', 0, 10000);
    if (i.alimento_id && i.kcal === undefined) {
      const f = foods.find(x => x.id === i.alimento_id);
      if (!f) throw new Invalid(`Alimento "${i.alimento_id}" não existe. Use buscar_alimentos ou mande os valores.`);
      return itemFor(f, grams);
    }
    if (i.kcal === undefined) throw new Invalid(`"${i.nome}": faltaram as calorias.`);
    return item({ name: i.nome, grams, kcal: i.kcal, p: i.proteina, c: i.carboidrato, f: i.gordura });
  });
}
/** Conta que não fecha é erro de cálculo do assistente: avisa para ele rever. (Álcool e fibras explicam diferença pequena.) */
const oddItems = (items: Item[]) => items.filter(i => { const m = i.p * 4 + i.c * 4 + i.f * 9; return Math.abs(m - i.kcal) > Math.max(40, i.kcal * 0.3); })
  .map(i => `"${i.name}": ${i.kcal} kcal não bate com os macros (${Math.round(i.p * 4 + i.c * 4 + i.f * 9)} kcal). Confira.`);
const withWarn = (v: object, w: string[]) => (w.length ? { ...v, avisos: w } : v);
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const dayArg = (v: unknown) => (v ? date(v) : today());
function mealKey(db: Db, id: unknown) {
  const k = Object.keys(db).find(x => x.startsWith('refeicao#') && x.endsWith(`#${id}`));
  if (!k) throw new Invalid('Refeição não encontrada. Veja os ids em ver_dia.');
  return k;
}

export const TOOLS: Tool[] = [
  {
    name: 'ver_dia', title: 'Ver o dia', annotations: read, inputSchema: obj({ data: DATA }),
    description: 'Meta do dia, o que já foi comido, quanto falta (calorias, proteína, carboidrato, gordura) e as refeições com os ids.',
    run: async (a, c) => dayView(c.db, dayArg(a.data)),
  },
  {
    name: 'registrar_refeicao', title: 'Registrar refeição', annotations: write,
    description: 'Grava o que a pessoa comeu. Use assim que ela contar uma refeição, sem pedir confirmação. Calcule você as calorias e os macros de cada item pela quantidade falada (tabela TACO ou rótulo; "ovo médio" ≈ 50 g sem casca). Só pergunte se faltar algo que muda muito a conta. A resposta traz quanto falta no dia: diga isso em uma frase curta.',
    inputSchema: obj({ nome: S('Café da manhã, Almoço, Lanche, Jantar… Sem isso, é pelo horário.'), itens: ITENS, data: DATA, hora: S('HH:MM, se a pessoa disser') }, ['itens']),
    async run(a, c) {
      const d = dayArg(a.data), items = toItems(a.itens, c.db), at = new Date();
      if (d !== today()) at.setTime(new Date(`${d}T12:00:00`).getTime() + (Date.now() % 60000));
      if (a.hora) { const m = /^(\d{1,2}):(\d\d)$/.exec(a.hora); if (!m || +m[1] > 23 || +m[2] > 59) throw new Invalid('hora: use HH:MM.'); at.setHours(+m[1], +m[2]); }
      const h = at.getHours(), auto = h < 11 ? 'Café da manhã' : h < 15 ? 'Almoço' : h < 18 ? 'Lanche' : 'Jantar';
      const id = newId();
      await c.save([{ sk: `refeicao#${d}#${id}`, data: { name: a.nome ? str(a.nome, 'nome') : auto, at: at.getTime(), items } }]);
      return withWarn({ gravado: mealOut({ id, ...c.db[`refeicao#${d}#${id}`] }), ...pick(dayView(c.db, d)) }, oddItems(items));
    },
  },
  {
    name: 'editar_refeicao', title: 'Corrigir refeição', annotations: destroy,
    description: 'Corrige uma refeição já gravada. "itens" troca a lista inteira: mande todos, inclusive os que não mudaram.',
    inputSchema: obj({ id: S('id da refeição (ver_dia)'), nome: S('Novo nome'), itens: ITENS, data: S('Passar para outro dia, AAAA-MM-DD') }, ['id']),
    async run(a, c) {
      const k = mealKey(c.db, a.id), cur = c.db[k], d = a.data ? date(a.data) : k.split('#')[1], items = a.itens ? toItems(a.itens, c.db) : cur.items;
      const to = `refeicao#${d}#${a.id}`;
      await c.save([...(to !== k ? [{ sk: k, data: null }] : []), { sk: to, data: { ...cur, name: a.nome ?? cur.name, items } }]);
      return withWarn({ gravado: mealOut({ id: a.id, ...c.db[to] }), ...pick(dayView(c.db, d)) }, a.itens ? oddItems(items) : []);
    },
  },
  {
    name: 'apagar_refeicao', title: 'Apagar refeição', annotations: destroy, inputSchema: obj({ id: S('id da refeição (ver_dia)') }, ['id']),
    description: 'Apaga uma refeição gravada. Só quando a pessoa pedir.',
    async run(a, c) { const k = mealKey(c.db, a.id); await c.save([{ sk: k, data: null }]); return { apagada: a.id, ...pick(dayView(c.db, k.split('#')[1])) }; },
  },
  {
    name: 'registrar_peso', title: 'Registrar peso', annotations: write, inputSchema: obj({ kg: Nn('Peso em kg. null apaga o do dia.'), data: DATA }, ['kg']),
    description: 'Grava o peso do dia (um por dia; gravar de novo corrige). Devolve a média da semana e a diferença para a semana anterior.',
    async run(a, c) {
      const d = dayArg(a.data);
      await c.save([{ sk: `peso#${d}`, data: a.kg === null ? null : { kg: a.kg } }]);
      return { data: d, kg: a.kg, semana: weightRows(c.db).find(w => w.semana === monday(d)) ?? null };
    },
  },
  {
    name: 'ver_semana', title: 'Ver a semana', annotations: read, inputSchema: obj({ data: S('Qualquer dia da semana desejada, AAAA-MM-DD. Sem isso, a atual.') }),
    description: 'A semana de segunda a domingo: meta e comido por dia, saldo de calorias e quanto ajustar por dia para fechar na meta.',
    run: async (a, c) => weekView(c.db, monday(dayArg(a.data))),
  },
  {
    name: 'ver_peso', title: 'Evolução do peso', annotations: read, inputSchema: obj({ semanas: N('Quantas semanas mostrar (padrão 8)') }),
    description: 'Média de peso por semana (segunda a domingo), a evolução de uma para a outra e o gasto diário real estimado pelo que foi comido. Use para sugerir ajuste de calorias.',
    async run(a, c) {
      const days = daysOf(c.db), rows = weightRows(c.db), meta = configFor(c.db, monday(today())).targetWeight, last = lastWeight(days, today());
      return {
        ultimo_peso: last, peso_meta: meta, falta_kg: meta && last ? Math.round((last - meta) * 10) / 10 : null, semanas: rows.slice(-num(a.semanas ?? 8, 'semanas', 1, 104)),
        gasto_real_estimado: realMaintenance(days, today()) ?? 'Ainda não dá: precisa de 2 semanas fechadas com 3 pesagens e 5 dias de refeições em cada.',
        dica: 'Perder de 0,5% a 1% do peso por semana costuma ser um ritmo sustentável. A semana em andamento ainda pode mudar.',
      };
    },
  },
  {
    name: 'ver_metas', title: 'Ver metas e ajustes', annotations: read, inputSchema: obj({}),
    description: 'Todas as configurações: calorias, macros, déficit, distribuição na semana e peso meta, com o resultado por dia.',
    run: async (_a, c) => configView(c.db),
  },
  {
    name: 'mudar_metas', title: 'Mudar metas', annotations: destroy,
    description: 'Muda as metas. Mande só o que muda; null volta ao automático. Vale desta semana (desde segunda) em diante; as passadas ficam como estavam. Para emagrecer: use kcal_media (número direto) ou deficit_percentual sobre a manutenção.',
    inputSchema: obj({
      kcal_media: Nn('Calorias por dia, em média'), manutencao: Nn('Gasto diário em kcal'), deficit_percentual: N('% abaixo da manutenção; negativo para ganhar peso'),
      proteina_g: Nn('g por dia'), gordura_g: Nn('g por dia na média'), carboidrato_g: Nn('g por dia na média'),
      proteina_g_por_kg: N('Usado quando proteina_g é null'), gordura_g_por_kg: N('Usado quando gordura_g é null'), peso_meta: Nn('kg'), peso_inicial: N('kg, só vale até a primeira pesagem'),
    }),
    async run(a, c) {
      const map: Record<string, keyof Config> = { kcal_media: 'kcal', manutencao: 'maintenance', deficit_percentual: 'deficit', proteina_g: 'protein', gordura_g: 'fat', carboidrato_g: 'carbs', proteina_g_por_kg: 'proteinGkg', gordura_g_por_kg: 'fatGkg', peso_meta: 'targetWeight', peso_inicial: 'startWeight' };
      const mon = monday(today()), next: any = { ...configFor(c.db, mon) };
      const keys = Object.keys(a).filter(k => k in map);
      if (!keys.length) throw new Invalid('Diga o que mudar.');
      for (const k of keys) next[map[k]] = a[k];
      if ('deficit_percentual' in a && !('kcal_media' in a)) next.kcal = null; // o número direto venceria o déficit
      await c.save([{ sk: `config#${mon}`, data: next }]);
      return withWarn(configView(c.db), warnings(c.db));
    },
  },
  {
    name: 'distribuir_semana', title: 'Distribuir a semana', annotations: destroy,
    description: 'Dá mais ou menos calorias a certos dias sem mudar o total da semana. Ex.: hambúrguer na sexta → {"sexta": 600}: os outros dias descem 100 cada. A lista substitui a anterior; dia que não vier divide a compensação; 0 trava o dia na média. Vazio volta a dividir igual.',
    inputSchema: obj({
      dias: obj(Object.fromEntries(DIAS.map(d => [d, N('kcal acima (+) ou abaixo (−) da média')]))),
      so_na_semana_de: S('Para valer só numa semana: qualquer dia dela, AAAA-MM-DD. Sem isso, vira o padrão desta semana em diante.'),
      voltar_ao_padrao: { type: 'boolean', description: 'Com so_na_semana_de: apaga a exceção daquela semana.' },
    }, ['dias']),
    async run(a, c) {
      const extras: Extras = DIAS.map(d => (a.dias?.[d] === undefined ? null : num(a.dias[d], d, -3000, 4000)));
      const wrong = Object.keys(a.dias ?? {}).find(k => !DIAS.includes(k));
      if (wrong) throw new Invalid(`Dia desconhecido: ${wrong}. Use ${DIAS.join(', ')}.`);
      const mon = monday(a.so_na_semana_de ? date(a.so_na_semana_de) : today());
      if (a.so_na_semana_de) await c.save([{ sk: `semana#${mon}`, data: a.voltar_ao_padrao ? null : { extras } }]);
      else await c.save([{ sk: `config#${mon}`, data: { ...configFor(c.db, mon), extras } }, ...(c.db[`semana#${mon}`] ? [{ sk: `semana#${mon}`, data: null }] : [])]);
      return withWarn(weekView(c.db, mon), warnings(c.db));
    },
  },
  {
    name: 'buscar_alimentos', title: 'Buscar alimentos salvos', annotations: read, inputSchema: obj({ texto: S('Parte do nome. Vazio lista tudo.') }),
    description: 'Alimentos (valores por 100 g) e refeições prontas que a pessoa já salvou. Útil para marcas e receitas dela; para comida comum, calcule direto.',
    async run(a, c) {
      const q = cleanId(a.texto || 'x'), hit = (x: { name: string }) => !a.texto || q.split('-').every(w => cleanId(x.name).includes(w));
      return {
        alimentos: foodsOf(c.db).filter(hit).slice(0, 60).map(f => ({ id: f.id, nome: f.name, por_100g: br(f), porcoes: f.portions.map(p => `${p.name} = ${p.grams} g`) })),
        refeicoes_prontas: templatesOf(c.db).filter(hit).slice(0, 40).map(mealOut),
      };
    },
  },
  {
    name: 'salvar_alimento', title: 'Salvar alimento', annotations: write,
    description: 'Guarda um alimento com os valores por 100 g (ex.: do rótulo) para usar depois. Com id, atualiza.',
    inputSchema: obj({ id: S('Só para atualizar'), nome: S('Nome, com a marca se houver'), kcal: N('por 100 g'), proteina: N('por 100 g'), carboidrato: N('por 100 g'), gordura: N('por 100 g'),
      porcoes: { type: 'array', items: obj({ nome: S('ex.: fatia'), gramas: N('g') }, ['nome', 'gramas']) } }, ['nome', 'kcal', 'proteina', 'carboidrato', 'gordura']),
    async run(a, c) {
      const id = a.id ? String(a.id) : cleanId(str(a.nome, 'nome'));
      await c.save([{ sk: `alimento#${id}`, data: { name: a.nome, kcal: a.kcal, p: a.proteina, c: a.carboidrato, f: a.gordura, portions: (a.porcoes ?? c.db[`alimento#${id}`]?.portions ?? []).map((p: any) => ({ name: p.nome ?? p.name, grams: p.gramas ?? p.grams })), source: 'conversa' } }]);
      return { salvo: id };
    },
  },
  {
    name: 'salvar_refeicao_pronta', title: 'Salvar refeição pronta', annotations: write,
    description: 'Guarda uma combinação que se repete ("meu café de sempre"). Para lançar depois: buscar_alimentos traz os itens e registrar_refeicao grava.',
    inputSchema: obj({ nome: S('Nome da refeição'), itens: ITENS }, ['nome', 'itens']),
    async run(a, c) { const id = cleanId(str(a.nome, 'nome')); await c.save([{ sk: `pronta#${id}`, data: { name: a.nome, items: toItems(a.itens, c.db) } }]); return { salva: id }; },
  },
  {
    name: 'apagar_salvo', title: 'Apagar alimento ou refeição pronta', annotations: destroy,
    description: 'Tira um alimento ou uma refeição pronta da lista de salvos. As refeições já registradas não mudam. Só quando a pessoa pedir.',
    inputSchema: obj({ tipo: { type: 'string', enum: ['alimento', 'refeicao_pronta'] }, id: S('id (buscar_alimentos)') }, ['tipo', 'id']),
    async run(a, c) {
      const sk = `${a.tipo === 'alimento' ? 'alimento' : 'pronta'}#${a.id}`;
      if (!c.db[sk]) throw new Invalid('Não encontrei esse item.');
      await c.save([{ sk, data: null }]);
      return { apagado: a.id };
    },
  },
];
const pick = (d: ReturnType<typeof dayView>) => ({ dia: d.data, meta: d.meta, comido: d.comido, falta: d.falta, semana: d.semana });
const weightRows = (db: Db) => weekWeights(daysOf(db)).map(w => ({ semana: w.mon, media_kg: w.avg, pesagens: w.n, diferenca_kg: w.delta, em_andamento: w.mon === monday(today()) }));

export async function callTool(store: Store, name: string, args: any) {
  const tool = TOOLS.find(t => t.name === name);
  if (!tool) return null;
  const db = await allOf(store);
  const save = async (ops: Op[]) => {
    const clean = ops.map(op);
    await store.apply(clean);
    for (const o of clean) if (o.data) db[o.sk] = o.data; else delete db[o.sk];
  };
  try { return { ok: true, value: await tool.run(args ?? {}, { store, db, save }) }; }
  catch (e) { if (e instanceof Invalid) return { ok: false, value: e.message }; throw e; }
}
