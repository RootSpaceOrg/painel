<script lang="ts">
  // Um investimento em uma linha: ícone, nome, o que é, quanto vale e quanto ganhou ou perdeu. Tocar abre a janela dele.
  import TxIcon from './TxIcon.svelte';
  import { din, rs, sinal } from '../lib/financas.svelte';
  import { ganho, porcento, ticker, type Ativo } from '../lib/financas.ts';
  let { a, sub = '', mostraGanho = true }: { a: Ativo; sub?: string; mostraGanho?: boolean } = $props();
  const g = $derived(mostraGanho ? ganho(a) : null);
</script>

<button class="t" onclick={() => (din.ativo = a.id)}>
  <TxIcon icone={a.icone} ativo={a.tipo} />
  <span class="main"><span class="quebra">{ticker(a.codigo) ?? a.nome}</span><span class="sub quebra">{sub || `${ticker(a.codigo) && a.nome !== a.codigo ? a.nome : a.tipo_nome} · ${porcento(a.pct)}`}</span></span>
  <span class="v"><b class="mono">{rs(a.saldo)}</b>{#if g && Math.abs(g.v) >= 0.005}<span class="g mono" class:in={g.v > 0} class:out={g.v < 0}>{sinal(g.v)}</span>{/if}</span>
</button>

<style>
  .t { width: 100%; min-height: 44px; display: flex; align-items: center; gap: 10px; padding: 5px 0; border: 0; border-radius: 8px; background: none; color: inherit; text-align: left; }
  :global(.dentro) .t { --ic: 38px; --ic-r: 50%; gap: 12px; }
  .main { flex: 1; min-width: 0; display: flex; flex-direction: column; font-size: 14px; }
  .sub { font-size: 12px; color: var(--muted); }
  .v { flex: none; display: flex; flex-direction: column; align-items: flex-end; white-space: nowrap; }
  b { font-size: 13.5px; font-weight: 500; letter-spacing: -0.04em; }
  .g { font-size: 12px; letter-spacing: -0.04em; }
  .in { color: var(--entra); }
  .out { color: var(--sai); }
</style>
