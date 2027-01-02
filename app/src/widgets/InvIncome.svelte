<script lang="ts">
  // Investimentos · Renda por mês: o que os investimentos pagaram na conta, mês a mês. Tocar em um mês mostra cada pagamento.
  import FinGate from '../components/FinGate.svelte';
  import PayRow from '../components/PayRow.svelte';
  import { din, rs } from '../lib/financas.svelte';
  import { mesCurto, mesLongo } from '../lib/financas.ts';
  let { expanded = false }: { expanded?: boolean } = $props();

  const r = $derived(din.vista?.investido.renda), ms = $derived(r?.meses ?? []);
  const maior = $derived(Math.max(1, ...ms.map(x => x.total)));
  let escolhido = $state(''), tudo = $state(false);
  const m = $derived(ms.find(x => x.mes === escolhido) ?? [...ms].reverse().find(x => x.total > 0));
  const itens = $derived((r?.itens ?? []).filter(i => i.data.slice(0, 7) === m?.mes).sort((a, b) => b.valor - a.valor));
  const lista = $derived(expanded || tudo ? itens : itens.slice(0, 5));
</script>

<FinGate vazio={r?.total ? '' : 'Nenhum rendimento caiu na conta ainda.'}>
  {#if r && m}
    <div class="w" class:x={expanded}>
      <div class="big"><span class="n mono in">{rs(r.media ?? r.total)}</span><span class="s">{r.media === null ? 'de renda até agora' : 'por mês, em média'} · {rs(r.total, false)} em 12 meses</span></div>
      <div class="bars" role="group" aria-label="Meses">
        {#each ms as x (x.mes)}
          <button class="m" class:on={x.mes === m.mes} aria-pressed={x.mes === m.mes} aria-label="{mesLongo(x.mes)}: {rs(x.total, false)}" onclick={() => { escolhido = x.mes; tudo = false; }}><span class="p"><i style="height:{(x.total / maior) * 100}%"></i></span><span class="l">{mesCurto(x.mes).slice(0, 3)}</span></button>
        {/each}
      </div>
      <div class="det">
        <div class="cab"><span class="mes">{mesLongo(m.mes)}</span><b class="mono in">+{rs(m.total)}</b></div>
        {#each lista as p (p.id)}<button class="t" onclick={() => (din.ativo = p.fonte)}><PayRow {p} /></button>{/each}
        {#if itens.length > lista.length}<button class="mais" onclick={() => (tudo = true)}>Ver mais {itens.length - lista.length}, {rs(itens.slice(lista.length).reduce((a, x) => a + x.valor, 0))}</button>{/if}
        {#if !itens.length}<span class="s">Nada caiu neste mês.</span>{/if}
      </div>
      {#if expanded}<span class="s">Dividendos, JCP e rendimentos que caíram na conta. A média é dos meses completos{din.vista?.hoje.slice(0, 7) === ms.at(-1)?.mes ? ': o mês atual ainda não conta' : ''}.</span>{/if}
    </div>
  {/if}
</FinGate>

<style>
  .w { height: 100%; display: flex; flex-direction: column; gap: 12px; min-height: 0; overflow-y: auto; }
  .w > * { flex: none; }
  .big { display: flex; flex-direction: column; }
  .n { font-size: 32px; font-weight: 600; font-variant-numeric: normal; line-height: 1.1; letter-spacing: -0.04em; overflow-wrap: anywhere; }
  .x .n { font-size: 46px; }
  .s { font-size: 12px; color: var(--muted); }
  .in { color: var(--entra); }
  b { font-weight: 500; white-space: nowrap; letter-spacing: -0.04em; }
  .bars { height: 130px; display: flex; gap: 4px; }
  .m { flex: 1; min-width: 0; height: 100%; display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 4px 2px; border: 0; border-radius: 10px; background: none; color: inherit; }
  :global(.dentro) .bars .m { background: none; border-radius: 10px; }
  .on, :global(.dentro) .bars .m.on { background: rgb(var(--tint) / 0.08); }
  .p { flex: 1; width: 100%; display: flex; align-items: flex-end; justify-content: center; gap: 2px; min-height: 0; border-bottom: 1px solid var(--line); }
  .p i { width: 62%; max-width: 22px; min-height: 2px; border-radius: 4px 4px 0 0; opacity: 0.55; }
  .on .p i { opacity: 1; }
  .l { font-size: min(11px, 2.5vw); color: var(--muted); }
  .on .l { color: var(--text); font-weight: 600; }
  .det { display: flex; flex-direction: column; gap: 2px; padding-top: 10px; border-top: 1px solid var(--line); }
  .cab { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 4px 12px; padding-bottom: 4px; font-size: 14px; font-weight: 600; }
  .p i { background: var(--entra); }
  .mes::first-letter { text-transform: uppercase; }
  .mes { display: inline-block; }
  .t { width: 100%; min-height: 44px; display: flex; align-items: center; gap: 10px; padding: 5px 0; border: 0; border-radius: 8px; background: none; color: inherit; text-align: left; }
  :global(.dentro) .t { --ic: 38px; --ic-r: 50%; gap: 12px; }
  .mais { align-self: flex-start; min-height: 32px; padding: 4px 10px; border: 0; border-radius: 10px; background: rgb(var(--tint) / 0.07); color: var(--muted); font-size: 12px; }
</style>
