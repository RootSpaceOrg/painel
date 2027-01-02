<script lang="ts">
  // Academia · Peso: a média de cada semana (segunda a domingo) e quanto mudou de uma para a outra. As pesagens são os pontos.
  import { fit, fitUi, fitConfig, loadFit } from '../lib/fit.svelte';
  import { lastWeight, monday, realMaintenance, shiftDay, weekDates, weekWeights, weekday } from '../lib/fit.ts';

  let { expanded = false }: { expanded?: boolean } = $props();
  $effect(() => { loadFit(); });

  const all = $derived(weekWeights(fit.days));
  const cur = $derived(all[all.length - 1]);
  const isNow = $derived(cur?.mon === monday(fit.today));
  const last = $derived(lastWeight(fit.days, fit.today));
  const goal = $derived(fitConfig().targetWeight);
  const real = $derived(realMaintenance(fit.days, fit.today));
  const total = $derived(all.length > 1 ? cur.avg - all[0].avg : null);
  const kg = (v: number, d = 1) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const sign = (v: number) => `${v > 0.004 ? '+' : v < -0.004 ? '−' : ''}${kg(Math.abs(v), 2)}`;
  const dm = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;

  // eixo do tempo em semanas inteiras, da primeira visível até a mais nova
  const max = $derived(expanded ? 14 : 6);
  const weeks = $derived.by(() => {
    if (!cur) return [];
    const by = new Map(all.map(w => [w.mon, w]));
    const first = all[0].mon, out: string[] = [];
    for (let m = cur.mon; out.length < max && (m >= first || out.length < 3); m = shiftDay(m, -7)) out.unshift(m);
    return out.map(mon => ({ mon, w: by.get(mon), dots: weekDates(mon).flatMap(d => (fit.days[d]?.weight != null ? [{ i: weekday(d), kg: fit.days[d].weight! }] : [])) }));
  });
  const ys = $derived(weeks.flatMap(w => w.dots.map(d => d.kg)));
  const lo = $derived(Math.min(...ys) - 0.4), hi = $derived(Math.max(...ys) + 0.4);
  const y = (v: number) => ((hi - v) / (hi - lo)) * 100;
</script>

{#if !fit.ready}
  <div class="empty">Carregando…</div>
{:else if !cur}
  <div class="none">
    <span class="muted">Pese-se todo dia, de preferência ao acordar. A média da semana tira o sobe e desce.</span>
    <button class="primary" onclick={() => (fitUi.weight = true)}>Registrar o primeiro peso</button>
  </div>
{:else}
  <div class="wt" class:x={expanded}>
    <div class="top">
      <div><span class="v mono">{kg(cur.avg)}<small> kg</small></span><span class="sub">média {isNow ? 'desta semana' : `da semana de ${dm(cur.mon)}`} · {cur.n} {cur.n === 1 ? 'pesagem' : 'pesagens'}</span></div>
      {#if cur.delta !== null}
        <div><span class="d mono" class:down={cur.delta < 0} class:up={cur.delta > 0}>{sign(cur.delta)}<small> kg</small></span><span class="sub">contra a anterior</span></div>
      {/if}
      {#if goal && last}
        <div><span class="d mono">{last > goal ? kg(last - goal) : '✓'}{#if last > goal}<small> kg</small>{/if}</span><span class="sub">{last > goal ? `até ${kg(goal)}` : 'meta atingida'}</span></div>
      {/if}
    </div>

    <div class="chart">
      {#each weeks as k}
        <div class="week" title="Semana de {dm(k.mon)}">
          <div class="plot">
            {#each k.dots as p}<i class="dot" style="left:{((p.i + 0.5) / 7) * 100}%;top:{y(p.kg)}%"></i>{/each}
            {#if k.w}
              <i class="avg" class:up={(k.w.delta ?? 0) > 0} style="top:{y(k.w.avg)}%"></i>
              <span class="al mono" style="top:{y(k.w.avg)}%">{kg(k.w.avg)}</span>
            {/if}
          </div>
          <span class="wd mono" class:down={(k.w?.delta ?? 0) < 0} class:up={(k.w?.delta ?? 0) > 0}>{k.w?.delta != null ? sign(k.w.delta) : k.w ? '' : '–'}</span>
          <span class="wl">{dm(k.mon)}</span>
        </div>
      {/each}
    </div>
    {#if expanded}
      <p class="muted foot">
        {#if total !== null}Desde o começo: {sign(total)} kg. {/if}
        {#if real}Pelo que você comeu e pelo peso das últimas {real.weeks} semanas, seu gasto real é de cerca de {real.kcal.toLocaleString('pt-BR')} kcal por dia.
        {:else}Com 2 semanas fechadas (3 pesagens e 5 dias de refeições em cada), aparece aqui o seu gasto real.{/if}
      </p>
    {/if}
  </div>
{/if}

<style>
  .none { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; text-align: center; font-size: 13px; }
  .wt { height: 100%; display: flex; flex-direction: column; gap: 10px; min-height: 0; }
  .top { display: flex; align-items: flex-end; gap: 8px 18px; flex-wrap: wrap; }
  .top > div { display: flex; flex-direction: column; }
  .v { font-size: 38px; font-weight: 600; font-variant-numeric: normal; line-height: 1; letter-spacing: -0.04em; }
  .x .v { font-size: 68px; }
  small { margin-left: 4px; font-size: 13px; color: var(--muted); }
  .d { font-size: 20px; line-height: 1.2; letter-spacing: -0.03em; }
  .x .d { font-size: 32px; }
  .sub { font-size: 11px; color: var(--muted); margin-top: 3px; }
  .down { color: var(--teal); }
  .up { color: var(--amber); }
  .chart { flex: 1; min-height: 90px; display: flex; gap: 4px; }
  .week { flex: 1; display: flex; flex-direction: column; align-items: center; min-width: 0; border-radius: 10px; background: rgb(var(--tint) / 0.045); padding: 16px 3px 5px; }
  .week:last-child { background: rgb(var(--accent) / 0.11); }
  .plot { position: relative; flex: 1; width: 100%; min-height: 0; }
  .plot i { position: absolute; }
  .dot { width: 5px; height: 5px; margin: -2.5px; border-radius: 50%; background: var(--text); opacity: 0.45; }
  .avg { left: 4%; right: 4%; height: 4px; margin-top: -2px; border-radius: 2px; background: var(--teal); }
  .avg.up { background: var(--amber); }
  .al { position: absolute; left: 0; right: 0; text-align: center; transform: translateY(-19px); font-size: 11px; font-weight: 600; text-shadow: 0 1px 4px var(--ink), 0 0 2px var(--ink); }
  .wd { font-size: 10.5px; height: 15px; letter-spacing: -0.05em; }
  .wl { font-size: 10.5px; color: var(--muted); }
  .foot { margin: 0; font-size: 14px; }
</style>
