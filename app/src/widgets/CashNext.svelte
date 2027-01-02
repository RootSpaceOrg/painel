<script lang="ts">
  // Minha conta · Futuros: o dinheiro que já se sabe que vai entrar (o que os outros devem) e sair (faturas e Pix agendado), mês a mês. O que sai separa a sua parte da parte das outras pessoas. Tocar em um mês mostra de onde vem.
  import FinGate from '../components/FinGate.svelte';
  import TxIcon from '../components/TxIcon.svelte';
  import TxLine from '../components/TxLine.svelte';
  import { din, rs, semDados } from '../lib/financas.svelte';
  import { diaMes, mesCurto, mesLongo, type Previsao } from '../lib/financas.ts';
  let { expanded = false }: { expanded?: boolean } = $props();

  const p = $derived(din.vista?.previsto), ms = $derived(p ? p.meses.slice(0, expanded ? 12 : 6) : []);
  const maior = $derived(Math.max(1, ...ms.flatMap(m => [m.entra, m.sai])));
  let escolhido = $state('');
  const m = $derived(ms.find(x => x.mes === escolhido) ?? ms.find(x => x.entra || x.sai));
  const entram = $derived(m?.itens.filter(i => i.tipo === 'entra') ?? []), saem = $derived(m?.itens.filter(i => i.tipo === 'sai') ?? []);
  const parcelas = $derived(m ? (din.vista?.futuros.itens ?? []).filter(x => x.cartao && x.fatura === m.mes) : []);
  const corta = <T,>(xs: T[], n: number) => (expanded ? xs : xs.slice(0, n));
  const deOutros = (x: { sai_outros?: number }) => x.sai_outros ?? 0; // o que sai da conta, mas é de outras pessoas
  const semData = $derived(p?.sem_data ?? []), totalSem = $derived(semData.reduce((a, x) => a + x.valor, 0));
</script>

{#snippet linha(i: Previsao)}
  {#snippet dentro()}
    <TxIcon icone={i.icone} categoria={i.categoria} tipo={i.id ? 'gasto' : 'fatura'} />
    <span class="main"><span class="quebra">{i.quem ?? i.nome}</span><span class="s quebra">{[i.quem ? i.nome : i.data ? (i.id ? diaMes(i.data) : `vence ${diaMes(i.data)}`) : '', i.tipo === 'sai' && i.outros > 0 ? `${rs(i.outros)} de outras pessoas` : '', i.atrasada ? 'atrasado' : ''].filter(Boolean).join(' · ')}</span></span>
    <b class="mono" class:in={i.tipo === 'entra'} class:out={i.tipo === 'sai'}>{i.tipo === 'entra' ? '+' : ''}{rs(i.valor)}</b>
  {/snippet}
  {#if i.id}<button class="t" onclick={() => (din.aberta = i.id)}>{@render dentro()}</button>{:else}<div class="t">{@render dentro()}</div>{/if}
{/snippet}

<FinGate vazio={semDados() ? 'Nada do banco ainda.' : p?.meses.length || semData.length ? '' : 'Nada marcado para entrar ou sair.'}>
  {#if p}
    <div class="w">
      <div class="two">
        <div><span class="k"><i class="bin"></i>Vai entrar</span><b class="mono in">{rs(p.entra)}</b></div>
        <div><span class="k"><i class="bout"></i>Vai sair</span><b class="mono out">{rs(p.sai)}</b></div>
      </div>
      {#if deOutros(p) > 0}<div class="par"><span class="k"><i class="bout"></i>Sua parte <b class="mono">{rs(p.sai - deOutros(p))}</b></span><span class="k"><i class="bot"></i>De outras pessoas <b class="mono">{rs(deOutros(p))}</b></span></div>{/if}
      {#if ms.length}
        <div class="bars" role="group" aria-label="Meses">
          {#each ms as x (x.mes)}
            <button class="m" class:on={x.mes === m?.mes} aria-pressed={x.mes === m?.mes} aria-label="{mesLongo(x.mes)}: entra {rs(x.entra, false)}, sai {rs(x.sai, false)}, {rs(x.sai - deOutros(x), false)} seus" onclick={() => (escolhido = x.mes)}>
              <span class="p"><i class="bin" style="height:{(x.entra / maior) * 100}%"></i><i class="pilha" style="height:{(x.sai / maior) * 100}%"><u class="bot" style="flex:{deOutros(x)}"></u><u class="bout" style="flex:{x.sai - deOutros(x)}"></u></i></span><span class="l">{mesCurto(x.mes).slice(0, 3)}</span></button>
          {/each}
        </div>
      {/if}
      {#if m}
        <div class="det">
          <div class="cab"><span class="mes">{mesLongo(m.mes)}</span><span class="mono">{#if m.entra}<b class="in">+{rs(m.entra)}</b>{/if} {#if m.sai}<b class="out">−{rs(m.sai)}</b>{/if}</span></div>
          {#if deOutros(m) > 0}<span class="s">Do que sai, {rs(m.sai - deOutros(m))} {m.sai - deOutros(m) === 1 ? 'é seu' : 'são seus'} e {rs(deOutros(m))} de outras pessoas.</span>{/if}
          {#each corta(entram, 4) as i, n (n)}{@render linha(i)}{/each}
          {#if entram.length > 4 && !expanded}<span class="s">e mais {entram.length - 4} a receber</span>{/if}
          {#each corta(saem, 4) as i, n (n)}{@render linha(i)}{/each}
          {#if expanded && parcelas.length}<span class="s sub">Parcelas que ainda vão entrar nessas faturas</span>{#each parcelas as x (x.id)}<button class="t" onclick={() => (din.aberta = x.id)}><TxLine m={x} data /></button>{/each}{/if}
        </div>
      {/if}
      {#if semData.length}
        <div class="det"><div class="cab"><span>Sem data combinada</span><b class="mono in">{rs(totalSem)}</b></div>
          {#each corta(semData, 3) as i, n (n)}{@render linha(i)}{/each}
          {#if semData.length > 3 && !expanded}<span class="s">e mais {semData.length - 3}</span>{/if}
          <span class="s">Fica fora do gráfico. Toque em uma para dizer quando paga.</span></div>
      {/if}
      {#if expanded}<span class="s">Conta o que já está marcado: faturas inteiras, parcelas, Pix agendado e o que te devem. Salário e gastos novos não entram.</span>{/if}
    </div>
  {/if}
</FinGate>

<style>
  .w { height: 100%; display: flex; flex-direction: column; gap: 12px; min-height: 0; overflow-y: auto; }
  .w > * { flex: none; }
  .two { display: flex; gap: 8px 22px; flex-wrap: wrap; }
  .two > div { display: flex; flex-direction: column; gap: 2px; }
  .two b { font-size: 21px; font-weight: 400; }
  .k { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--muted); }
  .k i { width: 9px; height: 9px; border-radius: 3px; }
  .bin { background: var(--entra); }
  .bout { background: var(--sai); }
  .bot { background: color-mix(in srgb, var(--sai) 38%, transparent); } /* mesma cor do que sai, mais apagada */
  .par { display: flex; flex-wrap: wrap; gap: 4px 18px; margin-top: -4px; }
  .par b { color: var(--text); }
  .pilha { display: flex; flex-direction: column; overflow: hidden; }
  .pilha u { min-height: 0; }
  .in { color: var(--entra); }
  .out { color: var(--sai); }
  .s { font-size: 12px; color: var(--muted); }
  b { font-weight: 500; white-space: nowrap; letter-spacing: -0.04em; }
  .bars { height: 130px; display: flex; gap: 4px; }
  .m { flex: 1; min-width: 0; height: 100%; display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 4px 2px; border: 0; border-radius: 10px; background: none; color: inherit; }
  .on { background: rgb(var(--tint) / 0.08); }
  .p { flex: 1; width: 100%; display: flex; align-items: flex-end; justify-content: center; gap: 3px; min-height: 0; border-bottom: 1px solid var(--line); }
  .p i { width: 38%; max-width: 20px; border-radius: 4px 4px 0 0; opacity: 0.6; }
  .on .p i { opacity: 1; }
  .l { font-size: 11px; color: var(--muted); }
  .on .l { color: var(--text); font-weight: 600; }
  .det { display: flex; flex-direction: column; gap: 2px; padding-top: 10px; border-top: 1px solid var(--line); }
  .cab { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 4px 12px; padding-bottom: 4px; font-size: 14px; font-weight: 600; }
  .cab .mono { font-size: 13px; }
  .mes::first-letter { text-transform: uppercase; }
  .t { width: 100%; min-height: 44px; display: flex; align-items: center; gap: 10px; padding: 5px 0; border: 0; border-radius: 8px; background: none; color: inherit; font-size: 14px; text-align: left; }
  .t b { font-size: 13.5px; }
  .main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .sub { padding-top: 8px; }
  :global(.dentro) .p { border-bottom: 0; }
  :global(.dentro) .p i { border-radius: 7px; }
</style>
