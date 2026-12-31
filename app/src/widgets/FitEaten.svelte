<script lang="ts">
  // Academia · Refeições do dia escolhido, com os macros nas cores. Tocar abre para corrigir.
  import { fit, fitUi, fitDay, loadFit } from '../lib/fit.svelte';
  import { sumItems } from '../lib/fit.ts';
  import { fmtTime } from '../lib/util';
  import Icon from '../components/Icon.svelte';

  let { expanded = false }: { expanded?: boolean } = $props();
  $effect(() => { loadFit(); });

  const d = $derived(fitDay());
  const meals = $derived(fit.days[d]?.meals ?? []);
  const n = (v: number) => Math.round(v).toLocaleString('pt-BR');
  const hour = (at?: number) => (at && new Date(at).getHours() ? fmtTime.format(at) : ''); // lançamentos antigos não têm hora
</script>

{#if !fit.ready}
  <div class="empty">Carregando…</div>
{:else if !meals.length}
  <div class="none">
    <span class="muted">Nada lançado {d === fit.today ? 'hoje' : 'neste dia'}. Conte ao Claude o que comeu, ou lance aqui.</span>
    <button class="primary" onclick={() => (fitUi.log = { mealId: null })}><Icon name="plus" /> Lançar refeição</button>
  </div>
{:else}
  <ul class="scroll" class:x={expanded}>
    {#each meals as m (m.id)}
      {@const s = sumItems(m.items)}
      <li>
        <button class="item" onclick={() => (fitUi.log = { mealId: m.id })} title="Corrigir">
          <span class="l1"><span class="nm ellipsis">{m.name}</span><span class="faint hr">{hour(m.at)}</span><span class="kc mono">{n(s.kcal)}<small> kcal</small></span></span>
          <span class="sub">{m.items.map(i => i.name).join(' · ')}</span>
          <span class="mc mono"><b style="color:var(--prot)">P {n(s.p)}</b><b style="color:var(--carb)">C {n(s.c)}</b><b style="color:var(--fat)">G {n(s.f)}</b></span>
        </button>
      </li>
    {/each}
  </ul>
{/if}

<style>
  .none { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; text-align: center; font-size: 13px; }
  .none button { display: inline-flex; align-items: center; gap: 6px; border-radius: 999px; padding: 8px 16px; }
  .none :global(svg) { width: 15px; height: 15px; }
  ul { height: 100%; list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .item { width: 100%; display: flex; flex-direction: column; gap: 2px; padding: 9px 12px; text-align: left; border-radius: 12px; background: rgba(190, 240, 225, 0.05); border-color: transparent; }
  .item:hover { border-color: var(--line-strong); }
  .l1 { display: flex; align-items: baseline; gap: 8px; }
  .nm { font-size: 14.5px; font-weight: 600; }
  .hr { font-size: 11px; flex: 1; }
  .kc { font-size: 16px; white-space: nowrap; }
  .sub { font-size: 12px; color: var(--muted); display: -webkit-box; -webkit-line-clamp: 1; line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; }
  .x .sub { font-size: 14px; -webkit-line-clamp: 3; line-clamp: 3; }
  .mc { display: flex; gap: 12px; font-size: 12px; }
  .mc b { font-weight: 600; }
  .x .nm, .x .kc { font-size: 19px; }
  .x .mc { font-size: 15px; }
  small { margin-left: 4px; font-size: 10.5px; color: var(--muted); }
</style>
