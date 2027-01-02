<script lang="ts">
  // Investimentos · Evolução: o total investido, dia a dia, com a área preenchida. A linha começa no dia em que o banco foi conectado.
  import FinGate from '../components/FinGate.svelte';
  import { din, rs } from '../lib/financas.svelte';
  import { curto, diaMes } from '../lib/financas.ts';
  import { parseDay } from '../lib/util';
  let { expanded = false }: { expanded?: boolean } = $props();

  const inv = $derived(din.vista?.investido);
  const ps = $derived((inv?.linha ?? []).slice(expanded ? -365 : -90));
  const g = $derived.by(() => {
    if (!ps.length) return null;
    const vs = ps.map(p => p.total), min = Math.min(...vs), max = Math.max(...vs), faixa = Math.max(max - min, max * 0.02, 1), lo = min - faixa * 0.4, hi = max + faixa * 0.15;
    const bruto = (hi - lo) / 4, p10 = 10 ** Math.floor(Math.log10(bruto)), passo = [1, 2, 5, 10].map(k => k * p10).find(k => k >= bruto)!;
    const y = (v: number) => ((hi - v) / (hi - lo)) * 100, t0 = parseDay(ps[0].data).getTime(), dt = parseDay(ps.at(-1)!.data).getTime() - t0;
    const pts = ps.map(p => ({ ...p, x: dt ? 1.5 + ((parseDay(p.data).getTime() - t0) / dt) * 97 : 50, y: y(p.total) })), marcas: { v: number; y: number }[] = [];
    for (let v = Math.ceil(lo / passo) * passo; v <= hi; v += passo) marcas.push({ v, y: y(v) });
    return { pts, marcas, path: pts.map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ') };
  });
  const mudou = $derived(ps.length > 1 ? ps.at(-1)!.total - ps[0].total : null);
  const gid = `i${Math.random().toString(36).slice(2, 8)}`;
  let pick = $state<number | null>(null);
  const tip = $derived(pick === null ? undefined : g?.pts[pick]);
  function near(e: PointerEvent) {
    const b = (e.currentTarget as Element).getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * 100, pts = g!.pts;
    pick = pts.reduce((best, p, i) => (Math.abs(p.x - x) < Math.abs(pts[best].x - x) ? i : best), 0);
  }
</script>

<FinGate vazio={inv?.ativos.length ? '' : 'Nenhum investimento ainda.'}>
  {#if inv && g}
    <div class="w" class:x={expanded}>
      <div class="big"><span class="n mono">{rs(inv.total)}</span>
        <span class="s">{mudou === null ? 'A linha cresce a cada dia a partir de hoje.' : `${mudou >= 0 ? '+' : '−'} ${rs(Math.abs(mudou))} desde ${diaMes(ps[0].data)}, com aplicações e resgates`}</span></div>
      <div class="plot">
        <div class="axis mono" aria-hidden="true">{#each g.marcas as t}<span style="top:{t.y}%">{din.oculto ? '' : curto(t.v)}</span>{/each}</div>
        <div class="area" role="img" aria-label="Total investido de {diaMes(ps[0].data)} a {diaMes(ps.at(-1)!.data)}" onpointerdown={near} onpointermove={near} onpointerleave={e => { if (e.pointerType === 'mouse') pick = null; }}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <defs><linearGradient id={gid} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--teal)" stop-opacity="0.42" /><stop offset="1" stop-color="var(--teal)" stop-opacity="0.06" /></linearGradient></defs>
            {#each g.marcas as t}<line x1="0" x2="100" y1={t.y} y2={t.y} />{/each}
            {#if g.pts.length > 1}<polygon points="{g.pts[0].x},100 {g.path} {g.pts.at(-1)!.x},100" fill="url(#{gid})" /><polyline points={g.path} />{/if}
          </svg>
          {#if g.pts.length === 1}<i class="stem" style="top:{g.pts[0].y}%"></i>{/if}
          <i class="pt" style="left:{(tip ?? g.pts.at(-1)!).x}%;top:{(tip ?? g.pts.at(-1)!).y}%"></i>
          {#if tip}<span class="tip mono" style="left:{tip.x}%;transform:translateX(-{tip.x}%)">{diaMes(tip.data)} · {rs(tip.total)}</span>{/if}
        </div>
        <div class="dates"><span>{diaMes(ps[0].data)}</span>{#if ps.length > 1}<span>{diaMes(ps.at(-1)!.data)}</span>{/if}</div>
      </div>
    </div>
  {/if}
</FinGate>

<style>
  .w { height: 100%; display: flex; flex-direction: column; gap: 12px; min-height: 0; }
  .big { display: flex; flex-direction: column; }
  .n { font-size: 32px; font-weight: 600; font-variant-numeric: normal; line-height: 1.1; letter-spacing: -0.04em; overflow-wrap: anywhere; }
  .x .n { font-size: 46px; }
  .s { font-size: 12px; color: var(--muted); }
  .plot { flex: 1; min-height: 110px; max-height: 460px; display: grid; grid-template-columns: auto minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto; gap: 5px 8px; }
  .axis { position: relative; width: 48px; font-size: 10.5px; color: var(--muted); letter-spacing: -0.04em; }
  .axis span { position: absolute; right: 0; transform: translateY(-50%); white-space: nowrap; }
  .area { position: relative; min-height: 0; touch-action: pan-y; }
  svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  line, polyline { vector-effect: non-scaling-stroke; fill: none; }
  line { stroke: var(--line); }
  polyline { stroke: var(--teal); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
  .pt { position: absolute; width: 9px; height: 9px; margin: -4.5px; border-radius: 50%; background: var(--teal); box-shadow: 0 0 0 3px rgb(var(--accent) / 0.25); pointer-events: none; }
  .stem { position: absolute; left: 50%; bottom: 0; width: 28px; margin-left: -14px; border-radius: 14px 14px 0 0; background: linear-gradient(rgb(var(--accent) / 0.34), rgb(var(--accent) / 0.05)); }
  .tip { position: absolute; top: -4px; padding: 2px 8px; border-radius: 8px; background: var(--sheet); border: 1px solid var(--line-strong); font-size: 11.5px; white-space: nowrap; pointer-events: none; }
  .dates { grid-column: 2; display: flex; justify-content: space-between; font-size: 10.5px; color: var(--muted); }
</style>
