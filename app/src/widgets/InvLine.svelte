<script lang="ts">
  // Investimentos · Crescimento: o total dia a dia, com a área preenchida, e o que fez ele mudar: preço, dinheiro novo e a renda que caiu na conta.
  import FinGate from '../components/FinGate.svelte';
  import { din, rs, sinal } from '../lib/financas.svelte';
  import { crescimento, curto, diaMes, porcento } from '../lib/financas.ts';
  import { addDays, dayKey, parseDay } from '../lib/util';
  let { expanded = false }: { expanded?: boolean } = $props();

  const inv = $derived(din.vista?.investido);
  const PRAZOS = [{ n: 30, nome: '1 mês' }, { n: 91, nome: '3 meses' }, { n: 182, nome: '6 meses' }, { n: 365, nome: '1 ano' }];
  let prazo = $state(30);
  const de = $derived(dayKey(addDays(parseDay(din.vista?.hoje ?? '2027-01-01'), -prazo)));
  const ps = $derived((inv?.linha ?? []).filter(p => p.data >= de));
  const c = $derived(inv ? crescimento(inv.linha, de) : null);
  const renda = $derived((inv?.renda.itens ?? []).filter(x => x.data >= (c?.desde ?? de)).reduce((a, x) => a + x.valor, 0));
  // um prazo maior que a história mostra o mesmo que o anterior: só oferece até onde muda algo
  const prazos = $derived.by(() => { const ini = inv?.linha[0]?.data; if (!ini || !din.vista) return []; const dias = (parseDay(din.vista.hoje).getTime() - parseDay(ini).getTime()) / 864e5; const k = PRAZOS.findIndex(p => p.n >= dias); return PRAZOS.slice(0, k < 0 ? 4 : k + 1); });
  const g = $derived.by(() => {
    if (!ps.length) return null;
    const vs = ps.map(p => p.total), min = Math.min(...vs), max = Math.max(...vs), faixa = Math.max(max - min, max * 0.02, 1), lo = min - faixa * 0.4, hi = max + faixa * 0.15;
    const bruto = (hi - lo) / 4, p10 = 10 ** Math.floor(Math.log10(bruto)), passo = [1, 2, 5, 10].map(k => k * p10).find(k => k >= bruto)!;
    const y = (v: number) => ((hi - v) / (hi - lo)) * 100, t0 = parseDay(ps[0].data).getTime(), dt = parseDay(ps.at(-1)!.data).getTime() - t0;
    const pts = ps.map(p => ({ ...p, x: dt ? 2.2 + ((parseDay(p.data).getTime() - t0) / dt) * 95.6 : 50, y: y(p.total) })), marcas: { v: number; y: number }[] = [];
    for (let v = Math.ceil(lo / passo) * passo; v <= hi; v += passo) marcas.push({ v, y: y(v) });
    return { pts, marcas, path: pts.map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ') };
  });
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
        {#if c}<span class="ch"><b class="mono" class:in={c.preco > 0} class:out={c.preco < 0}>{sinal(c.preco)}{c.pct !== null ? ` (${porcento(Math.abs(c.pct), 2)})` : ''}</b> de valorização desde {diaMes(c.desde)}</span>
        {:else}<span class="s">A história começa em {diaMes(inv.linha[0].data)}. Quanto valorizou aparece a partir de amanhã, quando houver dois dias para comparar.</span>{/if}</div>
      {#if prazos.length > 1}<div class="modos" role="group" aria-label="Período">{#each prazos as p (p.n)}<button class:on={prazo === p.n} aria-pressed={prazo === p.n} onclick={() => { prazo = p.n; pick = null; }}>{p.nome}</button>{/each}</div>{/if}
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
      <ul>
        {#if c}<li><span>{c.novo < 0 ? 'Retirou da carteira' : 'Dinheiro novo na carteira'}</span><b class="mono" class:in={c.novo > 0} class:out={c.novo < 0}>{sinal(c.novo)}</b></li>{/if}
        {#if renda > 0}<li><span>Renda que caiu na conta {c ? 'no período' : `desde ${diaMes(de)}`}</span><b class="mono in">+ {rs(renda)}</b></li>{/if}
        {#if inv.compra}<li><span>Ganho desde a compra{inv.compra.sem ? `, em ${inv.compra.quantos} de ${inv.compra.quantos + inv.compra.sem} investimentos` : ''}</span><b class="mono" class:in={inv.compra.rendeu > 0} class:out={inv.compra.rendeu < 0}>{sinal(inv.compra.rendeu)} ({porcento(Math.abs(inv.compra.pct))})</b></li>{/if}
      </ul>
      {#if inv.compra?.sem}<span class="s">O banco não informa o preço de compra dos outros {inv.compra.sem}.</span>{/if}
      {#if expanded && c}<span class="s">Valorização é só a mudança de preço: compras e vendas ficam em dinheiro novo.{inv.cegos ? ` ${inv.cegos === 1 ? 'Um investimento não informa' : `${inv.cegos} investimentos não informam`} a quantidade e a mudança ${inv.cegos === 1 ? 'dele' : 'deles'} também fica ali.` : ''}</span>{/if}
    </div>
  {/if}
</FinGate>

<style>
  .w { height: 100%; display: flex; flex-direction: column; gap: 12px; min-height: 0; overflow: hidden auto; }
  .w > * { flex: none; }
  .big { display: flex; flex-direction: column; gap: 2px; }
  .n { font-size: 32px; font-weight: 600; font-variant-numeric: normal; line-height: 1.1; letter-spacing: -0.04em; overflow-wrap: anywhere; }
  .x .n { font-size: 46px; }
  .s, .ch { font-size: 12px; color: var(--muted); }
  .ch { font-size: 13px; }
  .in { color: var(--entra); }
  .out { color: var(--sai); }
  b { font-weight: 600; letter-spacing: -0.04em; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 7px; font-size: 13px; }
  li { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 2px 12px; }
  li span { color: var(--muted); }
  li b { margin-left: auto; white-space: nowrap; }
  .modos { display: flex; flex-wrap: wrap; gap: 2px; padding: 3px; border-radius: 14px; background: rgb(var(--tint) / 0.07); }
  .modos button { flex: 1 1 auto; min-height: 34px; padding: 4px 9px; border: 0; border-radius: 11px; background: none; color: var(--muted); font-size: 12.5px; white-space: nowrap; }
  .modos .on { background: rgb(var(--tint) / 0.16); color: var(--text); font-weight: 600; }
  :global(.dentro) .modos { gap: 8px; padding: 0; background: none; }
  :global(.dentro) .modos button { min-height: 42px; border-radius: 999px; background: var(--pill); font-size: 13px; }
  :global(.dentro) .modos button.on { background: #fff; color: #0b0b0d; }
  .w > .plot { flex: 1 0 130px; min-height: 130px; max-height: 460px; display: grid; grid-template-columns: auto minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto; gap: 5px 8px; }
  :global(.dentro) .w > .plot { flex: none; height: 15em; }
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
