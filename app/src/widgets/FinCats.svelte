<script lang="ts">
  // Finanças · Gastos por categoria no ciclo (grupo > categoria). Tocar no grupo abre as categorias.
  import { fin, loadFin, brl, cicloLabel } from '../lib/fin.svelte';
  import type { FinCatTotal } from '../lib/api';

  let { expanded = false }: { expanded?: boolean } = $props();
  $effect(() => { loadFin(); });

  type Grupo = { grupo: string; total: number; anterior: number; empresa: number; cats: FinCatTotal[] };
  const grupos = $derived.by(() => {
    const m = new Map<string, Grupo>();
    for (const c of fin.summary?.categorias ?? []) {
      const g = m.get(c.grupo) ?? { grupo: c.grupo, total: 0, anterior: 0, empresa: 0, cats: [] };
      g.total += c.total; g.anterior += c.anterior; g.empresa += c.empresa;
      if (c.total > 0) g.cats.push(c);
      m.set(c.grupo, g);
    }
    return [...m.values()].filter(g => g.total > 0).sort((a, b) => b.total - a.total);
  });
  const soma = $derived(grupos.reduce((a, g) => a + g.total, 0));
  const max = $derived(Math.max(1, ...grupos.map(g => g.total)));
  let open = $state<string | null>(null);
  // comparação só quando o ciclo anterior tem dado de verdade no grupo
  const delta = (g: Grupo) => (g.anterior > 0 ? Math.round(((g.total - g.anterior) / g.anterior) * 100) : null);
</script>

{#if fin.summary}
  {#if !grupos.length}
    <div class="none faint">Sem gastos em {cicloLabel(fin.summary.ciclo)}.</div>
  {:else}
    <ul class="cats scroll" class:x={expanded}>
      {#each grupos as g (g.grupo)}
        {@const d = delta(g)}
        {@const aberto = expanded || open === g.grupo}
        <li>
          <button class="g" onclick={() => (open = open === g.grupo ? null : g.grupo)} aria-expanded={aberto}>
            <span class="nm ellipsis">{g.grupo}</span>
            <span class="pct faint mono">{Math.round((g.total / soma) * 100)}%</span>
            {#if d !== null && Math.abs(d) >= 5}<span class="d mono" class:up={d > 0}>{d > 0 ? '▲' : '▼'}{Math.abs(d)}%</span>{/if}
            <span class="v mono">{brl(g.total)}</span>
            <span class="bar"><i style="width:{(g.total / max) * 100}%"></i>{#if g.empresa > 0}<i class="emp" style="width:{(g.empresa / max) * 100}%"></i>{/if}</span>
          </button>
          {#if aberto && g.cats.length > 1}
            <ul class="sub">
              {#each g.cats as c}
                <li><span class="grow ellipsis">{c.nome}</span><span class="mono">{brl(c.total)}</span></li>
              {/each}
            </ul>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
{/if}

<style>
  .cats { height: 100%; list-style: none; margin: 0 -6px; padding: 0; display: flex; flex-direction: column; gap: 2px; }
  .none { height: 100%; display: grid; place-items: center; font-size: 13px; }
  .g {
    width: 100%; display: grid; grid-template-columns: 1fr auto auto auto; align-items: baseline; column-gap: 10px; row-gap: 5px;
    padding: 6px; text-align: left; background: transparent; border-color: transparent; border-radius: 8px;
  }
  .g:hover { background: rgba(190, 240, 225, 0.05); }
  .nm { font-size: 13.5px; }
  .x .nm { font-size: 15px; }
  .pct { font-size: 11px; }
  .v { font-size: 13px; min-width: 88px; text-align: right; }
  .d { font-size: 10.5px; color: var(--moss); }
  .d.up { color: var(--blossom); }
  .bar { grid-column: 1 / -1; position: relative; height: 3px; border-radius: 2px; background: rgba(190, 240, 225, 0.06); overflow: hidden; }
  .bar i { position: absolute; left: 0; top: 0; bottom: 0; background: var(--teal); border-radius: 2px; }
  .bar i.emp { background: var(--amber); }
  .sub { list-style: none; margin: 0; padding: 2px 6px 8px 16px; display: flex; flex-direction: column; gap: 3px; font-size: 12.5px; color: var(--muted); }
  .sub li { display: flex; gap: 10px; }
  .sub .mono { font-size: 12px; }
</style>
