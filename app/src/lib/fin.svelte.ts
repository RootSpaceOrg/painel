// Estado da aba Finanças: um carregamento compartilhado pelos widgets, recarregado a cada minuto
// (o sync e o Claude escrevem no banco por fora) e após cada ação do usuário.
import { finSummary, finTransactions, finCategories, finQuestions, type FinSummary, type FinTx, type FinCategory, type FinQuestion } from './api';

export const fin = $state({
  ready: false,
  error: '',
  ciclo: '', // '' = mais recente
  summary: null as FinSummary | null,
  txs: [] as FinTx[],
  cats: [] as FinCategory[],
  questions: [] as FinQuestion[],
});

export async function reloadFin() {
  try {
    const [s, t, c, q] = await Promise.all([finSummary(fin.ciclo), finTransactions(300, ''), finCategories(), finQuestions()]);
    Object.assign(fin, { summary: s, txs: t, cats: c, questions: q, error: '', ready: true });
  } catch (e) {
    Object.assign(fin, { error: String(e), ready: true });
  }
}

let started = false;
export function loadFin() {
  if (started) return;
  started = true;
  reloadFin();
  setInterval(reloadFin, 60_000);
}

export const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const cicloLabel = (c: string) => (c ? `${MESES[+c.slice(5, 7) - 1]}/${c.slice(2, 4)}` : '—');
export const dataCurta = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
export const catLabel = (t: { grupo: string | null; categoria: string | null }) => (t.categoria ? `${t.grupo} › ${t.categoria}` : 'Sem categoria');

/** Conversa do widget de chat (compartilhada entre o card e a versão expandida). */
export const chat = $state({ msgs: [] as { me: boolean; text: string }[], session: null as string | null, busy: false });

/** Descrição da fatura sem o "01/04" que o banco cola no fim (a parcela já vem em campo próprio). */
export const limpaDesc = (d: string) => d.replace(/\s*\d{2}\/\d{2}\s*$/, '').replace(/\s{2,}/g, ' ').trim();
const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
/** Cabeçalho de dia na lista: Hoje / Ontem / 'seg, 08/12'. */
export function diaLabel(d: string) {
  const dt = new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const dias = Math.round((hoje.getTime() - dt.getTime()) / 86_400_000);
  return dias === 0 ? 'Hoje' : dias === 1 ? 'Ontem' : `${SEMANA[dt.getDay()]}, ${dataCurta(d)}`;
}
