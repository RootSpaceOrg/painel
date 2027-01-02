// Junta o que o banco mandou com o que já está guardado. Pode rodar quantas vezes for: só grava o que mudou e nunca toca nas marcas da pessoa.
import { cleanId, shiftDay } from '../../../app/src/lib/fit.ts';
import type { Estado } from '../../../app/src/lib/financas.ts';
import type { FinDb, FinOp, FinStore } from './banco.ts';
import { investido, retrato } from './contas.ts';
import { completar } from './icones.ts';
import { BancoFora, entrar, ler, type Leitura, type PluggyCfg } from './pluggy.ts';

const H = 3600e3, VELHO = 6 * H, ESPERA = 0.5 * H; // a Pluggy lê o banco cerca de uma vez por dia: a cada 6 h chega
const igual = (a: any, b: any): boolean => a === b || (!!a && !!b && typeof a === 'object' && typeof b === 'object' && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => igual(a[k], b[k])));
const marcado = (db: FinDb, id: string) => !!db[`marca#t:${id}`] || !!db[`acerto#${id}`] || Object.keys(db).some(k => k.startsWith('acerto#') && db[k].itens.some((i: any) => i.mov === id));

/** O que gravar para o banco guardado virar o lido. */
export function juntar(db: FinDb, lido: Leitura, hoje: string): FinOp[] {
  const ops = new Map<string, any>();
  for (const [sk, data] of Object.entries(lido.itens)) if (!igual(db[sk], data)) ops.set(sk, data);

  // movimentos que o banco deixou de mandar na janela lida: a compra pendente que foi confirmada volta com outro id
  const movs = Object.keys(db).filter(k => k.startsWith('mov#') && !db[k].manual), novos = Object.keys(lido.itens).filter(k => k.startsWith('mov#') && !db[k]), usados = new Set<string>();
  for (const { conta, desde } of lido.completas) {
    const antes = movs.filter(k => db[k].conta === conta && db[k].data > shiftDay(desde, 1)), foram = antes.filter(k => !lido.itens[k]);
    if (!foram.length) continue;
    const vieram = Object.keys(lido.itens).filter(k => k.startsWith('mov#') && lido.itens[k].conta === conta).length;
    if (vieram < antes.length / 2) continue; // resposta pela metade não apaga nada
    for (const k of foram) {
      const a = db[k], perto = (b: any) => Math.abs(Date.parse(a.data) - Date.parse(b.data)) / 864e5;
      const par = novos.filter(n => !usados.has(n) && lido.itens[n].conta === conta).map(n => ({ n, b: lido.itens[n] }))
        .filter(({ b }) => (a.prov && a.prov === b.prov) || (a.valor === b.valor && (a.parc ?? 0) === (b.parc ?? 0) && perto(b) <= 6))
        .sort((x, y) => parecido(a.desc, y.b.desc) - parecido(a.desc, x.b.desc) || perto(x.b) - perto(y.b))[0]?.n;
      if (!par && marcado(db, k.slice(4))) continue; // tem marca da pessoa e não achei o novo: fica
      ops.set(k, null);
      if (par) { usados.add(par); religar(db, ops, k.slice(4), par.slice(4)); }
    }
  }
  if (lido.investimentos) for (const k in db) if (k.startsWith('inv#') && !db[k].manual && !lido.itens[k]) ops.set(k, null);

  const depois: FinDb = { ...db };
  for (const [k, v] of ops) if (v === null) delete depois[k]; else depois[k] = v;
  const inv = investido(depois, hoje);
  if (inv.ativos.length) { const p = { total: inv.total, tipos: Object.fromEntries(inv.tipos.map(t => [t.tipo, t.total])), ativos: retrato(depois) }; if (!igual(db[`patr#${hoje}`], p)) ops.set(`patr#${hoje}`, p); }
  return [...ops].map(([sk, data]) => ({ sk, data }));
}
const parecido = (a: string, b: string) => { const x = new Set(cleanId(a).split('-')), y = cleanId(b).split('-'); return y.filter(w => x.has(w)).length / Math.max(x.size, y.length); };
function religar(db: FinDb, ops: Map<string, any>, de: string, para: string) {
  const v = (k: string) => (ops.has(k) ? ops.get(k) : db[k]);
  for (const p of ['marca#t:', 'acerto#']) if (v(p + de)) { ops.set(p + para, v(p + de)); ops.set(p + de, null); }
  for (const k of new Set([...Object.keys(db), ...ops.keys()])) {
    const a = k.startsWith('acerto#') && v(k);
    if (a && a.itens.some((i: any) => i.mov === de)) ops.set(k, { ...a, itens: a.itens.map((i: any) => (i.mov === de ? { ...i, mov: para } : i)) });
  }
}

export type Chave = () => Promise<PluggyCfg | null>;
/** Como está a ligação com o banco, sem chamar ninguém de fora. */
export function estado(db: FinDb, ligado: boolean, agora = Date.now()): Estado {
  const e = db.estado ?? {}, faz = (t?: string) => (t ? agora - Date.parse(t) : Infinity);
  const falta = e.consentimento ? Math.ceil((Date.parse(e.consentimento) - agora) / 864e5) : null;
  const vence = falta !== null && falta <= 20 ? (falta <= 0 ? 'A autorização do banco venceu. Autorize de novo no Meu Pluggy.' : `A autorização do banco vence em ${falta} ${falta === 1 ? 'dia' : 'dias'}. Renove no Meu Pluggy.`) : null;
  return { ligado, atualizar: ligado && faz(e.ultima) > VELHO && faz(e.tentou) > ESPERA, ultima: e.ultima ?? null, aviso: e.aviso ?? vence, consentimento: e.consentimento ?? null };
}
/** Lê o banco e, se sobrar tempo, busca os ícones das lojas novas. Ícone que falha não atrapalha nada. */
export async function atualizar(c: { store: FinStore; chave: Chave }, hoje: string, http?: typeof fetch, icones: (s: FinStore) => Promise<unknown> = completar) {
  const t = Date.now(), r = await sincronizar(c.store, c.chave, hoje, http);
  if (r.ok && Date.now() - t < 15_000) await icones(c.store).catch(() => null);
  return r;
}
export async function sincronizar(store: FinStore, chave: Chave, hoje: string, http?: typeof fetch): Promise<{ ok: boolean; mensagem: string }> {
  const cfg = await chave();
  if (!cfg) return { ok: false, mensagem: 'O Itaú ainda não está conectado ao servidor.' };
  if (!(await store.lock(60))) return { ok: false, mensagem: 'Já estou atualizando. Veja de novo em um minuto.' };
  try {
    const db = await store.all(), e = db.estado ?? {}, tentou = new Date().toISOString();
    try {
      // a primeira leitura, e uma por semana, pega um ano; as outras, 120 dias (a parcela ou a fatura de meses atrás ainda pode mudar)
      const inteira = !e.inteira || Date.now() - Date.parse(e.inteira) > 7 * 24 * H;
      const lido = await ler(await entrar(cfg, http), cfg.itemIds, shiftDay(hoje, inteira ? -366 : -120)), ops = juntar(db, lido, hoje);
      const ok = lido.completas.length > 0;
      await store.write([...ops, { sk: 'estado', data: { ...e, tentou, ...(ok ? { ultima: tentou } : {}), ...(ok && inteira ? { inteira: tentou } : {}), aviso: lido.aviso, consentimento: lido.consentimento, ...(lido.carteira ? { carteira: lido.carteira } : {}) } }]);
      const n = ops.filter(o => o.sk.startsWith('mov#') && o.data && !db[o.sk]).length;
      return { ok, mensagem: lido.aviso ?? (n ? `Atualizado: ${n} ${n === 1 ? 'movimento novo' : 'movimentos novos'}.` : 'Atualizado. Nada novo desde a última vez.') };
    } catch (err) {
      const aviso = err instanceof BancoFora ? err.message : 'Não consegui atualizar agora.';
      if (!(err instanceof BancoFora)) console.error('financas', err instanceof Error ? err.name : 'erro'); // sem a mensagem: ela pode trazer dado do extrato
      await store.write([{ sk: 'estado', data: { ...e, tentou, aviso } }]);
      return { ok: false, mensagem: aviso };
    }
  } finally { await store.unlock(); }
}
