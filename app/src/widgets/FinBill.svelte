<script lang="ts">
  // Finanças · Fatura: total do ciclo (mês de vencimento), pessoal vs empresa e quanto cada cartão soma.
  import { fin, loadFin, reloadFin, brl, cicloLabel } from '../lib/fin.svelte';
  import { today } from '../lib/util';

  let { expanded = false }: { expanded?: boolean } = $props();
  $effect(() => { loadFin(); });

  const s = $derived(fin.summary);
  const total = $derived(s?.fatura?.total ?? 0);
  const empresa = $derived(s?.fatura?.empresa ?? 0);
  const idx = $derived(s ? s.ciclos.indexOf(s.ciclo) : -1);
  function go(d: number) {
    const c = s?.ciclos[idx - d]; // ciclos vêm do mais novo para o mais antigo
    if (c) { fin.ciclo = c; reloadFin(); }
  }
  const dias = (d: string) => Math.round((new Date(d).getTime() - new Date(today()).getTime()) / 86_400_000);
  const expira = $derived(s?.consentimento_expira ? dias(s.consentimento_expira) : null);
  const nomeCartao = (n: string) => n.replace(/^ita[uú]\s*(uniclass)?\s*/i, '');
</script>

{#if fin.error}
  <div class="msg faint">{fin.error}</div>
{:else if s}
  <div class="bill" class:x={expanded}>
    <div class="top">
      <div class="nav">
        <button class="ghost icon" aria-label="Fatura anterior" disabled={idx >= s.ciclos.length - 1} onclick={() => go(-1)}>‹</button>
        <span class="mes">{cicloLabel(s.ciclo)}</span>
        <button class="ghost icon" aria-label="Próxima fatura" disabled={idx <= 0} onclick={() => go(1)}>›</button>
      </div>
      <div class="total mono">{brl(total)}</div>
      <div class="bar" aria-hidden="true"><i style="width:{total > 0 ? (empresa / total) * 100 : 0}%"></i></div>
      <div class="legend">
        <span><i class="dot p"></i>Pessoal <b class="mono">{brl(total - empresa)}</b></span>
        <span><i class="dot e"></i>Empresa <b class="mono">{brl(empresa)}</b></span>
      </div>
    </div>

    {#if s.cartoes.length}
      <ul class="cards">
        {#each s.cartoes as k}
          <li>
            <span class="grow ellipsis">{nomeCartao(k.nome)} <span class="faint">{k.numero}</span></span>
            {#if k.vencimento}<span class="venc faint">vence {k.vencimento.slice(8, 10)}</span>{/if}
            <span class="mono">{brl(k.total)}</span>
          </li>
        {/each}
      </ul>
    {/if}

    <div class="foot faint">
      {#if expira !== null && expira <= 30}<span class="warn">Autorização do Itaú expira em {expira} d: renove no MeuPluggy</span>
      {:else if s.ultimo_sync}<span>Atualizado {s.ultimo_sync.slice(8, 10)}/{s.ultimo_sync.slice(5, 7)} {s.ultimo_sync.slice(11, 16)}</span>{/if}
    </div>
  </div>
{/if}

<style>
  .bill { height: 100%; display: flex; flex-direction: column; gap: 14px; min-height: 0; }
  .top { display: flex; flex-direction: column; gap: 8px; }
  .nav { display: flex; align-items: center; gap: 2px; margin: -8px 0 -4px -8px; }
  .nav button { width: 28px; height: 28px; font-size: 18px; color: var(--muted); }
  .mes { font-size: 13px; color: var(--muted); min-width: 52px; text-align: center; }
  .total { font-size: 38px; font-weight: 600; font-variant-numeric: normal; letter-spacing: -0.02em; line-height: 1.05; }
  .x .total { font-size: 60px; }
  .bar { height: 5px; border-radius: 3px; background: var(--teal); opacity: 0.85; overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--amber); }
  .legend { display: flex; gap: 16px; font-size: 12px; color: var(--muted); }
  .legend b { color: var(--text); font-weight: 500; margin-left: 4px; }
  .dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 6px; vertical-align: 1px; }
  .dot.p { background: var(--teal); }
  .dot.e { background: var(--amber); }
  .cards { list-style: none; margin: 0; padding: 10px 0 0; border-top: 1px solid var(--line); display: flex; flex-direction: column; gap: 6px; font-size: 13px; overflow-y: auto; min-height: 0; }
  .cards li { display: flex; align-items: baseline; gap: 10px; }
  .venc { font-size: 11.5px; }
  .foot { margin-top: auto; font-size: 11px; }
  .warn { color: var(--amber); }
  .msg { height: 100%; display: grid; place-items: center; text-align: center; font-size: 13px; padding: 8px; }
</style>
