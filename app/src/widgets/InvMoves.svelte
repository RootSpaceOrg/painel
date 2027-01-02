<script lang="ts">
  // Investimentos · Aplicações e resgates: quanto dinheiro foi para os investimentos e quanto voltou para a conta, mês a mês.
  import FinGate from '../components/FinGate.svelte';
  import { din, rs } from '../lib/financas.svelte';
  import { mesCurto, mesLongo } from '../lib/financas.ts';
  let { expanded = false }: { expanded?: boolean } = $props();

  const ms = $derived(din.vista?.investido.aportes ?? []);
  const maior = $derived(Math.max(1, ...ms.flatMap(x => [x.aplicou, x.resgatou])));
  const soma = (k: 'aplicou' | 'resgatou') => ms.reduce((a, x) => a + x[k], 0);
  let escolhido = $state('');
  const m = $derived(ms.find(x => x.mes === escolhido) ?? [...ms].reverse().find(x => x.aplicou || x.resgatou));
</script>

<FinGate vazio={m ? '' : 'Nenhuma aplicação ou resgate nos últimos 12 meses.'}>
  {#if m}
    <div class="w">
      <div class="two">
        <div><span class="k"><i class="bin"></i>Aplicou em 12 meses</span><b class="mono in">{rs(soma('aplicou'))}</b></div>
        <div><span class="k"><i class="bout"></i>Resgatou</span><b class="mono out">{rs(soma('resgatou'))}</b></div>
      </div>
      <div class="bars" role="group" aria-label="Meses">
        {#each ms as x (x.mes)}
          <button class="m" class:on={x.mes === m.mes} aria-pressed={x.mes === m.mes} aria-label="{mesLongo(x.mes)}: aplicou {rs(x.aplicou, false)}, resgatou {rs(x.resgatou, false)}" onclick={() => (escolhido = x.mes)}><span class="p">{#if x.aplicou}<i class="bin" style="height:{(x.aplicou / maior) * 100}%"></i>{/if}{#if x.resgatou}<i class="bout" style="height:{(x.resgatou / maior) * 100}%"></i>{/if}</span><span class="l">{mesCurto(x.mes).slice(0, 3)}</span></button>
        {/each}
      </div>
      <div class="det"><div class="cab"><span class="mes">{mesLongo(m.mes)}</span><span class="mono">{#if m.aplicou}<b class="in">+{rs(m.aplicou)}</b>{/if} {#if m.resgatou}<b class="out">−{rs(m.resgatou)}</b>{/if}{#if !m.aplicou && !m.resgatou}<span class="s">nada</span>{/if}</span></div></div>
      {#if expanded}<span class="s">Pelo extrato da conta: o que foi para investimentos e o que voltou, sem contar dividendos e rendimentos.</span>{/if}
    </div>
  {/if}
</FinGate>

<style>
  .w { height: 100%; display: flex; flex-direction: column; gap: 12px; min-height: 0; overflow-y: auto; }
  .w > * { flex: none; }
  .s { font-size: 12px; color: var(--muted); }
  .in { color: var(--entra); }
  .out { color: var(--sai); }
  b { font-weight: 500; white-space: nowrap; letter-spacing: -0.04em; }
  .two { display: flex; gap: 8px 22px; flex-wrap: wrap; }
  .two > div { display: flex; flex-direction: column; gap: 2px; }
  .two b { font-size: 21px; font-weight: 400; }
  .k { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--muted); }
  .k i { width: 9px; height: 9px; border-radius: 3px; }
  .bin { background: var(--entra); }
  .bout { background: var(--sai); }
  .mes::first-letter { text-transform: uppercase; }
  .mes { display: inline-block; }
  .bars { height: 130px; display: flex; gap: 4px; }
  .m { flex: 1; min-width: 0; height: 100%; display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 4px 2px; border: 0; border-radius: 10px; background: none; color: inherit; }
  :global(.dentro) .bars .m { background: none; border-radius: 10px; }
  .on, :global(.dentro) .bars .m.on { background: rgb(var(--tint) / 0.08); }
  .p { flex: 1; width: 100%; display: flex; align-items: flex-end; justify-content: center; gap: 2px; min-height: 0; border-bottom: 1px solid var(--line); }
  .p i { width: 40%; max-width: 22px; min-height: 2px; border-radius: 4px 4px 0 0; opacity: 0.55; }
  .on .p i { opacity: 1; }
  .l { font-size: min(11px, 2.5vw); color: var(--muted); }
  .on .l { color: var(--text); font-weight: 600; }
  .det { display: flex; flex-direction: column; gap: 2px; padding-top: 10px; border-top: 1px solid var(--line); }
  .cab { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 4px 12px; padding-bottom: 4px; font-size: 14px; font-weight: 600; }
</style>
