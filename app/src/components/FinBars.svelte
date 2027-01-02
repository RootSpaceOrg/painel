<script lang="ts">
  // Gastos por categoria, no modo escolhido: barras no computador, rosca e lista no app do celular. Tocar na categoria abre as transações que somam o número dela.
  import { getContext } from 'svelte';
  import Rosca from './Rosca.svelte';
  import TxIcon from './TxIcon.svelte';
  import TxLine from './TxLine.svelte';
  import { din, rs } from '../lib/financas.svelte';
  import { contado, corDe, daCategoria, noModo, type Modo, type Movimento } from '../lib/financas.ts';
  let { gs, modo, expanded = false, quantas = 7, ms = [] }: { gs: { id: string; nome: string; total: number; outros: number; anterior?: number; outros_antes?: number }[]; modo: Modo; expanded?: boolean; quantas?: number; ms?: Movimento[] } = $props();

  const todas = $derived(gs.map(g => ({ id: g.id, nome: g.nome, v: noModo(g, modo), antes: noModo({ total: g.anterior ?? 0, outros: g.outros_antes ?? 0 }, modo) })).filter(g => g.v > 0).sort((a, b) => b.v - a.v));
  const max = $derived(Math.max(1, ...todas.map(g => g.v)));
  let tudo = $state(false); // mostra também as categorias menores
  const lista = $derived(expanded || tudo ? todas : todas.slice(0, quantas));
  const resto = $derived(todas.slice(lista.length).reduce((a, g) => a + g.v, 0));
  // comparação só quando o mês passado tem o que comparar
  const delta = (g: { v: number; antes: number }) => (g.antes > 20 ? Math.round((g.v / g.antes - 1) * 100) : 0);
  const muda = (g: { v: number; antes: number }) => Math.abs(delta(g)) >= 10;
  let aberta = $state<string | null>(null);
  const dentro = getContext('dentro') === true, soma = $derived(todas.reduce((a, g) => a + g.v, 0) || 1);
  const fracao = (v: number) => ((v / soma) * 100 < 1 ? 'menos de 1%' : `${Math.round((v / soma) * 100)}%`);
</script>

{#snippet seta(g: (typeof todas)[number])}{delta(g) > 0 ? '▲' : '▼'} {Math.min(999, Math.abs(delta(g)))}%{/snippet}
{#snippet linha(g: (typeof todas)[number])}
  <TxIcon categoria={g.id} />
  <span class="nm"><span class="quebra" class:muted={!g.id}>{g.nome}</span>{#if dentro}<span class="s">{fracao(g.v)}{#if muda(g)}{' · '}{@render seta(g)}{/if}</span>{/if}</span>
  <span class="d">{#if muda(g) && !dentro}{@render seta(g)}{/if}</span>
  <b class="mono">{rs(g.v)}</b>
  {#if ms.length}<span class="seta" class:vira={aberta === g.id} aria-hidden="true">›</span>{/if}
  {#if !dentro}<span class="bar"><i style="width:{(g.v / max) * 100}%;background:{corDe(g.id)}"></i></span>{/if}
{/snippet}

{#if dentro && todas.length > 1}<Rosca partes={todas.map(g => ({ nome: g.nome, v: g.v, cor: corDe(g.id) }))} />{/if}
<ul class:x={expanded}>
  {#each lista as g (g.id)}
    <li>{#if ms.length}<button class="g" aria-expanded={aberta === g.id} onclick={() => (aberta = aberta === g.id ? null : g.id)}>{@render linha(g)}</button>
      {#if aberta === g.id}{@const dela = daCategoria(ms, g.id, modo)}
        <div class="ms">{#each dela as m (m.id)}<button class="t" onclick={() => (din.aberta = m.id)}><TxLine {m} {modo} data /></button>{/each}
          <span class="s">{dela.length === 1 ? '1 transação' : `${dela.length} transações`}, {rs(dela.reduce((a, m) => a + contado(m, modo), 0))}</span></div>{/if}
    {:else}<div class="g">{@render linha(g)}</div>{/if}</li>
  {/each}
</ul>
{#if resto > 0}{#if ms.length}<button class="mais" onclick={() => (tudo = true)}>Ver mais {todas.length - lista.length}, {rs(resto)}</button>{:else}<span class="s">e mais {rs(resto)} em outras {todas.length - lista.length}</span>{/if}{/if}
{#if expanded && lista.some(muda)}<span class="s">▲ e ▼ comparam com o mesmo período do mês anterior.</span>{/if}

<style>
  ul { flex: none; list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
  .g { width: 100%; display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto auto; align-items: center; gap: 5px 9px; padding: 0; border: 0; border-radius: 8px; background: none; color: inherit; font-size: 13.5px; text-align: left; }
  .nm { min-width: 0; display: flex; flex-direction: column; }
  .nm .quebra { hyphens: auto; }
  :global(.dentro) .g { min-height: 44px; column-gap: 12px; font-size: 14.5px; }
  .x .g { font-size: 15px; }
  .seta { width: 8px; font-size: 16px; line-height: 1; text-align: center; color: var(--muted); transition: transform 0.15s; }
  .vira { transform: rotate(90deg); }
  .mais { align-self: flex-start; min-height: 32px; padding: 4px 10px; border: 0; border-radius: 10px; background: rgb(var(--tint) / 0.07); color: var(--muted); font-size: 12px; }
  .d { font-size: 11px; color: var(--muted); white-space: nowrap; }
  b { font-weight: 500; white-space: nowrap; letter-spacing: -0.03em; }
  .bar { grid-column: 1 / -1; height: 6px; border-radius: 3px; background: rgb(var(--tint) / 0.08); overflow: hidden; }
  .bar i { display: block; height: 100%; border-radius: 3px; }
  .s { font-size: 12px; color: var(--muted); }
  .ms { margin: 8px 0 4px; padding: 4px 10px; border-radius: 12px; background: rgb(var(--tint) / 0.06); }
  .t { width: 100%; min-height: 44px; display: flex; align-items: center; gap: 10px; padding: 6px 0; border: 0; border-radius: 8px; background: none; color: inherit; text-align: left; }
</style>
