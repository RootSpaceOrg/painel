<script lang="ts">
  // Investimentos · Por categoria: como o total se divide. Tocar na categoria mostra os investimentos dela.
  import { getContext } from 'svelte';
  import FinGate from '../components/FinGate.svelte';
  import InvRow from '../components/InvRow.svelte';
  import Rosca from '../components/Rosca.svelte';
  import TxIcon from '../components/TxIcon.svelte';
  import { din, rs } from '../lib/financas.svelte';
  import { corDoTipo, porcento } from '../lib/financas.ts';
  let { expanded = false }: { expanded?: boolean } = $props();
  const inv = $derived(din.vista?.investido), dentro = getContext('dentro') === true;
  let aberta = $state<string | null>(null);
  const pct = (v: number) => porcento((v / inv!.total) * 100, v / inv!.total < 0.1 ? 1 : 0);
</script>

<FinGate vazio={inv?.ativos.length ? '' : 'Nenhum investimento ainda.'}>
  {#if inv}
    <div class="w">
      {#if dentro && inv.tipos.length > 1}<Rosca quantas={9} partes={inv.tipos.map(t => ({ nome: t.nome, v: t.total, cor: corDoTipo(t.tipo) }))} />{/if}
      <ul class:x={expanded}>
        {#each inv.tipos as t (t.tipo)}
          <li><button class="g" aria-expanded={aberta === t.tipo} onclick={() => (aberta = aberta === t.tipo ? null : t.tipo)}>
              <TxIcon ativo={t.tipo} />
              <span class="nm"><span class="quebra">{t.nome}</span><span class="s">{dentro ? '' : `${pct(t.total)} · `}{t.quantos === 1 ? '1 investimento' : `${t.quantos} investimentos`}</span></span>
              <b class="mono">{rs(t.total)}</b><span class="seta" class:vira={aberta === t.tipo} aria-hidden="true">›</span>
              {#if !dentro}<span class="bar"><i style="width:{(t.total / inv.tipos[0].total) * 100}%;background:{corDoTipo(t.tipo)}"></i></span>{/if}
            </button>
            {#if aberta === t.tipo}<div class="ms">{#each inv.ativos.filter(a => a.tipo === t.tipo) as a (a.id)}<InvRow {a} />{/each}</div>{/if}</li>
        {/each}
      </ul>
    </div>
  {/if}
</FinGate>

<style>
  .w { height: 100%; display: flex; flex-direction: column; gap: 12px; min-height: 0; overflow-y: auto; }
  .w > * { flex: none; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
  .g { width: 100%; display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto; align-items: center; gap: 5px 10px; padding: 0; border: 0; border-radius: 8px; background: none; color: inherit; font-size: 13.5px; text-align: left; }
  :global(.dentro) .g { --ic: 38px; --ic-r: 50%; min-height: 44px; column-gap: 12px; font-size: 14.5px; }
  .x .g { font-size: 15px; }
  .nm { min-width: 0; display: flex; flex-direction: column; }
  .nm .quebra { hyphens: auto; }
  .s { font-size: 12px; color: var(--muted); }
  b { font-weight: 500; white-space: nowrap; letter-spacing: -0.04em; }
  .seta { width: 8px; font-size: 16px; line-height: 1; text-align: center; color: var(--muted); transition: transform 0.15s; }
  .vira { transform: rotate(90deg); }
  .bar { grid-column: 1 / -1; height: 6px; border-radius: 3px; background: rgb(var(--tint) / 0.08); overflow: hidden; }
  .bar i { display: block; height: 100%; border-radius: 3px; }
  .ms { margin: 8px 0 4px; padding: 4px 10px; border-radius: 12px; background: rgb(var(--tint) / 0.06); }
</style>
