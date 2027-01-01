// Academia: tipos e contas, puros e sem tela. O painel, o app Android e o conector (server/) usam ESTE arquivo,
// então as três portas sempre mostram o mesmo número. Testes: scripts/fit.check.ts.
//
// Banco: um mapa plano chave → dado (o mesmo no servidor e no cache de cada aparelho):
//   config#<segunda>          metas que valem a partir daquela semana (as semanas passadas guardam as delas)
//   semana#<segunda>          distribuição só daquela semana (exceção)
//   peso#<dia>                { kg }
//   refeicao#<dia>#<id>       { name, at, items }
//   alimento#<id>, pronta#<id> banco de alimentos e refeições prontas
import { addDays, dayKey, parseDay } from './util.ts';

export type Db = Record<string, any>;
export type Extras = (number | null)[]; // seg..dom. kcal acima (+) ou abaixo (−) da média; null = divide a compensação

export interface Config {
  kcal: number | null;        // média por dia; null = manutenção menos o déficit
  maintenance: number | null; // gasto diário, se souber; null = 33 kcal por kg
  deficit: number;            // % abaixo da manutenção (negativo = acima)
  protein: number | null; fat: number | null; carbs: number | null; // g por dia (média); null = automático
  proteinGkg: number; fatGkg: number;
  extras: Extras;             // distribuição padrão da semana
  targetWeight: number | null;
  startWeight: number;        // só vale até existir pesagem
}
export const defaultConfig = (): Config => ({
  kcal: null, maintenance: null, deficit: 15, protein: null, fat: null, carbs: null, proteinGkg: 1.8, fatGkg: 0.8,
  extras: [null, null, null, null, null, null, null], targetWeight: null, startWeight: 75,
});

export interface Portion { name: string; grams: number }
export interface Food { id: string; name: string; kcal: number; p: number; c: number; f: number; portions: Portion[]; source: string } // por 100 g/ml
export interface Item { foodId?: string; name: string; grams: number; kcal: number; p: number; c: number; f: number } // já na quantidade comida
export interface Meal { id: string; name: string; at?: number; items: Item[] }
export interface Template { id: string; name: string; items: Item[] }
export interface Day { weight: number | null; meals: Meal[] }
export type Days = Record<string, Day>;
export interface Macros { kcal: number; p: number; c: number; f: number }

const r = Math.round;
const r1 = (x: number) => Math.round(x * 10) / 10;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

// ---------- semana (segunda a domingo) ----------
export const weekday = (date: string) => (parseDay(date).getDay() + 6) % 7; // 0 = segunda
export const shiftDay = (date: string, n: number) => dayKey(addDays(parseDay(date), n));
export const monday = (date: string) => shiftDay(date, -weekday(date));
export const weekDates = (mon: string) => Array.from({ length: 7 }, (_, i) => shiftDay(mon, i));

// ---------- leitura do banco ----------
export function daysOf(db: Db): Days {
  const out: Days = {};
  const day = (d: string) => (out[d] ??= { weight: null, meals: [] });
  for (const k in db) {
    const [kind, date, id] = k.split('#');
    if (!db[k]) continue;
    if (kind === 'peso') day(date).weight = db[k].kg;
    else if (kind === 'refeicao') day(date).meals.push({ ...db[k], id });
  }
  for (const d in out) out[d].meals.sort((a, b) => (a.at ?? 0) - (b.at ?? 0) || a.id.localeCompare(b.id));
  return out;
}
const list = <T>(db: Db, kind: string): T[] =>
  Object.keys(db).filter(k => k.startsWith(kind + '#') && db[k]).map(k => ({ ...db[k], id: k.slice(kind.length + 1) })) as T[];
export const foodsOf = (db: Db) => list<Food>(db, 'alimento').sort((a, b) => a.name.localeCompare(b.name));
export const templatesOf = (db: Db) => list<Template>(db, 'pronta').sort((a, b) => a.name.localeCompare(b.name));

/** Metas que valem na semana: a versão mais recente até ela (ou a primeira que existir). */
export function configFor(db: Db, mon: string): Config {
  const keys = Object.keys(db).filter(k => k.startsWith('config#') && db[k]).sort();
  const k = keys.filter(x => x.slice(7) <= mon).pop() ?? keys[0];
  return { ...defaultConfig(), ...(k ? db[k] : {}) };
}

// ---------- somas ----------
export function sumItems(items: Macros[]): Macros {
  const t = { kcal: 0, p: 0, c: 0, f: 0 };
  for (const i of items) { t.kcal += i.kcal; t.p += i.p; t.c += i.c; t.f += i.f; }
  return { kcal: r(t.kcal), p: r1(t.p), c: r1(t.c), f: r1(t.f) };
}
export const dayTotals = (d?: Day) => sumItems((d?.meals ?? []).flatMap(m => m.items));
export function itemFor(food: Pick<Food, 'name' | 'kcal' | 'p' | 'c' | 'f'> & { id?: string }, grams: number): Item {
  const k = grams / 100;
  return { foodId: food.id, name: food.name, grams, kcal: r(food.kcal * k), p: r1(food.p * k), c: r1(food.c * k), f: r1(food.f * k) };
}

// ---------- peso ----------
export interface WeekWeight { mon: string; avg: number; n: number; delta: number | null } // delta: contra a última semana com pesagem
/** Média de cada semana (seg a dom) com pesagem, da mais antiga à mais nova. */
export function weekWeights(days: Days): WeekWeight[] {
  const by: Record<string, number[]> = {};
  for (const d of Object.keys(days).sort()) if (days[d].weight !== null) (by[monday(d)] ??= []).push(days[d].weight!);
  let prev: number | null = null;
  return Object.keys(by).sort().map(mon => {
    const avg = Math.round(mean(by[mon])! * 100) / 100;
    const w = { mon, avg, n: by[mon].length, delta: prev === null ? null : Math.round((avg - prev) * 100) / 100 };
    prev = avg;
    return w;
  });
}
/** Semanas seguidas até a mais nova com pesagem, no máximo `n`. A que ficou sem pesagem vem com w = null. */
export function weekRow(days: Days, n: number): { mon: string; w: WeekWeight | null }[] {
  const all = weekWeights(days), by = new Map(all.map(w => [w.mon, w])), out: { mon: string; w: WeekWeight | null }[] = [];
  if (all.length) for (let m = all[all.length - 1].mon; out.length < n && m >= all[0].mon; m = shiftDay(m, -7)) out.unshift({ mon: m, w: by.get(m) ?? null });
  return out;
}
export interface DayWeight { date: string; kg: number; delta: number | null } // delta: contra a pesagem anterior
/** Pesagens dia a dia, da mais antiga à mais nova: os `span` dias até a última (ou as duas últimas, se forem mais espaçadas). Dia sem pesagem não entra. */
export function dayWeights(days: Days, end: string, span: number): DayWeight[] {
  const dates = Object.keys(days).filter(d => d <= end && days[d].weight !== null).sort();
  if (!dates.length) return [];
  const from = shiftDay(dates[dates.length - 1], 1 - span);
  return dates.map((date, i) => {
    const kg = days[date].weight!;
    return { date, kg, delta: i ? Math.round((kg - days[dates[i - 1]].weight!) * 100) / 100 : null };
  }).filter((w, i) => w.date >= from || i >= dates.length - 2);
}
/** Escala que deixa ver mudança pequena: não começa no zero, e as marcas dizem onde está. `below`: folga embaixo, em partes da variação. */
export function weightScale(kgs: number[], below = 0.4) {
  const min = Math.min(...kgs), max = Math.max(...kgs), range = Math.max(max - min, 0.8);
  const lo = min - range * below, hi = max + range * 0.2, step = [0.2, 0.5, 1, 2, 5, 10].find(s => (hi - lo) / s <= 6) ?? 20;
  const y = (v: number) => ((hi - v) / (hi - lo)) * 100; // % a partir do topo
  const ticks: { v: number; y: number }[] = [];
  for (let i = Math.ceil(lo / step); i * step <= hi; i++) ticks.push({ v: Math.round(i * step * 10) / 10, y: y(i * step) });
  return { y, ticks };
}
export function lastWeight(days: Days, end: string): number | null {
  const k = Object.keys(days).filter(d => d <= end && days[d].weight !== null).sort().pop();
  return k ? days[k].weight : null;
}
/** Peso das contas: média da última semana FECHADA, para a meta não mudar no meio da semana. */
export function refWeight(days: Days, mon: string, cfg: Config): number {
  const before = weekWeights(days).filter(w => w.mon < mon).pop();
  if (before) return r1(before.avg);
  const first = Object.keys(days).filter(d => days[d].weight !== null).sort()[0];
  return first ? days[first].weight! : cfg.startWeight;
}

// ---------- metas ----------
export interface Targets { kcal: number; p: number; c: number; f: number }
/** Meta média por dia. */
export function baseTargets(cfg: Config, weight: number): Targets & { maintenance: number; weight: number } {
  const maintenance = cfg.maintenance ?? r(33 * weight);
  const p = cfg.protein ?? r(cfg.proteinGkg * weight);
  let { fat: f, carbs: c } = cfg;
  const allFixed = cfg.kcal === null && cfg.protein !== null && f !== null && c !== null;
  const kcal = allFixed ? r(p * 4 + c! * 4 + f! * 9) : cfg.kcal ?? r((maintenance * (1 - cfg.deficit / 100)) / 10) * 10;
  if (f === null) f = c === null ? r(cfg.fatGkg * weight) : Math.max(0, r((kcal - p * 4 - c * 4) / 9));
  if (c === null) c = Math.max(0, r((kcal - p * 4 - f * 9) / 4));
  return { kcal, p, c, f, maintenance, weight };
}
/** Diferença de cada dia para a média. Sempre soma zero: o que sobe num dia sai dos dias livres (null). */
export function deltas(extras: Extras): number[] {
  const fixed = extras.reduce<number>((a, x) => a + (x ?? 0), 0);
  const free = extras.filter(x => x === null).length;
  const out = free ? extras.map(x => x ?? -fixed / free) : extras.map(x => x! - fixed / 7);
  const ints = out.map(r);
  let rest = -ints.reduce((a, b) => a + b, 0);
  for (let i = 0; rest !== 0 && i < 70; i++) {
    if (free && extras[i % 7] !== null) continue;
    ints[i % 7] += Math.sign(rest); rest -= Math.sign(rest);
  }
  return ints;
}
export interface WeekPlan { mon: string; base: ReturnType<typeof baseTargets>; extras: Extras; custom: boolean; days: (Targets & { date: string })[]; kcal: number }
/** Meta de cada dia da semana. A proteína não muda; carbo e gordura acompanham as calorias do dia. */
export function weekPlan(db: Db, days: Days, mon: string): WeekPlan {
  const cfg = configFor(db, mon);
  const custom = db[`semana#${mon}`]?.extras as Extras | undefined;
  const base = baseTargets(cfg, refWeight(days, mon, cfg));
  const extras = custom ?? cfg.extras;
  const rest = base.kcal - base.p * 4;
  const out = deltas(extras).map((d, i) => {
    const kcal = Math.max(0, base.kcal + d);
    const k = rest > 0 ? Math.max(0, kcal - base.p * 4) / rest : 1;
    return { date: shiftDay(mon, i), kcal, p: base.p, c: r(base.c * k), f: r(base.f * k) };
  });
  return { mon, base, extras, custom: !!custom, days: out, kcal: out.reduce((a, d) => a + d.kcal, 0) };
}
export const dayTargets = (db: Db, days: Days, date: string): Targets => weekPlan(db, days, monday(date)).days[weekday(date)];

// ---------- equilíbrio da semana ----------
export function weekSummary(db: Db, days: Days, mon: string, today: string) {
  const plan = weekPlan(db, days, mon);
  const list = plan.days.map(target => {
    const eaten = dayTotals(days[target.date]);
    return { date: target.date, target, eaten, logged: !!days[target.date]?.meals.length, past: target.date < today, today: target.date === today };
  });
  // dia passado sem lançamento é desconhecido, não é zero: fica fora do saldo
  const closed = list.filter(d => d.past && d.logged);
  const balance = closed.reduce((a, d) => a + d.eaten.kcal - d.target.kcal, 0); // + = comeu acima
  const ahead = list.filter(d => !d.past).length; // hoje incluso
  const logged = list.filter(d => d.logged);
  const avg = (k: keyof Macros) => (logged.length ? r(logged.reduce((a, d) => a + d.eaten[k], 0) / logged.length) : null);
  return {
    plan, days: list, eaten: list.reduce((a, d) => a + d.eaten.kcal, 0), balance, ahead,
    adjust: ahead ? r(-balance / ahead) : 0, // quanto somar à meta de cada dia que falta para fechar a semana
    missing: list.filter(d => d.past && !d.logged).length,
    avg: { kcal: avg('kcal'), p: avg('p'), c: avg('c'), f: avg('f') }, logged: logged.length,
  };
}

/** Gasto real estimado: o que comeu menos o que o peso mostrou (7.700 kcal por kg), em 2 a 4 semanas fechadas e bem registradas. */
export function realMaintenance(days: Days, today: string) {
  const weights = Object.fromEntries(weekWeights(days).map(w => [w.mon, w]));
  const weeks: { avg: number; kcal: number }[] = [];
  for (let i = 1; i <= 4; i++) {
    const mon = shiftDay(monday(today), -7 * i);
    const eaten = weekDates(mon).filter(d => days[d]?.meals.length).map(d => dayTotals(days[d]).kcal);
    if ((weights[mon]?.n ?? 0) < 3 || eaten.length < 5) break;
    weeks.unshift({ avg: weights[mon].avg, kcal: mean(eaten)! });
  }
  if (weeks.length < 2) return null;
  const perDay = (weeks[weeks.length - 1].avg - weeks[0].avg) / ((weeks.length - 1) * 7);
  return { kcal: r((mean(weeks.map(w => w.kcal))! - perDay * 7700) / 10) * 10, weeks: weeks.length };
}

/** Ids de alimentos usados há pouco (mais recente primeiro): ordenam a grade do modal. */
export function recentFoodIds(days: Days, end: string, lookback = 30) {
  const out: string[] = [];
  for (let i = 0; i < lookback; i++)
    for (const m of [...(days[shiftDay(end, -i)]?.meals ?? [])].reverse())
      for (const it of m.items) if (it.foodId && !out.includes(it.foodId)) out.push(it.foodId);
  return out;
}

// ---------- dados do modelo antigo (kv 'fit:*' de até v0.2.23) ----------
export function fromLegacy(old: { profile?: any; foods?: any[]; templates?: any[]; days?: Record<string, any> }, thisMonday: string): Db {
  const db: Db = {};
  const p = old.profile;
  if (p) {
    const sign = p.goal === 'cut' ? 1 : p.goal === 'bulk' ? -1 : 0;
    db[`config#${thisMonday}`] = {
      ...defaultConfig(), maintenance: p.maintenance ?? null, deficit: sign * (p.adjust ?? 0),
      proteinGkg: p.proteinGkg ?? 1.8, fatGkg: p.fatGkg ?? 1, targetWeight: p.targetWeight ?? null, startWeight: p.weight ?? 75,
    };
  }
  const foods = (old.foods ?? []).map(({ portion, ...f }) => ({ ...f, portions: f.portions ?? (portion ? [portion] : []) }));
  for (const { id, ...f } of foods) db[`alimento#${cleanId(id)}`] = f;
  for (const t of old.templates ?? []) {
    const items = t.items.flatMap((i: any) => { const f = foods.find(x => x.id === i.foodId); return f ? [{ ...itemFor(f, i.grams), foodId: cleanId(f.id) }] : []; });
    if (items.length) db[`pronta#${cleanId(t.id)}`] = { name: t.name, items };
  }
  for (const [date, d] of Object.entries(old.days ?? {})) {
    if (typeof d?.weight === 'number') db[`peso#${date}`] = { kg: d.weight };
    (d?.meals ?? []).forEach((m: any, i: number) => {
      const at = parseDay(date).getTime() + i; // o modelo antigo não guardava a hora: mantém a ordem
      if (m.items?.length) db[`refeicao#${date}#${cleanId(m.id)}`] = { name: m.name, at, items: m.items.map((x: any) => (x.foodId ? { ...x, foodId: cleanId(x.foodId) } : x)) };
    });
  }
  return db;
}
/** Id que cabe numa chave do banco: sem '#', espaço ou acento. */
export const cleanId = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'x';

// ---------- banco inicial (por 100 g; valores aproximados da Tabela TACO e porções caseiras médias — edite à vontade) ----------
const t = (name: string, kcal: number, p: number, c: number, f: number, portions: Portion[] = []): Food =>
  ({ id: cleanId(`taco-${name}`), name, kcal, p, c, f, portions, source: 'TACO (aprox.)' });
const P = (name: string, grams: number): Portion => ({ name, grams });
export const SEED_FOODS: Food[] = [
  t('Arroz branco cozido', 128, 2.5, 28.1, 0.2, [P('colher de sopa', 25), P('escumadeira', 90)]),
  t('Arroz integral cozido', 124, 2.6, 25.8, 1.0, [P('colher de sopa', 25), P('escumadeira', 90)]),
  t('Feijão carioca cozido', 76, 4.8, 13.6, 0.5, [P('concha', 80), P('colher de sopa', 20)]),
  t('Peito de frango grelhado', 159, 32.0, 0, 2.5, [P('filé', 100)]),
  t('Patinho bovino grelhado', 219, 35.9, 0, 7.3, [P('bife', 100)]),
  t('Ovo cozido', 146, 13.3, 0.6, 9.5, [P('ovo', 50)]),
  t('Batata-doce cozida', 77, 0.6, 18.4, 0.1, [P('unidade média', 130)]),
  t('Aveia em flocos', 394, 13.9, 66.6, 8.5, [P('colher de sopa', 15)]),
  t('Pão francês', 300, 8.0, 58.6, 3.1, [P('pão', 50)]),
  t('Banana prata', 98, 1.3, 26.0, 0.1, [P('unidade', 60)]),
  t('Abacate', 96, 1.2, 6.0, 8.4, [P('colher de sopa', 30)]),
  t('Azeite de oliva', 884, 0, 0, 100, [P('colher de sopa', 13)]),
  t('Castanha-do-pará', 643, 14.5, 15.1, 63.5, [P('unidade', 4)]),
  t('Queijo muçarela', 330, 22.6, 3.0, 25.2, [P('fatia', 15)]),
  t('Requeijão light', 180, 11.0, 4.0, 13.5, [P('colher de sopa', 30)]),
  t('Carne moída refogada (patinho)', 212, 29.0, 0, 9.9, [P('colher de sopa', 25)]),
  t('Leite desnatado', 35, 3.4, 5.0, 0.2, [P('copo', 200)]),
];
