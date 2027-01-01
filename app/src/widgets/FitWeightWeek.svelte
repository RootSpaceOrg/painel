<script lang="ts">
  // Academia · Peso por semana: uma barra com a média de cada semana (segunda a domingo) e, embaixo, quanto mudou.
  import { fit, fitUi, loadFit } from '../lib/fit.svelte';
  import { monday, realMaintenance, weekRow, weekWeights, weightScale } from '../lib/fit.ts';

  let { expanded = false }: { expanded?: boolean } = $props();
  $effect(() => { loadFit(); });

  const all = $derived(weekWeights(fit.days));
  const cur = $derived(all[all.length - 1]);
  const kg = (v: number, d = 1) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const sign = (v: number) => `${v > 0.004 ? '+' : v < -0.004 ? '−' : ''}${kg(Math.abs(v), 2)}`;
  const dm = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;

  // semanas seguidas até a mais nova; a que ficou sem pesagem aparece vazia
  const max = $derived(expanded ? 16 : 7);
  const weeks = $derived(weekRow(fit.days, max));
  const real = $derived(realMaintenance(fit.days, fit.today));
  const scale = $derived(weightScale(weeks.flatMap(k => (k.w ? [k.w.avg] : [])), 0.8)); // mais folga embaixo: a menor barra ainda tem corpo
</script>

{#if !fit.ready}
  <div class="empty">Carregando…</div>
{:else if !cur}
  <div class="none">
    <span class="muted">Cada semana com pesagem vira uma barra.</span>
    <button class="primary" onclick={() => (fitUi.weight = true)}>Registrar o primeiro peso</button>
  </div>
{:else}
  <div class="ww" class:x={expanded}>
    <div class="top">
      <div><span class="v mono">{kg(cur.avg)}<small> kg</small></span><span class="sub">média {cur.mon === monday(fit.today) ? 'desta semana' : `da semana de ${dm(cur.mon)}`} · {cur.n} {cur.n === 1 ? 'pesagem' : 'pesagens'}</span></div>
      {#if cur.delta !== null}
        <div><span class="d mono" class:down={cur.delta < 0} class:up={cur.delta > 0}>{sign(cur.delta)}<small> kg</small></span><span class="sub">contra a anterior</span></div>
      {/if}
    </div>

    <div class="plot">
      <div class="axis mono" aria-hidden="true">{#each scale.ticks as t}<span style="top:{t.y}%">{kg(t.v)}</span>{/each}</div>
      <div class="area">
        {#each scale.ticks as t}<i class="rule" style="top:{t.y}%"></i>{/each}
        {#each weeks as k (k.mon)}
          <div class="col" title="Semana de {dm(k.mon)}">
            {#if k.w}<i class="bar" class:now={k.w === cur} style="top:{scale.y(k.w.avg)}%"><b class="mono">{kg(k.w.avg)}</b></i>{/if}
          </div>
        {/each}
      </div>
      <div class="names">
        {#each weeks as k (k.mon)}
          <span><em class="mono" class:down={(k.w?.delta ?? 0) < 0} class:up={(k.w?.delta ?? 0) > 0}>{k.w?.delta != null ? sign(k.w.delta) : k.w ? '' : '–'}</em>{dm(k.mon)}</span>
        {/each}
      </div>
    </div>
    {#if expanded}
      <p class="muted foot">{#if real}Pelo que você comeu e pelo peso das últimas {real.weeks} semanas, seu gasto real é de cerca de {real.kcal.toLocaleString('pt-BR')} kcal por dia.
        {:else}Com 2 semanas fechadas (3 pesagens e 5 dias de refeições em cada), aparece aqui o seu gasto real.{/if}</p>
    {/if}
  </div>
{/if}

<style>
  .foot { margin: 0; font-size: 14px; }
  .none { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; text-align: center; font-size: 13px; }
  .ww { height: 100%; display: flex; flex-direction: column; gap: 12px; min-height: 0; }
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

  .plot { flex: 1; min-height: 90px; display: grid; grid-template-columns: auto minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto; gap: 5px 8px; }
  .axis { position: relative; width: 36px; font-size: 10.5px; color: var(--muted); }
  .axis span { position: absolute; right: 0; transform: translateY(-50%); }
  .x .axis { width: 52px; font-size: 14px; }
  .area, .names { display: flex; justify-content: center; gap: 6px; }
  .area { position: relative; min-height: 0; }
  .rule { position: absolute; left: 0; right: 0; height: 1px; background: var(--line); }
  .col, .names span { flex: 1; min-width: 0; max-width: 96px; }
  .col { position: relative; }
  .bar { position: absolute; left: 0; right: 0; bottom: 0; border-radius: 8px 8px 2px 2px; background: linear-gradient(rgb(var(--accent) / 0.5), rgb(var(--accent) / 0.16)); border-top: 2px solid var(--teal); }
  .bar.now { background: linear-gradient(rgb(var(--accent) / 0.8), rgb(var(--accent) / 0.3)); }
  .bar b { position: absolute; left: -4px; right: -4px; top: -19px; text-align: center; font-size: 11px; font-weight: 600; font-style: normal; text-shadow: 0 1px 4px var(--ink), 0 0 2px var(--ink); }
  .names { grid-column: 2; }
  .names span { display: flex; flex-direction: column; align-items: center; font-size: 10.5px; color: var(--muted); white-space: nowrap; }
  .names em { font-style: normal; height: 15px; letter-spacing: -0.05em; }
  .x .bar b, .x .names span { font-size: 14px; }
  .x .names em { height: 20px; }
</style>
