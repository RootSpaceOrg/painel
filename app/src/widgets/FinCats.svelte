<script lang="ts">
  // Finanças · Gastos por categoria no ciclo selecionado (grupo > categoria), comparando com o ciclo anterior.
  import { fin, loadFin, brl, cicloLabel } from '../lib/fin.svelte';
  import type { FinCatTotal } from '../lib/api';

  let { expanded = false }: { expanded?: boolean } = $props();
  $effect(() => { loadFin(); });

  const grupos = $derived.by(() => {
    const m = new Map<string, { grupo: string; total: number; anterior: number; empresa: number; cats: FinCatTotal[] }>();
    for (const c of fin.summary?.categorias ?? []) {
      const g = m.get(c.grupo) ?? { grupo: c.grupo, total: 0, anterior: 0, empresa: 0, cats: [] };
      g.total += c.total; g.anterior += c.anterior; g.empresa += c.empresa; g.cats.push(c);
      m.set(c.grupo, g);
    }
    return [...m.values()].filter(g => g.total > 0 || expanded).sort((a, b) => b.total - a.total);
  });
  const max = $derived(Math.max(1, ...grupos.map(g => g.total)));
  let open = $state<string | null>(null);
  const delta = (t: number, a: number) => (a > 0 ? Math.round(((t - a) / a) * 100) : null);
</script>

{#if fin.summary}
  <div class="cats" class:x={expanded}>
    {#if !grupos.length}
      <div class="none faint">Sem gastos em {cicloLabel(fin.summary.ciclo)}.</div>
    {:else}
      <div class="head faint">{cicloLabel(fin.summary.ciclo)}{#if fin.summary.anterior} · vs {cicloLabel(fin.summary.anterior)}{/if}</div>
      <ul class="scroll">
        {#each grupos as g (g.grupo)}
          {@const d = delta(g.total, g.anterior)}
          <li>
            <button class="g" onclick={() => (open = open === g.grupo ? null : g.grupo)} aria-expanded={expanded || open === g.grupo}>
              <span class="row top">
                <span class="nm grow ellipsis">{g.grupo}</span>
                {#if d !== null}<span class="d mono" class:up={d > 0}>{d > 0 ? '+' : ''}{d}%</span>{/if}
                <span class="v mono">{brl(g.total)}</span>
              </span>
              <span class="bar"><i style="width:{(g.total / max) * 100}%"></i>{#if g.empresa > 0}<i class="emp" style="width:{(g.empresa / max) * 100}%"></i>{/if}</span>
            </button>
            {#if (expanded || open === g.grupo) && g.cats.some(c => c.nome)}
              <ul class="sub">
                {#each g.cats.filter(c => c.total > 0) as c}
                  <li class="row"><span class="grow ellipsis">{c.nome}</span>{#if c.empresa > 0}<span class="emp-t mono" title="Empresa">{brl(c.empresa)}</span>{/if}<span class="mono">{brl(c.total)}</span></li>
                {/each}
              </ul>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </div>
{/if}

<style>
  .cats { height: 100%; display: flex; flex-direction: column; gap: 6px; min-height: 0; }
  .head { font-size: 11.5px; }
  .none { height: 100%; display: grid; place-items: center; font-size: 13px; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
  .g { width: 100%; display: flex; flex-direction: column; gap: 5px; padding: 6px 8px; text-align: left; background: transparent; border-color: transparent; }
  .g:hover { background: rgba(190, 240, 225, 0.05); }
  .top { gap: 8px; }
  .nm { font-size: 13.5px; }
  .x .nm { font-size: 15px; }
  .v { font-size: 13px; }
  .d { font-size: 11px; color: var(--moss); }
  .d.up { color: var(--blossom); }
  .bar { position: relative; height: 4px; border-radius: 2px; background: rgba(190, 240, 225, 0.06); display: block; overflow: hidden; }
  .bar i { position: absolute; left: 0; top: 0; bottom: 0; background: var(--teal); border-radius: 2px; }
  .bar i.emp { background: var(--amber); }
  .sub { padding: 0 8px 6px 18px; gap: 2px; font-size: 12.5px; color: var(--muted); }
  .sub li { gap: 10px; }
  .emp-t { color: var(--amber); font-size: 11px; }
</style>
