<script lang="ts">
  // Investimentos · Carteira: cada investimento, com quanto rendeu e quando vence, se o banco informar.
  import FinGate from '../components/FinGate.svelte';
  import { din, rs } from '../lib/financas.svelte';
  import type { Ativo } from '../lib/financas.ts';
  let { expanded = false }: { expanded?: boolean } = $props();
  const inv = $derived(din.vista?.investido);
  const lista = $derived(inv ? (expanded ? inv.ativos : inv.ativos.slice(0, 6)) : []);
  const data = (d: string) => d.split('-').reverse().join('/');
  const legenda = (a: Ativo) => [a.codigo && a.codigo !== a.nome ? a.codigo : a.tipo_nome, a.taxa, a.vencimento ? `vence ${data(a.vencimento)}` : '', expanded && a.emissor ? a.emissor : ''].filter(Boolean).join(' · ');
</script>

<FinGate vazio={inv?.ativos.length ? '' : 'Nenhum investimento ainda.'}>
  {#if inv}
    <ul>
      {#each lista as a (a.id)}
        <li><span class="ellipsis">{a.nome}</span><b class="mono">{rs(a.saldo)}</b><span class="c">{legenda(a)}</span>{#if a.rendeu !== null}<span class="c mono r" class:neg={a.rendeu < 0}>{a.rendeu < 0 ? '−' : '+'} {rs(Math.abs(a.rendeu))}</span>{/if}</li>
      {/each}
    </ul>
    {#if inv.ativos.length > lista.length}<span class="c">{inv.ativos.length} no total. Toque no título para ver todos.</span>{/if}
  {/if}
</FinGate>

<style>
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 14px; }
  li { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: baseline; gap: 2px 12px; font-size: 14px; }
  b { font-weight: 500; white-space: nowrap; letter-spacing: -0.03em; }
  .c { font-size: 12px; color: var(--muted); }
  .r { text-align: right; white-space: nowrap; }
  .neg { color: var(--amber); }
</style>
