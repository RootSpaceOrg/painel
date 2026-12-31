// Tudo que entra no banco passa por aqui (painel, app e conector): formato e limites. Campo desconhecido é descartado.
import { defaultConfig, monday, type Config, type Extras, type Item } from '../../app/src/lib/fit.ts';
import { dayKey, parseDay } from '../../app/src/lib/util.ts';
import type { Op } from './store.ts';

export class Invalid extends Error {}
const bad = (msg: string): never => { throw new Invalid(msg); };

export function num(v: unknown, name: string, min: number, max: number): number {
  const x = typeof v === 'string' && v.trim() ? Number(v.replace(',', '.')) : v;
  if (typeof x !== 'number' || !Number.isFinite(x) || x < min || x > max) bad(`${name}: precisa ser um número entre ${min} e ${max}.`);
  return Math.round((x as number) * 100) / 100;
}
const numOrNull = (v: unknown, name: string, min: number, max: number) => (v === null || v === undefined ? null : num(v, name, min, max));
export function str(v: unknown, name: string, max = 120): string {
  const s = typeof v === 'string' ? v.trim() : '';
  if (!s) bad(`${name}: faltou o texto.`);
  return s.slice(0, max);
}
export function date(v: unknown, name = 'data'): string {
  const s = String(v ?? '');
  if (!/^\d{4}-\d\d-\d\d$/.test(s) || dayKey(parseDay(s)) !== s) bad(`${name}: use o formato AAAA-MM-DD.`);
  return s;
}
const id = (v: string) => (/^[a-z0-9-]{1,60}$/.test(v) ? v : bad('id inválido.'));

export function item(v: any): Item {
  return {
    name: str(v?.name, 'nome do item'), grams: num(v.grams ?? 0, 'gramas', 0, 10000), kcal: num(v.kcal, 'kcal', 0, 10000),
    p: num(v.p ?? 0, 'proteína', 0, 1000), c: num(v.c ?? 0, 'carboidrato', 0, 2000), f: num(v.f ?? 0, 'gordura', 0, 1000),
    ...(v.foodId ? { foodId: id(String(v.foodId)) } : {}),
  };
}
function items(v: unknown): Item[] {
  if (!Array.isArray(v) || !v.length || v.length > 60) bad('itens: mande de 1 a 60 itens.');
  return (v as any[]).map(item);
}
export function extras(v: unknown): Extras {
  if (!Array.isArray(v) || v.length !== 7) bad('distribuição: são 7 dias, de segunda a domingo.');
  return (v as unknown[]).map(x => numOrNull(x, 'distribuição', -3000, 4000));
}
export function config(v: any): Config {
  const d = defaultConfig();
  return {
    kcal: numOrNull(v.kcal, 'kcal', 800, 8000), maintenance: numOrNull(v.maintenance, 'manutenção', 800, 8000), deficit: num(v.deficit ?? d.deficit, 'déficit', -40, 40),
    protein: numOrNull(v.protein, 'proteína', 0, 500), fat: numOrNull(v.fat, 'gordura', 0, 400), carbs: numOrNull(v.carbs, 'carboidrato', 0, 1200),
    proteinGkg: num(v.proteinGkg ?? d.proteinGkg, 'proteína por kg', 0.5, 4), fatGkg: num(v.fatGkg ?? d.fatGkg, 'gordura por kg', 0.2, 3),
    extras: extras(v.extras ?? d.extras), targetWeight: numOrNull(v.targetWeight, 'peso meta', 30, 300), startWeight: num(v.startWeight ?? d.startWeight, 'peso inicial', 30, 400),
  };
}

export function op(o: any): Op {
  const sk = String(o?.sk ?? ''), [kind, a, b, extra] = sk.split('#');
  if (extra !== undefined) bad('chave inválida.');
  const twoPart = b === undefined;
  if (kind === 'refeicao') { date(a); id(b ?? ''); }
  else if (!twoPart) bad('chave inválida.');
  else if (kind === 'peso') date(a);
  else if (kind === 'config' || kind === 'semana') { if (monday(date(a)) !== a) bad('a semana começa na segunda.'); }
  else if (kind === 'alimento' || kind === 'pronta') id(a ?? '');
  else bad(`tipo desconhecido: ${kind}`);
  const v = o.data;
  if (v === null) return { sk, data: null };
  if (typeof v !== 'object') bad('dado inválido.');
  switch (kind) {
    case 'refeicao': return { sk, data: { name: str(v.name, 'nome da refeição'), at: num(v.at ?? 0, 'hora', 0, 1e14), items: items(v.items) } };
    case 'peso': return { sk, data: { kg: num(v.kg, 'peso', 30, 400) } };
    case 'config': return { sk, data: config(v) };
    case 'semana': return { sk, data: { extras: extras(v.extras) } };
    case 'pronta': return { sk, data: { name: str(v.name, 'nome'), items: items(v.items) } };
    default: return {
      sk, data: {
        name: str(v.name, 'nome'), kcal: num(v.kcal, 'kcal por 100 g', 0, 950), p: num(v.p ?? 0, 'proteína', 0, 100), c: num(v.c ?? 0, 'carboidrato', 0, 100), f: num(v.f ?? 0, 'gordura', 0, 100),
        portions: (Array.isArray(v.portions) ? v.portions : []).slice(0, 12).map((x: any) => ({ name: str(x?.name, 'porção', 40), grams: num(x?.grams, 'gramas da porção', 0.1, 5000) })),
        source: String(v.source ?? '').slice(0, 60),
      },
    };
  }
}
