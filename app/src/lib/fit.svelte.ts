// Estado da Academia. O banco de verdade fica no servidor (server/); aqui há uma cópia que funciona sem internet:
// tudo muda na hora na tela, entra na fila de envio e o servidor responde com o que mudou nas outras portas
// (Claude, celular, painel). As contas são todas de fit.ts.
import { kvGet, kvSet, kvPrefix } from './api';
import { today } from './util';
import { configFor, daysOf, foodsOf, fromLegacy, monday, templatesOf, weekPlan, SEED_FOODS, type Config, type Db, type Food, type Meal, type Template } from './fit.ts';

const API: string = import.meta.env.VITE_API ?? '';
interface Op { sk: string; data: any | null; fresh?: boolean } // fresh: dado local antigo, só entra se o servidor não tiver

class Fit {
  ready = $state(false);
  today = $state(today());
  db = $state.raw<Db>({});
  linked = $state(false); // tem chave do servidor
  offline = $state(false);
  pending = $state(0);
  days = $derived(daysOf(this.db));
  foods = $derived(foodsOf(this.db));
  templates = $derived(templatesOf(this.db));
}
export const fit = new Fit();

/** Dia mostrado nos cards ('' = hoje) e modais abertos. */
export const fitUi = $state({
  date: '',
  log: null as null | { mealId: string | null }, // modal de lançar (mealId = editando um lançamento)
  weight: false, // modal de peso
  weightBy: 'dia' as 'dia' | 'semana', // o que o card Peso mostra
});
export const fitDay = () => fitUi.date || fit.today;
export const setFitDay = (d: string) => (fitUi.date = d >= fit.today ? '' : d);
export const uid = () => Math.random().toString(36).slice(2, 10);

let token = '', rev = 0, outbox: Op[] = [];
let loading: Promise<void> | null = null;

/** Carrega a cópia local uma vez e começa a sincronizar (os widgets chamam ao montar). */
export function loadFit() {
  return (loading ??= (async () => {
    const [t, r, o, rows] = await Promise.all([kvGet('sync:token'), kvGet('sync:rev'), kvGet('sync:outbox'), kvPrefix('db:')]);
    token = t ?? ''; rev = Number(r) || 0;
    try { outbox = o ? JSON.parse(o) : []; } catch { outbox = []; }
    const db: Db = {};
    for (const [k, v] of rows) try { const x = JSON.parse(v); if (x) db[k.slice(3)] = x; } catch { /* linha corrompida: o servidor repõe */ }
    fit.db = db;
    fit.linked = !!token;
    fit.pending = outbox.length;
    if (!(await kvGet('sync:legado'))) await importLegacy();
    fit.ready = true;
    setInterval(() => { if (today() !== fit.today) fit.today = today(); }, 30_000); // vira o dia
    setInterval(() => { if (!document.hidden) sync(); }, 20_000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
    window.addEventListener('online', () => sync());
    sync();
  })());
}

/** Dados da Academia de até a v0.2.23 (kv 'fit:*'). Ficam onde estão; aqui entra uma cópia no formato novo. */
async function importLegacy() {
  const [p, f, t, d] = await Promise.all([kvGet('fit:profile'), kvGet('fit:foods'), kvGet('fit:templates'), kvPrefix('fit:day:')]);
  const parse = (s: string | null) => { try { return s ? JSON.parse(s) : undefined; } catch { return undefined; } };
  const old = fromLegacy({ profile: parse(p), foods: parse(f) ?? SEED_FOODS, templates: parse(t), days: Object.fromEntries(d.map(([k, v]) => [k.slice(8), parse(v)])) }, monday(fit.today));
  if (Object.keys(old).length) save(Object.entries(old).map(([sk, data]) => ({ sk, data, fresh: true })));
  await kvSet('sync:legado', '1');
}

/** Grava: na tela e no disco já, no servidor assim que der. */
export function save(ops: Op[]) {
  merge(ops);
  const keys = new Set(ops.map(o => o.sk));
  outbox = [...outbox.filter(o => !keys.has(o.sk)), ...ops];
  saveOutbox();
  sync();
}
function merge(ops: Op[]) {
  const db = { ...fit.db };
  for (const { sk, data } of ops) {
    if (data) db[sk] = data; else delete db[sk];
    kvSet(`db:${sk}`, JSON.stringify(data));
  }
  fit.db = db;
}
function saveOutbox() { fit.pending = outbox.length; kvSet('sync:outbox', JSON.stringify(outbox)); }

async function post(path: string, body: unknown) {
  return fetch(API + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body), signal: AbortSignal.timeout(20_000) });
}

let busy = false, again = false, batch = 300;
export async function sync(): Promise<void> {
  if (!token || !API) return;
  if (busy) { again = true; return; }
  busy = true; again = false;
  try {
    if (rev === 0 && outbox.some(o => o.fresh)) {
      // primeira ligação: o que o servidor já tem vale mais que o dado antigo daqui
      await exchange([]);
      const hasConfig = Object.keys(fit.db).some(k => k.startsWith('config#') && !outbox.some(o => o.sk === k));
      outbox = outbox.filter(o => !o.fresh || !(serverHas.has(o.sk) || (o.sk.startsWith('config#') && hasConfig))).map(({ sk, data }) => ({ sk, data }));
      saveOutbox();
    }
    do { await exchange(outbox.slice(0, batch)); } while (outbox.length && token);
    fit.offline = false;
  } catch { fit.offline = true; }
  busy = false;
  if (again) sync();
}

const serverHas = new Set<string>();
async function exchange(send: Op[]) {
  const res = await post('/api/mudancas', { desde: rev, ops: send.map(({ sk, data }) => ({ sk, data })) });
  if (res.status === 401) { await unlink(); return; }
  if (res.status === 400 && send.length) {
    // um dado recusado não pode travar a fila: manda um por vez e descarta só o culpado
    if (send.length > 1) { batch = 1; return; }
    console.warn('recusado pelo servidor', send[0].sk, await res.text());
    outbox = outbox.filter(o => o !== send[0]);
    return saveOutbox();
  }
  if (!res.ok) throw new Error(String(res.status));
  const { rev: next, itens } = (await res.json()) as { rev: number; itens: Op[] };
  outbox = outbox.filter(o => !send.includes(o)); // mudou de novo durante o envio = objeto novo, continua na fila
  saveOutbox();
  if (!outbox.length) batch = 300;
  if (rev === 0) for (const i of itens) serverHas.add(i.sk);
  const waiting = new Set(outbox.filter(o => !o.fresh).map(o => o.sk));
  const news = itens.filter(i => !waiting.has(i.sk));
  if (news.length) merge(news);
  if (next !== rev) { rev = next; await kvSet('sync:rev', String(rev)); }
}

/** Troca a frase de acesso por uma chave deste aparelho. Devolve o erro, ou '' se deu certo. */
export async function link(phrase: string): Promise<string> {
  if (!API) return 'Esta versão foi montada sem o endereço do servidor.';
  try {
    const res = await post('/api/entrar', { frase: phrase }), v = await res.json();
    if (!res.ok) return v.erro ?? 'Não deu certo.';
    token = v.token; rev = 0;
    await Promise.all([kvSet('sync:token', token), kvSet('sync:rev', '0')]);
    fit.linked = true;
    nativeToken();
    await sync();
    return '';
  } catch { return 'Sem conexão com o servidor.'; }
}
export async function unlink() { token = ''; fit.linked = false; await kvSet('sync:token', ''); nativeToken(); }
/** No celular, os widgets da tela inicial usam a mesma chave. */
const nativeToken = () => (window as any).PainelApp?.chave(API, token);

// ---------- atalhos das telas ----------
export const fitPlan = (date = fitDay()) => weekPlan(fit.db, fit.days, monday(date));
export const fitConfig = () => configFor(fit.db, monday(fit.today));
/** Vale desta semana em diante; as passadas guardam as metas delas. */
export const saveConfig = (patch: Partial<Config>) => save([{ sk: `config#${monday(fit.today)}`, data: { ...fitConfig(), ...patch } }]);
export const saveWeight = (date: string, kg: number | null) => save([{ sk: `peso#${date}`, data: kg === null ? null : { kg } }]);
export const saveMeal = (date: string, { id, ...m }: Meal) => save([{ sk: `refeicao#${date}#${id}`, data: { at: Date.now(), ...m } }]);
export const deleteMeal = (date: string, id: string) => save([{ sk: `refeicao#${date}#${id}`, data: null }]);
export const saveFood = ({ id, ...f }: Food) => save([{ sk: `alimento#${id}`, data: f }]);
export const deleteFood = (id: string) => save([{ sk: `alimento#${id}`, data: null }]);
export const saveTemplate = ({ id, ...t }: Template) => save([{ sk: `pronta#${id}`, data: t }]);
export const deleteTemplate = (id: string) => save([{ sk: `pronta#${id}`, data: null }]);
