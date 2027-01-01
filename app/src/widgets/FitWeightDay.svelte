<script lang="ts">
  // Academia · Peso por dia: uma linha com as pesagens, preenchida embaixo. O eixo é o calendário: dia sem pesagem
  // vira um trecho mais longo, não um ponto inventado.
  import { fit, fitUi, fitConfig, loadFit } from '../lib/fit.svelte';
  import { dayWeights, shiftDay, weightScale } from '../lib/fit.ts';
  import { parseDay } from '../lib/util';

  let { expanded = false }: { expanded?: boolean } = $props();
  $effect(() => { loadFit(); });

  const daily = $derived(dayWeights(fit.days, fit.today, expanded ? 90 : 30));
  const first = $derived(daily[0]), last = $derived(daily[daily.length - 1]);
  const goal = $derived(fitConfig().targetWeight);
  const kg = (v: number, d = 1) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: 2 });
  const sign = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${kg(Math.abs(v))}`;
  const dm = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
  const when = (d: string) => (d === fit.today ? 'hoje' : d === shiftDay(fit.today, -1) ? 'ontem' : `em ${dm(d)}`);

  const line = $derived.by(() => {
    const { y, ticks } = weightScale(daily.map(p => p.kg));
    const at = (d: string) => Math.round((parseDay(d).getTime() - parseDay(first.date).getTime()) / 864e5);
    const width = at(last.date);
    const pts = daily.map(p => ({ ...p, x: width ? 1.5 + (at(p.date) / width) * 97 : 50, y: y(p.kg) }));
    return { pts, ticks, path: pts.map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' '), goal: goal === null ? -1 : y(goal) };
  });
  const gid = `p${Math.random().toString(36).slice(2, 8)}`;

  // passar o mouse (ou tocar) mostra o dia mais perto
  let pick = $state<number | null>(null);
  const tip = $derived(pick === null ? undefined : line.pts[pick]);
  function near(e: PointerEvent) {
    const b = (e.currentTarget as Element).getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * 100, pts = line.pts;
    pick = pts.reduce((best, p, i) => (Math.abs(p.x - x) < Math.abs(pts[best].x - x) ? i : best), 0);
  }
</script>

{#if !fit.ready}
  <div class="empty">Carregando…</div>
{:else if !last}
  <div class="none">
    <span class="muted">Cada pesagem vira um ponto desta linha.</span>
    <button class="primary" onclick={() => (fitUi.weight = true)}>Registrar o primeiro peso</button>
  </div>
{:else}
  <div class="wd" class:x={expanded}>
    <div class="top">
      <div><span class="v mono">{kg(last.kg)}<small> kg</small></span><span class="sub">{when(last.date)}</span></div>
      {#if last.delta !== null}
        <div><span class="d mono" class:down={last.delta < 0} class:up={last.delta > 0}>{sign(last.delta)}<small> kg</small></span><span class="sub">contra a pesagem anterior</span></div>
      {:else}
        <span class="sub hint">A linha começa na próxima pesagem.</span>
      {/if}
    </div>

    <div class="plot">
      <div class="axis mono" aria-hidden="true">{#each line.ticks as t}<span style="top:{t.y}%">{kg(t.v)}</span>{/each}</div>
      <div class="area" role="img" aria-label="Peso por dia, de {dm(first.date)} a {dm(last.date)}: de {kg(first.kg)} para {kg(last.kg)} quilos"
        onpointerdown={near} onpointermove={near} onpointerleave={e => { if (e.pointerType === 'mouse') pick = null; }}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color="var(--teal)" stop-opacity="0.42" />
              <stop offset="1" stop-color="var(--teal)" stop-opacity="0.06" />
            </linearGradient>
          </defs>
          {#each line.ticks as t}<line class="rule" x1="0" x2="100" y1={t.y} y2={t.y} />{/each}
          {#if line.pts.length > 1}
            <polygon points="{line.pts[0].x},100 {line.path} {line.pts[line.pts.length - 1].x},100" fill="url(#{gid})" />
            <polyline points={line.path} />
          {/if}
          {#if line.goal > 0 && line.goal < 100}<line class="goal" x1="0" x2="100" y1={line.goal} y2={line.goal} />{/if}
        </svg>
        {#if line.pts.length === 1}<i class="stem" style="left:{line.pts[0].x}%;top:{line.pts[0].y}%"></i>{/if}
        {#each line.pts as p (p.date)}<i class="pt" class:on={p.date === (tip ?? last).date} style="left:{p.x}%;top:{p.y}%"></i>{/each}
        {#if tip}<span class="tip mono" style="left:{tip.x}%;transform:translateX(-{tip.x}%)">{dm(tip.date)} · {kg(tip.kg)} kg</span>{/if}
      </div>
      <div class="dates" class:one={first === last} aria-hidden="true"><span>{dm(first.date)}</span>{#if first !== last}<span>{dm(last.date)}</span>{/if}</div>
    </div>
  </div>
{/if}

<style>
  .none { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; text-align: center; font-size: 13px; }
  .wd { height: 100%; display: flex; flex-direction: column; gap: 12px; min-height: 0; }
  .top { display: flex; align-items: flex-end; gap: 8px 18px; flex-wrap: wrap; }
  .top > div { display: flex; flex-direction: column; }
  .v { font-size: 38px; font-weight: 600; font-variant-numeric: normal; line-height: 1; letter-spacing: -0.04em; }
  .x .v { font-size: 68px; }
  small { margin-left: 4px; font-size: 13px; color: var(--muted); }
  .d { font-size: 20px; line-height: 1.2; letter-spacing: -0.03em; }
  .x .d { font-size: 32px; }
  .sub { font-size: 11px; color: var(--muted); margin-top: 3px; }
  .hint { font-size: 12px; }
  .down { color: var(--teal); }
  .up { color: var(--amber); }

  .plot { flex: 1; min-height: 80px; display: grid; grid-template-columns: auto minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto; gap: 5px 8px; }
  .axis { position: relative; width: 36px; font-size: 10.5px; color: var(--muted); }
  .axis span { position: absolute; right: 0; transform: translateY(-50%); }
  .x .axis { width: 52px; font-size: 14px; }
  .area { position: relative; min-height: 0; }
  svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  line, polyline { vector-effect: non-scaling-stroke; fill: none; }
  .rule { stroke: var(--line); }
  .goal { stroke: var(--text); stroke-opacity: 0.6; stroke-dasharray: 4 4; }
  polyline { stroke: var(--teal); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
  .pt, .stem { position: absolute; pointer-events: none; }
  .pt { width: 5px; height: 5px; margin: -2.5px; border-radius: 50%; background: var(--teal); }
  .pt.on { width: 9px; height: 9px; margin: -4.5px; box-shadow: 0 0 0 3px rgb(var(--accent) / 0.25); }
  .stem { bottom: 0; width: 28px; margin-left: -14px; background: linear-gradient(rgb(var(--accent) / 0.34), rgb(var(--accent) / 0.05)); border-radius: 14px 14px 0 0; }
  .tip { position: absolute; top: -4px; padding: 2px 8px; border-radius: 8px; background: var(--sheet); border: 1px solid var(--line-strong); font-size: 11.5px; white-space: nowrap; pointer-events: none; }
  .x .tip { font-size: 15px; }
  .dates { grid-column: 2; display: flex; justify-content: space-between; font-size: 10.5px; color: var(--muted); }
  .dates.one { justify-content: center; }
  .x .dates { font-size: 14px; }
</style>
