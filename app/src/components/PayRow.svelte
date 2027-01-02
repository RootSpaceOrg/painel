<script lang="ts">
  // Um pagamento que caiu na conta: de quem veio, o que é, o dia e o valor. `so`: dentro da janela de um investimento, não repete o nome e o ícone dele.
  import TxIcon from './TxIcon.svelte';
  import { din, rs } from '../lib/financas.svelte';
  import { diaMes, type PagamentoRenda } from '../lib/financas.ts';
  let { p, so = false }: { p: PagamentoRenda; so?: boolean } = $props();
  const f = $derived(din.vista?.investido.renda.fontes.find(x => x.id === p.fonte));
</script>

{#if so}<span class="main"><span>{p.que} <span class="s">{diaMes(p.data)}/{p.data.slice(2, 4)}</span></span></span>
{:else}<TxIcon icone={f?.icone} ativo={f?.tipo ?? 'outro'} />
<span class="main"><span class="quebra">{f?.codigo ?? f?.nome ?? 'Rendimento'}</span><span class="s">{p.que} · {diaMes(p.data)}</span></span>{/if}
<b class="mono">+{rs(p.valor)}</b>

<style>
  .main { flex: 1; min-width: 0; display: flex; flex-direction: column; font-size: 14px; }
  .s { font-size: 12px; color: var(--muted); }
  b { font-size: 13.5px; font-weight: 500; white-space: nowrap; letter-spacing: -0.04em; color: var(--entra); }
</style>
