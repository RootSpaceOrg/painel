<script lang="ts">
  // Minha conta · Fatura do cartão: quanto é, e quanto dela é seu de verdade.
  import FinBars from '../components/FinBars.svelte';
  import FinGate from '../components/FinGate.svelte';
  import FinModes from '../components/FinModes.svelte';
  import { din, rs } from '../lib/financas.svelte';
  import { diaMes, mesLongo, noModo, type Modo } from '../lib/financas.ts';
  let { expanded = false, controle = true }: { expanded?: boolean; controle?: boolean } = $props();

  let ciclo = $state(''), daqui = $state<Modo>('meu');
  const modo = $derived(controle ? daqui : din.modo); // no celular vale o controle do topo
  const fs = $derived(din.vista?.faturas ?? []);
  const i = $derived(Math.max(0, fs.findIndex(f => f.ciclo === (ciclo || din.vista?.ciclo))));
  const f = $derived(fs[i]);
  const porCat = $derived(f ? f.gastos.reduce((a, g) => a + noModo(g, modo), 0) : 0);
  const pct = $derived(f && f.total > 0 ? Math.min(100, Math.max(0, (f.outros / f.total) * 100)) : 0);
  const quando = $derived(!f?.vence ? '' : f.vence < din.vista!.hoje ? `venceu em ${diaMes(f.vence)}` : `vence em ${diaMes(f.vence)}`);
</script>

<FinGate vazio={fs.length ? '' : 'Nenhuma fatura ainda.'}>
  {#if f}
    <div class="w" class:x={expanded}>
      <div class="nav">
        <button class="ghost icon" aria-label="Fatura anterior" disabled={i >= fs.length - 1} onclick={() => (ciclo = fs[i + 1].ciclo)}>‹</button>
        <span>{mesLongo(f.ciclo)}</span>
        <button class="ghost icon" aria-label="Próxima fatura" disabled={i <= 0} onclick={() => (ciclo = fs[i - 1].ciclo)}>›</button>
      </div>
      <div class="big"><span class="n mono">{rs(f.total)}</span><span class="s">{f.aberta ? 'em aberto' : 'fechada'}{quando ? `, ${quando}` : ''}</span></div>
      <div class="bar" aria-hidden="true"><i style="width:{100 - pct}%"></i><i class="o" style="width:{pct}%"></i></div>
      <div class="two">
        <div><span class="k"><i></i>Sua parte</span><b class="mono">{rs(f.minha)}</b></div>
        <div><span class="k"><i class="o"></i>De outras pessoas</span><b class="mono">{rs(f.outros)}</b></div>
      </div>
      {#if f.outros > 0}<span class="s">{f.recebido >= f.outros - 0.005 ? 'Tudo isso já voltou por Pix.' : f.recebido > 0 ? `Já voltaram ${rs(f.recebido)} por Pix.` : 'Ainda não voltou nada por Pix.'}</span>{/if}
      {#if f.a_vir > 0 && f.a_vir < f.total}<span class="s">Inclui {rs(f.a_vir)} de parcelas que ainda vão entrar.</span>{/if}
      {#if f.cartoes.length > 1 || expanded}
        <ul>{#each f.cartoes as c}<li><span class="quebra">{c.nome} <span class="muted">{c.final}</span></span><b class="mono">{rs(c.total)}</b></li>{/each}</ul>
      {/if}
      {#if expanded && f.pessoas.length}
        <ul>{#each f.pessoas as p (p.quem)}<li><span class="quebra">{p.quem} <span class="muted">{p.falta <= 0 ? 'já acertou' : p.recebido > 0 ? `falta ${rs(p.falta)}` : ''}</span></span><b class="mono">{rs(p.valor)}</b></li>{/each}</ul>
      {/if}
      {#if expanded && f.gastos.length}
        <div class="cats">{#if controle}<FinModes bind:modo={daqui} />{/if}<b class="mono t">{rs(porCat)}</b><FinBars gs={f.gastos} {modo} expanded /></div>
      {/if}
    </div>
  {/if}
</FinGate>

<style>
  .w { height: 100%; display: flex; flex-direction: column; gap: 10px; min-height: 0; overflow-y: auto; }
  .cats { display: flex; flex-direction: column; gap: 12px; padding-top: 12px; border-top: 1px solid var(--line); }
  .t { font-size: 22px; font-weight: 400; letter-spacing: -0.04em; }
  .nav { display: flex; align-items: center; gap: 4px; font-size: 14px; margin-left: -8px; }
  .nav span::first-letter { text-transform: uppercase; }
  .icon { font-size: 18px; color: var(--muted); }
  .big { display: flex; flex-direction: column; }
  .n { font-size: 32px; font-weight: 600; font-variant-numeric: normal; line-height: 1.1; letter-spacing: -0.04em; overflow-wrap: anywhere; }
  .x .n { font-size: 46px; }
  .s { font-size: 12px; color: var(--muted); }
  .bar { display: flex; gap: 2px; height: 10px; }
  .bar i { border-radius: 5px; background: var(--teal); transition: width 0.4s; }
  .bar .o, .k .o { background: var(--amber); }
  .two { display: flex; gap: 8px 22px; flex-wrap: wrap; }
  .two > div { display: flex; flex-direction: column; gap: 2px; }
  .two b { font-size: 16px; font-weight: 500; letter-spacing: -0.04em; }
  .k { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--muted); }
  .k i { width: 9px; height: 9px; border-radius: 3px; background: var(--teal); }
  ul { list-style: none; margin: 0; padding: 10px 0 0; border-top: 1px solid var(--line); display: flex; flex-direction: column; gap: 8px; font-size: 13px; flex: none; }
  li { display: flex; justify-content: space-between; gap: 12px; }
  li b { font-weight: 500; white-space: nowrap; letter-spacing: -0.03em; }
</style>
