<script lang="ts">
  // Academia · Semana: segunda a domingo, a meta de cada dia e o que foi comido, por cor. O saldo diz como fechar a semana.
  import { fit, fitDay, setFitDay, loadFit } from '../lib/fit.svelte';
  import { monday, shiftDay, weekSummary } from '../lib/fit.ts';
  import { DAY_NAMES, parseDay } from '../lib/util';

  let { expanded = false }: { expanded?: boolean } = $props();
  $effect(() => { loadFit(); });

  const mon = $derived(monday(fitDay()));
  const w = $derived(weekSummary(fit.db, fit.days, mon, fit.today));
  const top = $derived(Math.max(...w.days.map(d => Math.max(d.target.kcal, d.eaten.kcal)), 1) * 1.04);
  const n = (v: number) => Math.round(v).toLocaleString('pt-BR');
  const dm = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
  const now = $derived(mon === monday(fit.today));
  const title = $derived(now ? 'Esta semana' : `${dm(mon)} a ${dm(shiftDay(mon, 6))}`);
  function segs(e: { kcal: number; p: number; c: number; f: number }) {
    const m = [['var(--fat)', e.f * 9], ['var(--prot)', e.p * 4], ['var(--carb)', e.c * 4]] as const, sum = m.reduce((a, x) => a + x[1], 0);
    return sum ? m.map(([color, v]) => ({ color, h: v / sum })) : [{ color: 'var(--teal)', h: 1 }];
  }
</script>

{#if !fit.ready}
  <div class="empty">Carregando…</div>
{:else}
  <div class="wk" class:x={expanded}>
    <div class="top">
      <div class="nav">
        <button class="ghost icon" aria-label="Semana anterior" onclick={() => setFitDay(shiftDay(mon, -7))}>‹</button>
        <span>{title}</span>
        <button class="ghost icon" aria-label="Próxima semana" disabled={now} onclick={() => setFitDay(shiftDay(mon, 7))}>›</button>
      </div>
      <span class="sum mono">{n(w.eaten)}<small> de {n(w.plan.kcal)} kcal</small></span>
    </div>

    <div class="days">
      {#each w.days as d, i}
        <button class="day" class:sel={d.date === fitDay()} class:today={d.today} disabled={d.date > fit.today} onclick={() => setFitDay(d.date)}
          aria-label="{DAY_NAMES[i]} {parseDay(d.date).getDate()}: {d.logged ? n(d.eaten.kcal) : 'nada'} de {n(d.target.kcal)} calorias">
          <span class="k mono">{d.logged ? n(d.eaten.kcal) : ''}</span>
          <span class="col">
            <i class="goal" style="height:{(d.target.kcal / top) * 100}%"></i>
            <i class="eat" style="height:{(d.eaten.kcal / top) * 100}%">
              {#if d.logged}{#each segs(d.eaten) as s}<b style="flex:{s.h};background:{s.color}"></b>{/each}{/if}
            </i>
          </span>
          <span class="g mono">{n(d.target.kcal)}</span>
          <span class="n">{DAY_NAMES[i]}</span>
        </button>
      {/each}
    </div>

    <div class="foot">
      {#if Math.abs(w.balance) < 30}<span class="chip ok">Na meta até aqui</span>
      {:else}<span class="chip" class:up={w.balance > 0} class:down={w.balance < 0}>{n(Math.abs(w.balance))} kcal {w.balance > 0 ? 'acima' : 'abaixo'}</span>{/if}
      {#if now && Math.abs(w.adjust) >= 20}<span class="muted">Para fechar a semana: {n(Math.abs(w.adjust))} kcal {w.adjust < 0 ? 'a menos' : 'a mais'} por dia</span>
      {:else if w.avg.kcal !== null}<span class="muted">Média {n(w.avg.kcal)} kcal por dia</span>{/if}
      {#if w.missing}<span class="faint">{w.missing} {w.missing === 1 ? 'dia' : 'dias'} sem registro</span>{/if}
    </div>
    {#if expanded && w.avg.kcal !== null}
      <div class="avg">
        <span>Média dos dias registrados</span>
        <b style="color:var(--prot)">{w.avg.p} g proteína</b><b style="color:var(--carb)">{w.avg.c} g carbo</b><b style="color:var(--fat)">{w.avg.f} g gordura</b>
      </div>
    {/if}
  </div>
{/if}

<style>
  .wk { height: 100%; display: flex; flex-direction: column; gap: 8px; min-height: 0; }
  .top { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
  .nav { display: flex; align-items: center; gap: 4px; font-size: 14px; margin-left: -8px; }
  .nav .icon { width: 28px; height: 28px; }
  .sum { font-size: 17px; }
  .sum small { margin-left: 6px; font-size: 11.5px; color: var(--muted); }
  .days { flex: 1; min-height: 90px; display: grid; grid-template-columns: repeat(7, 1fr); gap: 5px; }
  .day { display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 4px 1px 5px; min-width: 0; min-height: 0; border-radius: 12px; background: transparent; border-color: transparent; }
  .day:disabled { opacity: 1; }
  .day.sel { background: rgb(var(--tint) / 0.08); border-color: var(--line-strong); }
  .k { font-size: 10.5px; height: 14px; letter-spacing: -0.04em; }
  .col { position: relative; flex: 1; width: 100%; max-width: 34px; min-height: 0; }
  .col i { position: absolute; left: 0; right: 0; bottom: 0; border-radius: 8px; }
  .goal { background: rgb(var(--tint) / 0.09); border-top: 2px solid rgba(233, 244, 236, 0.55); }
  .eat { display: flex; flex-direction: column; gap: 1px; overflow: hidden; transition: height 0.6s cubic-bezier(0.3, 0.7, 0.2, 1); }
  .g { font-size: 10px; color: var(--faint); letter-spacing: -0.04em; }
  .n { font-size: 12px; color: var(--muted); }
  .today .n { color: var(--ink); background: var(--teal); border-radius: 999px; padding: 0 8px; font-weight: 600; }
  .x .k, .x .g { font-size: 14px; height: auto; }
  .x .n { font-size: 15px; }
  .x .col { max-width: 80px; }
  .foot { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 10px; font-size: 12px; }
  .chip { padding: 2px 10px; border-radius: 999px; font-weight: 600; background: rgb(var(--tint) / 0.12); }
  .chip.up { background: color-mix(in srgb, var(--amber) 22%, transparent); color: var(--amber); }
  .chip.down, .chip.ok { background: rgb(var(--accent) / 0.18); color: var(--teal); }
  .avg { display: flex; gap: 18px; flex-wrap: wrap; font-size: 15px; padding-top: 8px; border-top: 1px solid var(--line); }
</style>
