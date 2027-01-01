<script lang="ts">
  // Minha conta · Futuros: parcelas dos próximos meses e Pix agendado. Nada disto está no gasto do mês ainda.
  import FinGate from '../components/FinGate.svelte';
  import TxLine from '../components/TxLine.svelte';
  import { din, rs, semDados } from '../lib/financas.svelte';
  import { mesLongo } from '../lib/financas.ts';
  let { expanded = false }: { expanded?: boolean } = $props();
  const f = $derived(din.vista?.futuros), max = $derived(Math.max(1, ...(f?.meses ?? []).map(m => m.total)));
  const meses = $derived(f ? (expanded ? f.meses : f.meses.slice(0, 6)) : []);
  let aberto = $state('');
</script>

<FinGate vazio={semDados() ? 'Nada do banco ainda.' : f?.itens.length ? '' : 'Nenhuma parcela nem Pix agendado pela frente.'}>
  {#if f}
    <div class="w">
      <div class="big"><span class="n mono">{rs(f.total)}</span><span class="s">ainda vai acontecer</span></div>
      {#if f.outros > 0}
        <div class="two">
          <div><span class="k"><i></i>Sua parte</span><b class="mono">{rs(f.minha)}</b></div>
          <div><span class="k"><i class="o"></i>De outras pessoas</span><b class="mono">{rs(f.outros)}</b></div>
        </div>
      {/if}
      <ul>
        {#each meses as m (m.mes)}
          <li>
            {#snippet cab()}<span class="mes">{mesLongo(m.mes)}</span><b class="mono">{rs(m.total)}</b><span class="seta" class:vira={aberto === m.mes} aria-hidden="true">›</span><span class="bar"><i style="width:{(m.minha / max) * 100}%"></i><i class="o" style="width:{(m.outros / max) * 100}%"></i></span>{/snippet}
            <button class="g" aria-expanded={aberto === m.mes} onclick={() => (aberto = aberto === m.mes ? '' : m.mes)}>{@render cab()}</button>
              {#if aberto === m.mes}<div class="ms">{#each f.itens.filter(x => x.data.startsWith(m.mes)) as x (x.id)}<div class="t"><TxLine m={x} data /></div>{/each}</div>{/if}
          </li>
        {/each}
      </ul>
      {#if f.meses.length > meses.length}<span class="s">e mais {f.meses.length - meses.length} meses</span>{/if}
      {#if f.pessoas.length}<div class="ps"><span class="s">Ainda vai vencer das outras pessoas</span>{#each expanded ? f.pessoas : f.pessoas.slice(0, 3) as p (p.quem)}<div class="l"><span class="quebra">{p.quem}</span><b class="mono">{rs(p.valor)}</b></div>{/each}</div>{/if}
    </div>
  {/if}
</FinGate>

<style>
  .w { height: 100%; display: flex; flex-direction: column; gap: 12px; min-height: 0; overflow-y: auto; }
  .big { display: flex; flex-direction: column; }
  .n { font-size: 30px; font-weight: 300; line-height: 1.1; letter-spacing: -0.05em; overflow-wrap: anywhere; }
  .s { font-size: 12px; color: var(--muted); }
  .two { display: flex; gap: 8px 22px; flex-wrap: wrap; }
  .two > div { display: flex; flex-direction: column; gap: 2px; }
  .two b { font-size: 16px; }
  .k { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--muted); }
  .k i { width: 9px; height: 9px; border-radius: 3px; background: var(--teal); }
  ul { flex: none; list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 11px; }
  .g { width: 100%; display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: baseline; gap: 5px 10px; padding: 0; border: 0; border-radius: 8px; background: none; color: inherit; font-size: 13.5px; text-align: left; }
  .seta { width: 8px; font-size: 16px; line-height: 1; text-align: center; color: var(--muted); transition: transform 0.15s; }
  .vira { transform: rotate(90deg); }
  .mes::first-letter { text-transform: uppercase; }
  b { font-weight: 500; white-space: nowrap; letter-spacing: -0.03em; }
  .bar { grid-column: 1 / -1; display: flex; gap: 1px; height: 6px; border-radius: 3px; background: rgb(var(--tint) / 0.08); overflow: hidden; }
  .bar i { background: var(--teal); }
  .bar .o, .k .o { background: var(--amber); }
  .ms { margin: 8px 0 4px; padding: 4px 10px; border-radius: 12px; background: rgb(var(--tint) / 0.06); }
  .t { display: flex; align-items: center; gap: 10px; padding: 7px 0; }
  .ps { display: flex; flex-direction: column; gap: 6px; padding-top: 10px; border-top: 1px solid var(--line); }
  .l { display: flex; justify-content: space-between; gap: 12px; font-size: 13.5px; }
</style>
