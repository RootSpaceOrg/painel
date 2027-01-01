<script lang="ts">
  // Academia · Hoje: quanto falta de calorias (o anel mostra de onde vieram) e de cada macro, na meta deste dia.
  import { fit, fitUi, fitDay, setFitDay, loadFit, fitPlan } from '../lib/fit.svelte';
  import { dayTotals, shiftDay, weekday } from '../lib/fit.ts';
  import { parseDay, dayHeading, fmtWeekday } from '../lib/util';
  import Ring from '../components/Ring.svelte';
  import Icon from '../components/Icon.svelte';

  let { expanded = false, compact = false }: { expanded?: boolean; compact?: boolean } = $props();
  $effect(() => { loadFit(); });

  const d = $derived(fitDay());
  const plan = $derived(fitPlan(d));
  const goal = $derived(plan.days[weekday(d)]);
  const tot = $derived(dayTotals(fit.days[d]));
  const weight = $derived(fit.days[d]?.weight ?? null);
  const left = $derived(goal.kcal - tot.kcal);
  const extra = $derived(goal.kcal - plan.base.kcal);
  const n = (v: number) => Math.round(v).toLocaleString('pt-BR');
  const kg = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
  // as fatias dividem as calorias comidas na proporção de cada macro
  const parts = $derived.by(() => {
    const m = [{ v: tot.c * 4, color: 'var(--carb)' }, { v: tot.p * 4, color: 'var(--prot)' }, { v: tot.f * 9, color: 'var(--fat)' }];
    const sum = m.reduce((a, x) => a + x.v, 0);
    return sum ? m.map(x => ({ value: (x.v / sum) * tot.kcal, color: x.color })) : [{ value: tot.kcal, color: 'var(--teal)' }];
  });
</script>

{#snippet macro(label: string, v: number, g: number, color: string)}
  <div class="mac" style="--c:{color}">
    <span class="ml">{label}</span>
    <span class="mv mono">{n(Math.abs(g - v))}<small> g</small></span>
    <span class="ms">{v > g + 0.5 ? 'a mais' : 'faltam'}</span>
    <div class="bar" role="img" aria-label="{label}: {n(v)} de {n(g)} gramas"><i style="width:{g ? Math.min(100, (v / g) * 100) : 0}%"></i></div>
    <span class="mg mono">{n(v)} / {n(g)}</span>
  </div>
{/snippet}

{#if !fit.ready}
  <div class="empty">Carregando…</div>
{:else}
  <div class="today" class:x={expanded} class:c={compact && !expanded}>
    <div class="nav">
      <button class="ghost icon" aria-label="Dia anterior" onclick={() => setFitDay(shiftDay(d, -1))}>‹</button>
      <span class="dh">{dayHeading(parseDay(d))}</span>
      <button class="ghost icon" aria-label="Próximo dia" disabled={d >= fit.today} onclick={() => setFitDay(shiftDay(d, 1))}>›</button>
    </div>

    <Ring {parts} goal={goal.kcal} size={expanded ? (compact ? 240 : 300) : compact ? 156 : 204} stroke={expanded ? 24 : compact ? 13 : 18}>
      <span class="bl">{left >= 0 ? 'faltam' : 'passou'}</span>
      <span class="bn mono" class:over={left < 0}>{n(Math.abs(left))}</span>
      <span class="bs">{n(tot.kcal)} de {n(goal.kcal)} kcal</span>
    </Ring>
    {#if !fit.linked}
      <span class="ex" style="display:block">Para ver aqui o que o Claude gravar: ⚙ → Academia</span>
    {:else if Math.abs(extra) > 1}
      <span class="ex" style="display:block">{fmtWeekday.format(parseDay(d)).replace('-feira', '')} tem {n(Math.abs(extra))} kcal {extra > 0 ? 'a mais' : 'a menos'} que a média da semana</span>
    {/if}

    <div class="macs">
      {@render macro('Proteína', tot.p, goal.p, 'var(--prot)')}
      {@render macro('Carbo', tot.c, goal.c, 'var(--carb)')}
      {@render macro('Gordura', tot.f, goal.f, 'var(--fat)')}
    </div>

    <div class="acts">
      <button class="primary act" onclick={() => (fitUi.log = { mealId: null })}><Icon name="plus" /> Lançar refeição</button>
      <button class="act" onclick={() => (fitUi.weight = true)}>
        <span class="sc">⚖</span>
        {#if weight !== null}<span><b class="mono">{kg(weight)} kg</b> <span class="ok">✓</span></span>{:else}Registrar peso{/if}
      </button>
    </div>
  </div>
{/if}

<style>
  .today { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: space-between; gap: 10px; min-height: 0; }
  .nav { display: flex; align-items: center; gap: 14px; }
  .dh { min-width: 150px; text-align: center; font-size: 15px; }
  .dh::first-letter { text-transform: uppercase; }
  .bl { font-size: 13px; color: var(--muted); }
  .bn { font-size: 50px; font-weight: 600; font-variant-numeric: normal; line-height: 1.05; letter-spacing: -0.03em; }
  .x .bn { font-size: 76px; }
  .bn.over { color: var(--amber); }
  .bs { font-size: 12px; color: var(--muted); margin-top: 2px; }
  .x .bs { font-size: 14px; }
  .ex { text-align: center; font-size: 12px; color: var(--muted); }
  .ex::first-letter { text-transform: uppercase; }
  .macs { width: 100%; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .x .macs { max-width: 720px; gap: 16px; }
  .mac { display: grid; grid-template-columns: auto 1fr; align-items: baseline; column-gap: 5px; padding: 10px 11px; border-radius: 14px;
    background: linear-gradient(160deg, color-mix(in srgb, var(--c) 24%, transparent), color-mix(in srgb, var(--c) 8%, transparent)); border: 1px solid color-mix(in srgb, var(--c) 32%, transparent); }
  .ml { grid-column: 1 / -1; font-size: 12px; font-weight: 600; color: var(--c); }
  .mv { font-size: 25px; font-weight: 400; line-height: 1.25; letter-spacing: -0.03em; }
  .x .mv { font-size: 38px; }
  .mv small { margin-left: 3px; font-size: 12px; color: var(--muted); }
  .ms { font-size: 11px; color: var(--muted); }
  .bar { grid-column: 1 / -1; height: 7px; border-radius: 4px; background: rgba(0, 0, 0, 0.32); overflow: hidden; margin: 4px 0; }
  .bar i { display: block; height: 100%; border-radius: 4px; background: var(--c); transition: width 0.6s cubic-bezier(0.3, 0.7, 0.2, 1); }
  .mg { grid-column: 1 / -1; font-size: 11px; color: var(--muted); }
  /* celular: número menor e 'faltam' na linha de baixo, para os três caberem mesmo com a letra do Android aumentada */
  .c :global(.ring) { font-size: 15px; width: 10.4em !important; height: 10.4em !important; }
  .c .bn { font-size: 32px; }
  .c .bl, .c .bs { font-size: 11px; }
  .c .macs { gap: 6px; }
  .c .mac { grid-template-columns: minmax(0, 1fr); padding: 9px 9px; }
  .c .mac > span { white-space: nowrap; letter-spacing: -0.02em; }
  .c .mac > .mg { letter-spacing: -0.03em; word-spacing: -0.08em; }
  .c .mv { font-size: 20px; }
  .acts { width: 100%; display: grid; grid-template-columns: 1.3fr 1fr; gap: 8px; }
  .act { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 12px 8px; font-size: 14px; border-radius: var(--act, 14px); }
  .act :global(svg) { width: 18px; height: 18px; }
  .sc { font-size: 17px; }
  .ok { color: var(--leaf); }
</style>
