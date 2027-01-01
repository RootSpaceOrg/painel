<script lang="ts">
  // Academia · Peso, de dois jeitos. Dia: linha com uma pesagem por dia. Semana: a média de cada semana (segunda a domingo)
  // e quanto mudou de uma para a outra, com as pesagens em pontos.
  import { fit, fitUi, fitConfig, loadFit } from '../lib/fit.svelte';
  import { dayWeights, lastWeight, monday, realMaintenance, shiftDay, weekDates, weekWeights, weekday } from '../lib/fit.ts';
  import { parseDay } from '../lib/util';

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

  // linha dia a dia: o eixo é o calendário, então dia sem pesagem vira um trecho mais longo, não um ponto inventado
  const span = $derived(expanded ? 90 : 30);
  const daily = $derived(dayWeights(fit.days, fit.today, span));
  const line = $derived.by(() => {
    if (!daily.length) return null;
    const kgs = daily.map(p => p.kg), min = Math.min(...kgs), max = Math.max(...kgs), room = Math.max((max - min) * 0.12, (1 - (max - min)) / 2, 0.2);
    const lo = min - room, hi = max + room, step = [0.5, 1, 2, 5, 10].find(s => (hi - lo) / s <= 4) ?? 20;
    const at = (d: string) => Math.round((parseDay(d).getTime() - parseDay(daily[0].date).getTime()) / 864e5);
    const width = Math.max(at(daily[daily.length - 1].date), 6); // com poucos dias, a linha cresce da esquerda
    const y = (v: number) => ((hi - v) / (hi - lo)) * 100;
    const pts = daily.map(p => ({ ...p, x: 2 + (at(p.date) / width) * 96, y: y(p.kg) }));
    const ticks: { v: number; y: number }[] = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push({ v, y: y(v) });
    return {
      pts, ticks, path: pts.map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' '), goal: goal && goal > lo && goal < hi ? y(goal) : null,
      ends: [daily[0].date, shiftDay(daily[0].date, Math.round(width / 2)), shiftDay(daily[0].date, width)],
    };
  });
  const newest = $derived(daily[daily.length - 1]);
  const when = (d: string) => (d === fit.today ? 'hoje' : d === shiftDay(fit.today, -1) ? 'ontem' : `em ${dm(d)}`);

  // passar o mouse (ou tocar) mostra o dia mais perto
  let pick = $state<number | null>(null);
  const tip = $derived(pick === null ? undefined : line?.pts[pick]);
  function near(e: PointerEvent) {
    if (!line) return;
    const b = (e.currentTarget as Element).getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * 100, pts = line.pts;
    pick = pts.reduce((best, p, i) => (Math.abs(p.x - x) < Math.abs(pts[best].x - x) ? i : best), 0);
  }
</script>

{#snippet toGoal()}
  {#if goal && last}
    <div><span class="d mono">{last > goal ? kg(last - goal) : '✓'}{#if last > goal}<small> kg</small>{/if}</span><span class="sub">{last > goal ? `até ${kg(goal)}` : 'meta atingida'}</span></div>
  {/if}
{/snippet}

{#if !fit.ready}
  <div class="empty">Carregando…</div>
{:else if !cur}
  <div class="none">
    <span class="muted">Pese-se todo dia, de preferência ao acordar. A média da semana tira o sobe e desce.</span>
    <button class="primary" onclick={() => (fitUi.weight = true)}>Registrar o primeiro peso</button>
  </div>
{:else}
  <div class="wt" class:x={expanded}>
    {#if fitUi.weightBy === 'dia' && line && newest}
      <div class="top">
        <div><span class="v mono">{kg(newest.kg)}<small> kg</small></span><span class="sub">{when(newest.date)}</span></div>
        {#if newest.delta !== null}
          <div><span class="d mono" class:down={newest.delta < 0} class:up={newest.delta > 0}>{sign(newest.delta)}<small> kg</small></span><span class="sub">contra a pesagem anterior</span></div>
        {/if}
        {@render toGoal()}
      </div>

      <div class="days">
        <div class="axis mono" aria-hidden="true">{#each line.ticks as t}<span style="top:{t.y}%">{kg(t.v)}</span>{/each}</div>
        <div class="area" role="img" aria-label="Peso dia a dia, de {dm(daily[0].date)} a {dm(newest.date)}: de {kg(daily[0].kg)} para {kg(newest.kg)} quilos"
          onpointerdown={near} onpointermove={near} onpointerleave={e => { if (e.pointerType === 'mouse') pick = null; }}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {#each line.ticks as t}<line class="grid" x1="0" x2="100" y1={t.y} y2={t.y} />{/each}
            {#if line.goal !== null}<line class="goal" x1="0" x2="100" y1={line.goal} y2={line.goal} />{/if}
            <polyline points={line.path} />
          </svg>
          {#each line.pts as p (p.date)}<i class="pt" class:on={p.date === (tip ?? newest).date} style="left:{p.x}%;top:{p.y}%"></i>{/each}
          {#if tip}<span class="tip mono" style="left:{tip.x}%;transform:translateX(-{tip.x}%)">{dm(tip.date)} · {kg(tip.kg, 2)} kg</span>{/if}
        </div>
        <div class="dates" aria-hidden="true">{#each line.ends as d}<span>{dm(d)}</span>{/each}</div>
      </div>
    {:else}
      <div class="top">
        <div><span class="v mono">{kg(cur.avg)}<small> kg</small></span><span class="sub">média {isNow ? 'desta semana' : `da semana de ${dm(cur.mon)}`} · {cur.n} {cur.n === 1 ? 'pesagem' : 'pesagens'}</span></div>
        {#if cur.delta !== null}
          <div><span class="d mono" class:down={cur.delta < 0} class:up={cur.delta > 0}>{sign(cur.delta)}<small> kg</small></span><span class="sub">contra a anterior</span></div>
        {/if}
        {@render toGoal()}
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
    {/if}

    <div class="by" role="group" aria-label="Mostrar o peso por">
      <button class:on={fitUi.weightBy === 'dia'} aria-pressed={fitUi.weightBy === 'dia'} onclick={() => (fitUi.weightBy = 'dia')}>Dia</button>
      <button class:on={fitUi.weightBy === 'semana'} aria-pressed={fitUi.weightBy === 'semana'} onclick={() => (fitUi.weightBy = 'semana')}>Semana</button>
      <span class="sub">{fitUi.weightBy === 'dia' ? `até ${span} dias` : `até ${max} semanas`}</span>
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
  .v { font-size: 38px; font-weight: 300; line-height: 1; letter-spacing: -0.04em; }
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

  .days { flex: 1; min-height: 70px; display: grid; grid-template-columns: auto minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto; gap: 4px 8px; }
  .axis { position: relative; width: 34px; font-size: 10.5px; color: var(--muted); }
  .axis span { position: absolute; right: 0; transform: translateY(-50%); }
  .x .axis { width: 48px; font-size: 14px; }
  .area { position: relative; min-height: 0; }
  .area svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  .area line, .area polyline { vector-effect: non-scaling-stroke; fill: none; }
  .grid { stroke: var(--line); }
  .goal { stroke: var(--muted); stroke-dasharray: 4 4; }
  .area polyline { stroke: var(--teal); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
  .pt { position: absolute; width: 5px; height: 5px; margin: -2.5px; border-radius: 50%; background: var(--teal); pointer-events: none; }
  .pt.on { width: 9px; height: 9px; margin: -4.5px; box-shadow: 0 0 0 3px rgb(var(--accent) / 0.25); }
  .tip { position: absolute; top: -6px; padding: 2px 8px; border-radius: 8px; background: var(--sheet); border: 1px solid var(--line-strong); font-size: 11.5px; white-space: nowrap; pointer-events: none; }
  .x .tip { font-size: 15px; }
  .dates { grid-column: 2; display: flex; justify-content: space-between; font-size: 10.5px; color: var(--muted); }
  .x .dates { font-size: 14px; }
  .by { display: flex; align-items: center; gap: 4px; }
  .by button { padding: 3px 12px; border-radius: 999px; font-size: 12px; background: transparent; border-color: transparent; color: var(--muted); }
  .by button.on { background: rgb(var(--accent) / 0.18); color: var(--teal); }
  .by .sub { margin: 0 0 0 auto; }
</style>
