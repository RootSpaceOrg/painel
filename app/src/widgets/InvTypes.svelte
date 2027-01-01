<script lang="ts">
  // Investimentos · Por tipo: como o total se divide.
  import { getContext } from 'svelte';
  import Rosca from '../components/Rosca.svelte';
  import FinGate from '../components/FinGate.svelte';
  import { din, rs } from '../lib/financas.svelte';
  let { expanded = false }: { expanded?: boolean } = $props();
  const inv = $derived(din.vista?.investido);
  const dentro = getContext('dentro') === true;
  const tom = (i: number, n: number) => `color-mix(in srgb, var(--teal) ${Math.round(100 - (i * 74) / Math.max(1, n - 1))}%, #26262b)`; // do mais claro ao mais escuro, na cor do tema
  const pct = (v: number) => `${((v / inv!.total) * 100).toLocaleString('pt-BR', { maximumFractionDigits: v / inv!.total < 0.1 ? 1 : 0 })}%`;
</script>

<FinGate vazio={inv?.ativos.length ? '' : 'Nenhum investimento ainda.'}>
  {#if inv}
    {#if dentro}<Rosca quantas={9} partes={inv.tipos.map((t, i) => ({ nome: t.nome, v: t.total, cor: tom(i, inv.tipos.length), sub: rs(t.total) }))} />
    {:else}<ul class:x={expanded}>
      {#each inv.tipos as t (t.tipo)}
        <li><span class="quebra">{t.nome}</span><span class="p mono">{pct(t.total)}</span><b class="mono">{rs(t.total)}</b><span class="bar"><i style="width:{(t.total / inv.tipos[0].total) * 100}%"></i></span></li>
      {/each}
    </ul>{/if}
  {/if}
</FinGate>

<style>
  ul { height: 100%; list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 12px; overflow-y: auto; }
  li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: baseline; gap: 5px 10px; font-size: 13.5px; }
  .x li { font-size: 15px; }
  .p { font-size: 12px; color: var(--muted); }
  b { font-weight: 500; white-space: nowrap; letter-spacing: -0.03em; }
  .bar { grid-column: 1 / -1; height: 6px; border-radius: 3px; background: rgb(var(--tint) / 0.08); overflow: hidden; }
  .bar i { display: block; height: 100%; border-radius: 3px; background: var(--teal); }
</style>
