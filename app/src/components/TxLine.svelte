<script lang="ts">
  // Uma transação em uma linha: ícone, nome, o que é e quanto vale no modo que a tela mostra.
  import TxIcon from './TxIcon.svelte';
  import { rs } from '../lib/financas.svelte';
  import { diaMes, noValor, type Modo, type Movimento } from '../lib/financas.ts';
  let { m, modo = 'tudo', data = false }: { m: Movimento; modo?: Modo; data?: boolean } = $props();
  const SEM: Record<string, string> = { fatura: 'Pagamento de fatura', pagamento: 'Pagamento da fatura', interna: 'Entre suas contas', investimento: 'Investimento', estorno: 'Estorno' };
  const ENTRADA: Record<string, string> = { trabalho: 'Trabalho', reembolsos: 'Devolução', rendimentos: 'Rendimento', outras: 'Entrada' };
  const conta = $derived(m.tipo !== 'interna' && m.tipo !== 'investimento'); // dinheiro que só trocou de lugar não entra nem sai
  const v = $derived(noValor(m, modo)), cheio = $derived(Math.abs(v) < Math.abs(m.valor) - 0.005);
  const dono = $derived(!m.de_quem ? '' : m.minha > 0 ? `dividida com ${m.de_quem}` : `de ${m.de_quem}`);
  const legenda = $derived([data ? diaMes(m.data) : '', m.tipo === 'gasto' ? m.categoria_nome : m.tipo === 'entrada' ? (m.pix.length ? 'Devolução' : ENTRADA[m.entrada ?? 'outras']) : SEM[m.tipo] ?? '', m.parcelas ? `${m.parcela}/${m.parcelas}` : '', dono && `${dono}${m.falta ? '' : ' ✓'}`, m.pendente ? 'pendente' : ''].filter(Boolean).join(' · '));
</script>

<TxIcon icone={m.icone} categoria={m.categoria} tipo={m.tipo} />
<span class="main"><span class="quebra">{m.nome}</span><span class="sub quebra">{legenda}</span></span>
<span class="v"><b class="mono" class:in={conta && v > 0} class:out={conta && v < 0}>{v > 0 ? '+' : ''}{rs(Math.abs(v))}</b>{#if cheio}<span class="sub mono">de {rs(Math.abs(m.valor))}</span>{/if}</span>

<style>
  .main { flex: 1; min-width: 0; display: flex; flex-direction: column; font-size: 14px; }
  .sub { font-size: 12px; color: var(--muted); }
  .v { display: flex; flex-direction: column; align-items: flex-end; white-space: nowrap; }
  b { font-size: 13.5px; font-weight: 500; letter-spacing: -0.04em; }
  .v .sub { font-size: 11px; letter-spacing: -0.04em; }
  .in { color: var(--entra); }
  .out { color: var(--sai); }
</style>
