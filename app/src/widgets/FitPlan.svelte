<script lang="ts">
  // Academia · Metas: a média do dia, os macros e a distribuição na semana. O expandido ajusta tudo (ou peça ao Claude).
  import { fit, loadFit, fitConfig, fitPlan, saveConfig } from '../lib/fit.svelte';
  import type { Config } from '../lib/fit.ts';
  import { DAY_NAMES } from '../lib/util';

  let { expanded = false }: { expanded?: boolean } = $props();
  $effect(() => { loadFit(); });

  const c = $derived(fitConfig());
  const plan = $derived(fitPlan(fit.today));
  const b = $derived(plan.base);
  const n = (v: number) => Math.round(v).toLocaleString('pt-BR');
  const kg = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  const top = $derived(Math.max(...plan.days.map(d => d.kcal)));
  const macros = $derived([['Proteína', b.p, 'var(--prot)'], ['Carbo', b.c, 'var(--carb)'], ['Gordura', b.f, 'var(--fat)']] as const);

  let err = $state('');
  type Field = 'kcal' | 'maintenance' | 'protein' | 'fat' | 'carbs' | 'targetWeight' | 'deficit';
  const LIMITS: Record<Field, [number, number]> = { kcal: [800, 8000], maintenance: [800, 8000], protein: [0, 500], fat: [0, 400], carbs: [0, 1200], targetWeight: [30, 300], deficit: [-40, 40] };
  const parse = (v: string) => { const t = v.trim().replace(',', '.').replace('−', '-'); return t === '' ? null : Number(t); };
  function set(f: Field, v: string) {
    const x = parse(v), [min, max] = LIMITS[f];
    if (x !== null && !(x >= min && x <= max)) { err = `Use um número entre ${n(min)} e ${n(max)}.`; return; }
    err = '';
    if (f === 'deficit') saveConfig({ deficit: x ?? 0, kcal: null } as Partial<Config>); // o número direto venceria o déficit
    else saveConfig({ [f]: x });
  }
  function setDay(i: number, v: string) {
    const x = parse(v);
    if (x !== null && !(x >= -3000 && x <= 4000)) { err = 'Use um número entre −3.000 e 4.000.'; return; }
    err = '';
    saveConfig({ extras: c.extras.map((e, k) => (k === i ? x : e)) });
  }
</script>

{#snippet field(label: string, f: Field, unit: string, auto: string)}
  <label class="f"><span>{label}</span>
    {#key [c[f], c.kcal].join()}<span class="in"><input class="mono" inputmode="decimal" placeholder={auto} value={f === 'deficit' && c.kcal !== null ? '' : c[f] ?? ''} onchange={e => set(f, e.currentTarget.value)} /><i>{unit}</i></span>{/key}
  </label>
{/snippet}

{#if !fit.ready}
  <div class="empty">Carregando…</div>
{:else}
  <div class="plan" class:x={expanded}>
    <div class="head"><span class="v mono">{n(b.kcal)}</span><span class="muted">kcal por dia, em média</span></div>
    <div class="macs">
      {#each macros as [label, g, color]}<div style="--c:{color}"><b class="mono">{g} g</b><span>{label}</span></div>{/each}
    </div>
    {#if !expanded}
      <div class="mini" role="img" aria-label="Distribuição das calorias na semana">
        {#each plan.days as d, i}<span><i class:hi={d.kcal > b.kcal + 1} style="height:{(d.kcal / (top || 1)) * 100}%"></i>{DAY_NAMES[i][0]}</span>{/each}
      </div>
    {:else}
      <section class="glass">
        <h3>Calorias e macros</h3>
        <div class="grid">
          {@render field('Média por dia', 'kcal', 'kcal', `${n(b.kcal)}`)}
          {@render field('Ou déficit', 'deficit', '%', String(Math.round((1 - b.kcal / b.maintenance) * 100)))}
          {@render field('Gasto diário', 'maintenance', 'kcal', `${n(b.maintenance)}`)}
          {@render field('Peso meta', 'targetWeight', 'kg', '—')}
          {@render field('Proteína', 'protein', 'g', String(b.p))}
          {@render field('Carbo', 'carbs', 'g', String(b.c))}
          {@render field('Gordura', 'fat', 'g', String(b.f))}
        </div>
        <p class="faint">Campo vazio é calculado sozinho. As contas usam {kg(b.weight)} kg, a média da última semana fechada.</p>
      </section>
      <section class="glass">
        <h3>Distribuição na semana</h3>
        <div class="week">
          {#each plan.days as d, i}
            <label><span>{DAY_NAMES[i]}</span><b class="mono">{n(d.kcal)}</b>
              {#key c.extras[i]}<input class="mono" inputmode="text" placeholder="auto" aria-label="Calorias a mais ou a menos na {DAY_NAMES[i]}" value={c.extras[i] ?? ''} onchange={e => setDay(i, e.currentTarget.value)} />{/key}
            </label>
          {/each}
        </div>
        <p class="faint">Escreva quanto o dia fica acima da média (ex.: 600 na sexta). Os dias vazios dividem a diferença, e a semana soma sempre {n(plan.kcal)} kcal.
          {#if plan.custom}Esta semana tem uma distribuição só dela, combinada com o Claude.{/if}</p>
      </section>
      {#if err}<p class="err" role="alert">{err}</p>{/if}
      <p class="muted">As mudanças valem desta semana em diante. Também dá para pedir ao Claude: “deixa 600 calorias a mais na sexta”.</p>
    {/if}
  </div>
{/if}

<style>
  .plan { height: 100%; display: flex; flex-direction: column; gap: 10px; min-height: 0; overflow-y: auto; }
  .head { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; font-size: 12px; }
  .v { font-size: 32px; font-weight: 600; font-variant-numeric: normal; line-height: 1; letter-spacing: -0.03em; }
  .x .v { font-size: 56px; }
  .macs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
  .x .macs { max-width: 480px; }
  .macs div { display: flex; flex-direction: column; padding: 6px 8px; border-radius: 10px; background: color-mix(in srgb, var(--c) 15%, transparent); }
  .macs b { color: var(--c); font-size: 15px; font-weight: 600; letter-spacing: -0.03em; }
  .macs span { font-size: 11px; color: var(--muted); }
  .mini { flex: 1; min-height: 44px; display: grid; grid-template-columns: repeat(7, 1fr); gap: 5px; }
  .mini span { display: flex; flex-direction: column; align-items: center; justify-content: flex-end; min-height: 0; font-size: 11px; color: var(--muted); text-transform: uppercase; }
  .mini i { width: 100%; border-radius: 5px 5px 2px 2px; background: rgb(var(--accent) / 0.35); }
  .mini i.hi { background: var(--teal); }
  section { padding: 16px; display: flex; flex-direction: column; gap: 12px; }
  h3 { margin: 0; font-size: 15px; font-weight: 600; }
  p { margin: 0; font-size: 12.5px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(135px, 1fr)); gap: 12px; }
  .f { display: flex; flex-direction: column; gap: 5px; font-size: 12.5px; color: var(--muted); }
  .in { position: relative; }
  .in input { width: 100%; padding-right: 42px; }
  .in i { position: absolute; right: 10px; top: 50%; translate: 0 -50%; font-style: normal; font-size: 12px; color: var(--faint); }
  .week { display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; }
  .week label { display: flex; flex-direction: column; align-items: center; gap: 4px; font-size: 12px; color: var(--muted); min-width: 0; }
  .week b { color: var(--text); font-size: 13px; letter-spacing: -0.05em; }
  .week input { width: 100%; text-align: center; padding: 8px 2px; font-size: 13px; }
  .err { color: var(--danger); }
</style>
