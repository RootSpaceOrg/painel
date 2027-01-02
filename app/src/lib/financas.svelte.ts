// Estado das finanças: a vista pronta que o servidor manda. Fica só na memória da tela: o extrato não é gravado no aparelho.
// A chave daqui é outra, não a da dieta: cada aparelho digita a frase uma vez para ver o extrato, e dá para desligar um por um.
import { kvGet, kvSet } from './api';
import { reais, type Modo, type Movimento, type VistaFinancas } from './financas.ts';

const API: string = import.meta.env.VITE_API ?? '';
export const din = $state({
  pronto: false, ligado: false, vista: null as VistaFinancas | null,
  erro: '', sem_rede: false, ocupado: false, atualizando: false,
  oculto: false, // esconde os valores nesta tela
  modo: 'meu' as Modo, // de quem são os gastos no cartão do celular: abre sempre no seu
  aberta: null as string | null, // a transação aberta na janela
  ativo: null as string | null, // o investimento aberto na janela
  icones: {} as Record<string, string>, // ícone das lojas, só na memória
});
let token = '', mes = '', carregando: Promise<void> | null = null;

export function abrirFinancas() {
  return (carregando ??= (async () => {
    const [t, o] = await Promise.all([kvGet('fin:token'), kvGet('fin:oculto')]);
    token = t ?? ''; din.ligado = !!token; din.oculto = o === '1';
    if (token) await recarregar();
    din.pronto = true;
    setInterval(() => { if (!document.hidden) recarregar(); }, 5 * 60_000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) recarregar(); });
    window.addEventListener('online', () => recarregar());
  })());
}
async function pede(path: string, body?: unknown) {
  const res = await fetch(API + path, {
    method: body ? 'POST' : 'GET', headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(30_000),
  });
  if (res.status === 401) { await sairFinancas(); throw new Error('Este aparelho foi desligado das finanças.'); }
  const v = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(v.erro ?? 'O servidor não respondeu direito.');
  return v;
}
export async function recarregar() {
  if (!token || !API) return;
  try {
    const t = token, v = await pede(`/api/financas${mes ? `?mes=${mes}` : ''}`);
    if (t !== token) return;
    din.vista = v; din.sem_rede = false; din.erro = '';
    buscarIcones();
    if (v.estado.atualizar && !din.atualizando) buscar();
  } catch (e) { if (token) { din.sem_rede = e instanceof TypeError || (e as Error).name === 'TimeoutError'; din.erro = din.sem_rede ? 'Sem conexão com o servidor.' : (e as Error).message; } }
}
let tenho = '';
/** Traz os ícones quando o servidor diz que há algum novo. Sem eles, fica o da categoria. */
async function buscarIcones() {
  const quero = JSON.stringify(din.vista?.icones ?? {});
  if (quero === tenho || quero === '{}') return;
  tenho = quero;
  try { din.icones = await pede('/api/financas/icones'); } catch { tenho = ''; }
}
/** Pede ao servidor para ler o banco. Pode levar alguns segundos; a tela continua usável. */
export async function buscar() { din.atualizando = true; await agir({ acao: 'atualizar' }); din.atualizando = false; }
export const verMes = (m: string) => { mes = m === din.vista?.meses[0] ? '' : m; return recarregar(); };
/** Muda algo e mostra o resultado. Devolve o erro, ou '' se deu certo. */
export async function agir(b: Record<string, unknown>): Promise<string> {
  const manual = b.acao !== 'atualizar';
  if (manual) din.ocupado = true;
  try {
    const r = await pede('/api/financas', { ...b, mes });
    if (r.vista) { din.vista = r.vista; buscarIcones(); }
    return '';
  } catch (e) { return e instanceof TypeError ? 'Sem conexão com o servidor.' : (e as Error).message; }
  finally { if (manual) din.ocupado = false; }
}
export async function entrarFinancas(frase: string, aparelho: string): Promise<string> {
  if (!API) return 'Esta versão foi montada sem o endereço do servidor.';
  try {
    const res = await fetch(`${API}/api/entrar`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ frase, financas: true, aparelho }), signal: AbortSignal.timeout(20_000) });
    const v = await res.json();
    if (!res.ok) return v.erro ?? 'Não deu certo.';
    token = v.token;
    await kvSet('fin:token', token);
    din.ligado = true; din.erro = '';
    native()?.chaveFinancas?.(token);
    await recarregar();
    return '';
  } catch { return 'Sem conexão com o servidor.'; }
}
/** Esquece a chave e os números neste aparelho, widgets da tela inicial inclusive. */
export async function sairFinancas() {
  token = ''; tenho = ''; din.ligado = false; din.vista = null; din.aberta = din.ativo = null; din.icones = {};
  native()?.chaveFinancas?.('');
  await kvSet('fin:token', '');
}
export async function desligarFinancas() { // avisa o servidor também, para a chave deixar de valer
  const eu = din.vista?.acessos.find(a => a.este)?.id;
  if (eu) await agir({ acao: 'revogar', id: eu });
  await sairFinancas();
}
/** A transação de uma linha qualquer da tela: do mês, futura ou uma compra antiga que ainda falta receber. */
export const achar = (id: string | null): Movimento | undefined => { const v = din.vista; return id && v ? [v.movimentos, v.futuros.itens, v.devidas, v.ultimos].flatMap(l => l.filter(m => m.id === id))[0] : undefined; };
const native = () => (window as any).PainelApp;
export const esconder = (v: boolean) => { din.oculto = v; kvSet('fin:oculto', v ? '1' : ''); };
/** Valor como a tela mostra agora: escondido vira pontinhos. */
export const rs = (v: number, centavos = true) => (din.oculto ? 'R$ •••' : reais(v, centavos).replace(/\u00a0/g, ' '));
/** Ganho ou perda, sempre com o sinal. */
export const sinal = (v: number, centavos = true) => `${v < 0 ? '−' : '+'} ${rs(Math.abs(v), centavos)}`;
/** Ainda não chegou nada do banco. */
export const semDados = () => !!din.vista && din.vista.saldo === null && !din.vista.faturas.length && !din.vista.ultimos.length && !din.vista.investido.ativos.length;
