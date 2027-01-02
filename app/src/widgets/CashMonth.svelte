<script lang="ts">
  // Minha conta · Entradas e saídas: o dinheiro que passou pela conta no mês. Transferência entre contas suas e aplicação ficam de fora.
  import FinGate from '../components/FinGate.svelte';
  import FinMonth from '../components/FinMonth.svelte';
  import { din, rs, semDados } from '../lib/financas.svelte';
  import { mesCurto } from '../lib/financas.ts';
  let { expanded = false }: { expanded?: boolean } = $props();

  const v = $derived(din.vista), c = $derived(v?.caixa);
  const maior = $derived(Math.max(1, ...(v?.historico ?? []).flatMap(h => [h.entrou, h.saiu])));
  const nomes = { trabalho: 'Trabalho', reembolsos: 'Devoluções', rendimentos: 'Rendimentos', outras: 'Outras' };
</script>

<FinGate vazio={semDados() ? 'Nada do banco ainda.' : ''}>
  {#if v && c}
    <div class="w" class:x={expanded}>
      <FinMonth />
      <div class="big"><span class="n mono {c.sobra < 0 ? 'tsai' : 'tentra'}">{rs(Math.abs(c.sobra))}</span><span class="s">{c.sobra < 0 ? 'saiu a mais do que entrou' : 'sobrou no mês'}</span></div>
      <div class="two">
        <div><span class="k"><i class="in"></i>Entrou</span><b class="mono tentra">{rs(c.entrou)}</b></div>
        <div><span class="k"><i class="out"></i>Saiu</span><b class="mono tsai">{rs(c.saiu)}</b></div>
      </div>
      {#if expanded}
        <ul class="det">
          {#each Object.entries(c.entradas).filter(([, x]) => x) as [k, x]}<li><span>{nomes[k as keyof typeof nomes]}</span><b class="mono tentra">+ {rs(x)}</b></li>{/each}
          {#if c.saidas.faturas}<li><span>Faturas de cartão</span><b class="mono tsai">− {rs(c.saidas.faturas)}</b></li>{/if}
          {#if c.saidas.outras}<li><span>Pix, boletos e débito</span><b class="mono tsai">− {rs(c.saidas.outras)}</b></li>{/if}
          {#if c.guardou}<li class="muted"><span>{c.guardou > 0 ? 'Foi para investimentos' : 'Voltou de investimentos'}</span><b class="mono">{rs(Math.abs(c.guardou))}</b></li>{/if}
        </ul>
      {/if}
      {#if v.historico.length > 1}
        <div class="bars" role="img" aria-label={v.historico.map(h => `${mesCurto(h.mes)}: entrou ${rs(h.entrou, false)}, saiu ${rs(h.saiu, false)}`).join('; ')}>
          {#each v.historico as h (h.mes)}
            <div class="m" class:on={h.mes === v.mes}><span class="p"><i class="in" style="height:{(h.entrou / maior) * 100}%"></i><i class="out" style="height:{(h.saiu / maior) * 100}%"></i></span><span class="l">{mesCurto(h.mes).slice(0, 3)}</span></div>
          {/each}
        </div>
      {/if}
      {#if v.saldo !== null}<span class="foot">Saldo na conta: <b class="mono">{rs(v.saldo)}</b></span>{/if}
    </div>
  {/if}
</FinGate>

<style>
  .w { height: 100%; display: flex; flex-direction: column; gap: 10px; min-height: 0; }
  .big { display: flex; flex-direction: column; }
  .n { font-size: 32px; font-weight: 600; font-variant-numeric: normal; line-height: 1.1; letter-spacing: -0.04em; overflow-wrap: anywhere; }
  .x .n { font-size: 46px; }
  .tentra { color: var(--entra); }
  .tsai { color: var(--sai); }
  .s, .foot { font-size: 12px; color: var(--muted); }
  .foot b { color: var(--text); font-weight: 500; }
  .two { display: flex; gap: 8px 22px; flex-wrap: wrap; }
  .two > div { display: flex; flex-direction: column; gap: 2px; }
  .two b { font-size: 16px; font-weight: 500; letter-spacing: -0.04em; }
  .k { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--muted); }
  .k i { width: 9px; height: 9px; border-radius: 3px; }
  .in { background: var(--entra); }
  .out { background: var(--sai); }
  .bars { flex: 1; min-height: 78px; max-height: 260px; display: flex; gap: 6px; }
  .m { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 5px; }
  .p { flex: 1; width: 100%; display: flex; align-items: flex-end; justify-content: center; gap: 3px; min-height: 0; border-bottom: 1px solid var(--line); }
  .p i { width: 38%; max-width: 20px; min-height: 2px; border-radius: 4px 4px 0 0; opacity: 0.55; }
  .on .p i { opacity: 1; }
  .l { font-size: 11px; color: var(--muted); }
  .on .l { color: var(--text); font-weight: 600; }
  .det { list-style: none; margin: 0; padding: 10px 0; border-block: 1px solid var(--line); display: flex; flex-direction: column; gap: 8px; font-size: 14px; }
  .det li { display: flex; justify-content: space-between; gap: 12px; }
  .det b { font-weight: 500; white-space: nowrap; letter-spacing: -0.03em; }
  :global(.dentro) .p { border-bottom: 0; }
  :global(.dentro) .p i { border-radius: 7px; }
</style>
