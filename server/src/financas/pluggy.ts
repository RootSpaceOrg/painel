// Leitura do Itaú pela Pluggy (Open Finance). Só leitura: nenhuma chamada aqui cria, paga ou move nada.
// O que não serve para as contas não é guardado: CPF, CNPJ, agência e número de conta de quem mandou ou recebeu ficam de fora.
import { tipoAtivo } from './contas.ts';
import type { FinDb } from './banco.ts';

export interface PluggyCfg { clientId: string; clientSecret: string; itemIds: string[] }
export class BancoFora extends Error {} // mensagem que pode aparecer na tela
const API = 'https://api.pluggy.ai';
type Get = (path: string) => Promise<any>;

export async function entrar(cfg: PluggyCfg, http: typeof fetch = fetch): Promise<Get> {
  const pede = async (path: string, init: RequestInit) => {
    for (let i = 0; ; i++) {
      const res = await http(API + path, { ...init, signal: AbortSignal.timeout(12_000) }).catch(() => null);
      if (res?.ok) return res.json();
      if (res && res.status !== 429 && res.status < 500) throw new BancoFora(res.status === 401 || res.status === 403 ? 'A Pluggy recusou a chave. Confira o parâmetro na AWS.' : `A Pluggy respondeu ${res.status}.`);
      if (i >= 2) throw new BancoFora('A Pluggy não respondeu agora.');
      await new Promise(ok => setTimeout(ok, 400 * 2 ** i));
    }
  };
  const { apiKey } = await pede('/auth', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ clientId: cfg.clientId, clientSecret: cfg.clientSecret }) });
  return path => pede(path, { headers: { 'x-api-key': apiKey } });
}

/** Dia no fuso do Brasil. Meia-noite em ponto é uma data sem hora: vale como está. */
export function dia(iso: string | null | undefined): string | null {
  if (!iso) return null;
  if (!/T/.test(iso) || /T00:00:00(\.0+)?(Z|$)/.test(iso)) return iso.slice(0, 10);
  const d = new Date(/(Z|[+-]\d\d:?\d\d)$/.test(iso) ? iso : iso + 'Z');
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(d);
}
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
const limpo = (o: Record<string, any>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== ''));
const txt = (v: unknown, n = 120) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : null);
/** Id da Pluggy dentro de uma chave do banco. */
const idOk = (v: unknown) => { const s = String(v ?? ''); if (!/^[\w-]{1,64}$/.test(s)) throw new BancoFora('A Pluggy mandou um dado fora do formato.'); return s; };

export function conta(a: any) {
  const cartao = a.type === 'CREDIT', c = a.creditData ?? {};
  return limpo({
    tipo: cartao ? 'cartao' : a.subtype === 'SAVINGS_ACCOUNT' ? 'poupanca' : 'conta', nome: txt(a.marketingName ?? a.name, 60) ?? (cartao ? 'Cartão' : 'Conta'),
    final: cartao ? String(a.number ?? '').replace(/\D/g, '').slice(-4) : null, saldo: num(a.balance), limite: num(c.creditLimit), livre: num(c.availableCreditLimit), vence: dia(c.balanceDueDate), fecha: dia(c.balanceCloseDate),
  });
}
export function mov(t: any, a: any) {
  const cartao = a.type === 'CREDIT', p = t.paymentData ?? {}, c = t.creditCardMetadata ?? {}, v = Math.abs(num(t.amountInAccountCurrency) ?? num(t.amount) ?? 0);
  // cartão: positivo é compra. Conta: o tipo diz a direção (o sinal varia de banco para banco)
  const entra = cartao ? t.amount < 0 : t.type ? t.type === 'CREDIT' : t.amount > 0;
  const outro = entra ? p.payer : p.receiver, doc = (x: any) => String(x?.documentNumber?.value ?? '').replace(/\D/g, '');
  const eu = String(a.taxNumber ?? '').replace(/\D/g, ''), dele = doc(outro);
  return limpo({
    conta: idOk(a.id), data: dia(t.date), desc: txt(t.descriptionRaw ?? t.description) ?? 'Sem descrição', nome: txt(t.merchant?.name, 60), valor: entra ? v : -v, pend: t.status === 'PENDING' || null, op: txt(t.operationType, 40),
    parc: c.totalInstallments > 1 ? num(c.installmentNumber) : null, total: c.totalInstallments > 1 ? num(c.totalInstallments) : null, compra: dia(c.purchaseDate), fatura: c.billId ? idOk(c.billId) : null,
    mcc: num(Number(c.payeeMCC)) || null, quem: cartao ? null : txt(outro?.name, 60), fisica: dele.length === 11 || null, proprio: (!!dele && (dele === eu || (!!doc(p.payer) && doc(p.payer) === doc(p.receiver)))) || null,
    dica: txt(t.category, 60), prov: txt(t.providerId, 120),
  });
}
export const fatura = (b: any, contaId: string) => limpo({
  conta: contaId, vence: dia(b.dueDate), fecha: dia(b.billClosingDate), total: num(b.totalAmount) ?? 0,
  pagos: (b.payments ?? []).map((p: any) => ({ data: dia(p.paymentDate), valor: num(p.amount) })).filter((p: any) => p.data && p.valor),
});
export function ativo(i: any) {
  const taxa = i.rate || i.fixedAnnualRate ? [i.rate ? `${String(i.rate).replace('.', ',')}% ${i.rateType ?? ''}`.trim() : '', i.fixedAnnualRate ? `${String(i.fixedAnnualRate).replace('.', ',')}% ao ano` : ''].filter(Boolean).join(' + ') : null;
  return limpo({
    nome: txt(i.name, 80) ?? txt(i.code, 20) ?? 'Investimento', codigo: txt(i.code, 20), tipo: tipoAtivo(i.type, i.subtype, { codigo: i.code, nome: i.name, isin: i.isin, emissor: i.issuer }), sub: txt(i.subtype, 30), saldo: num(i.balance) ?? num(i.amount) ?? 0,
    qtd: typeof i.quantity === 'number' ? i.quantity : null, aplicado: num(i.amountOriginal), rendeu: num(i.amountProfit), emissao: dia(i.issueDate), compra: dia(i.purchaseDate), vence: dia(i.dueDate), taxa, emissor: txt(i.issuer, 60), isin: txt(i.isin, 20),
  });
}

/** O que o banco respondeu sobre os investimentos, para explicar o que não aparece na carteira. Só contagens, códigos e o que foi encerrado. */
export interface Conferencia { mandou: number; encerrados: { nome: string; codigo?: string; qtd?: number; saldo: number; recurso?: string }[]; avisos: Record<string, number>; recursos: Record<string, number> | null }
const INVESTIMENTO = /_INCOME$|^TREASURE_TITLE$|^FUND$/; // tipos do Open Finance
const conta1 = (o: Record<string, number>, k: string) => { o[k] = (o[k] ?? 0) + 1; };
export interface Leitura { itens: FinDb; carteira: Conferencia | null; completas: { conta: string; desde: string }[]; aviso: string | null; consentimento: string | null; investimentos: boolean }
/** Lê tudo de todas as conexões. `desde` limita os movimentos; contas, faturas e investimentos vêm inteiros. */
export async function ler(get: Get, itemIds: string[], desde: string): Promise<Leitura> {
  const itens: FinDb = {}, completas: Leitura['completas'] = [];
  let carteira: Conferencia | null = null;
  let aviso: string | null = null, consentimento: string | null = null, investimentos = true;
  const paginas = async (path: string) => { // as listas antigas vêm por número de página
    const out: any[] = [];
    for (let p = 1, n = 1; p <= n && p <= 40; p++) { const r = await get(`${path}&pageSize=500&page=${p}`); out.push(...(r.results ?? [])); n = r.totalPages ?? 1; }
    return out;
  };
  const cursor = async (base: string, query: string) => { // as novas, por cursor: só o valor de `after` é aproveitado
    const out: any[] = [];
    for (let next: string | null = query, i = 0; next && i < 60; i++) {
      const r = await get(base + next);
      out.push(...(r.results ?? []));
      const after: string | null = r.next ? new URLSearchParams(String(r.next).replace(/^[^?]*\?/, '').replace(/\+/g, '%2B')).get('after') : null;
      next = after ? `${query}&after=${encodeURIComponent(after)}` : null;
    }
    return out;
  };
  await Promise.all(itemIds.map(async item => {
    const q = `itemId=${encodeURIComponent(item)}`, it = await get(`/items/${encodeURIComponent(item)}`);
    const expira = dia(it.consentExpiresAt);
    if (expira && (!consentimento || expira < consentimento)) consentimento = expira;
    if (it.status === 'LOGIN_ERROR') { aviso = 'A autorização do banco venceu ou foi cancelada. Autorize de novo no Meu Pluggy.'; investimentos = false; return; } // as listas viriam vazias
    if (it.status === 'OUTDATED') aviso = 'A última leitura do banco falhou. Os números podem estar atrasados.';
    if (['WAITING_USER_INPUT', 'WAITING_USER_ACTION'].includes(it.status)) aviso = 'O banco espera uma confirmação sua no Meu Pluggy.';
    const [contas, invs, recursos] = await Promise.all([paginas(`/accounts?${q}`), cursor('/v2/investments', `?${q}`).catch(() => null), paginas(`/items/${encodeURIComponent(item)}/resources?`).catch(() => null)]);
    // lista vazia não prova que a pessoa vendeu tudo: pode ser a autorização vencida. Nesse caso nada é apagado
    if (!contas.length) aviso ??= 'O banco não mandou nenhuma conta. Confira a autorização no Meu Pluggy.';
    if (invs) {
      const c: Conferencia = (carteira ??= { mandou: 0, encerrados: [], avisos: {}, recursos: null });
      c.mandou += invs.length;
      for (const i of invs) if (i.status === 'TOTAL_WITHDRAWAL') { const { nome, codigo, qtd, saldo } = ativo(i); const dele = recursos?.find(r => r.resourceId && r.resourceId === i.providerId)?.status; c.encerrados.push(limpo({ nome, codigo, qtd, saldo, recurso: /^\w{1,40}$/.test(dele ?? '') ? dele : null }) as Conferencia['encerrados'][number]); }
      for (const w of it.statusDetail?.investments?.warnings ?? []) conta1(c.avisos, /^\w{1,20}$/.test(w?.code ?? '') ? w.code : 'outro');
      for (const r of recursos ?? []) if (INVESTIMENTO.test(r.type)) conta1((c.recursos ??= {}), /^\w{1,40}$/.test(r.status ?? '') ? r.status : 'outro');
      const n = Math.max(c.recursos?.PENDING_AUTHORISATION ?? 0, c.avisos.INV_002 ?? 0);
      if (n) aviso ??= `${n === 1 ? 'Um investimento espera' : `${n} investimentos esperam`} a sua autorização no app do banco para aparecer aqui.`;
    }
    if (invs?.length) for (const i of invs) { if (i.status !== 'TOTAL_WITHDRAWAL') itens[`inv#${idOk(i.id)}`] = ativo(i); } else investimentos = false;
    await Promise.all(contas.map(async a => {
      const id = idOk(a.id);
      itens[`conta#${id}`] = conta(a);
      const [ts, fs] = await Promise.all([cursor('/v2/transactions', `?accountId=${id}&dateFrom=${desde}`), a.type === 'CREDIT' ? paginas(`/bills?accountId=${id}`).catch(() => []) : []]);
      for (const t of ts) { const m = mov(t, a); if (m.data && m.valor) itens[`mov#${idOk(t.id)}`] = m; }
      for (const b of fs) itens[`fatura#${idOk(b.id)}`] = fatura(b, id);
      completas.push({ conta: id, desde });
    }));
  }));
  return { itens, carteira, completas, aviso, consentimento, investimentos };
}
