<script lang="ts">
  // Minha conta · Faturas pagas: quanto saiu da conta para pagar cartão, mês a mês.
  import FinGate from '../components/FinGate.svelte';
  import { din, rs } from '../lib/financas.svelte';
  import { curto, mesCurto } from '../lib/financas.ts';
  let { expanded = false }: { expanded?: boolean } = $props();

  const h = $derived(din.vista?.historico ?? []);
  const max = $derived(Math.max(1, ...h.map(x => x.faturas)));
  const agora = $derived(h.at(-1));
  const antes = $derived(h.slice(0, -1).filter(x => x.faturas > 0));
  const media = $derived(antes.length ? antes.reduce((a, x) => a + x.faturas, 0) / antes.length : 0);
</script>

<FinGate vazio={h.some(x => x.faturas) ? '' : 'Nenhuma fatura paga ainda.'}>
  {#if agora}
    <div class="w" class:x={expanded}>
      <div class="big"><span class="n mono">{rs(agora.faturas)}</span><span class="s">pagos em {mesCurto(agora.mes)}{media ? ` · média de ${rs(media, false)} nos meses anteriores` : ''}</span></div>
      <div class="bars">
        {#each h as x (x.mes)}
          <div class="m" class:on={x === agora}><span class="v mono">{din.oculto || !x.faturas ? '' : curto(x.faturas)}</span><span class="p"><i style="height:{(x.faturas / max) * 100}%"></i></span><span class="l">{mesCurto(x.mes).slice(0, 3)}</span></div>
        {/each}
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
  .bars { flex: 1; min-height: 7.5em; max-height: 420px; display: flex; gap: 8px; }
  .m { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 5px; }
  .v { min-height: 1.15em; font-size: 11px; line-height: 1.15; text-align: center; letter-spacing: -0.06em; }
  .p { flex: 1; width: 100%; max-width: 64px; display: flex; align-items: flex-end; min-height: 0; border-bottom: 1px solid var(--line); }
  .p i { width: 100%; min-height: 2px; border-radius: 6px 6px 0 0; background: var(--teal); opacity: 0.45; }
  .on .p i { opacity: 1; }
  .l { font-size: 11px; color: var(--muted); }
  .on .l { color: var(--text); font-weight: 600; }
  :global(.dentro) .p { border-bottom: 0; }
  :global(.dentro) .p i { border-radius: 7px; }
</style>
