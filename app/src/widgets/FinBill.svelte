<script lang="ts">
  // Finanças · Fatura: total do ciclo no cartão, quanto é da empresa, vencimento e conta corrente.
  import { fin, loadFin, reloadFin, brl, cicloLabel } from '../lib/fin.svelte';
  import { today } from '../lib/util';

  let { expanded = false }: { expanded?: boolean } = $props();
  $effect(() => { loadFin(); });

  const s = $derived(fin.summary);
  const total = $derived(s?.fatura?.total ?? 0);
  const empresa = $derived(s?.fatura?.empresa ?? 0);
  const idx = $derived(s ? s.ciclos.indexOf(s.ciclo) : -1);
  function go(d: number) {
    if (!s) return;
    const c = s.ciclos[idx - d]; // ciclos vêm do mais novo para o mais antigo
    if (c) { fin.ciclo = c; reloadFin(); }
  }
  const dias = (d: string) => Math.round((new Date(d).getTime() - new Date(today()).getTime()) / 86_400_000);
  const expira = $derived(s?.consentimento_expira ? dias(s.consentimento_expira) : null);
</script>

{#if fin.error}
  <div class="msg faint">{fin.error}</div>
{:else if s}
  <div class="bill" class:x={expanded}>
    <div class="row nav">
      <button class="ghost icon" aria-label="Fatura anterior" disabled={idx >= s.ciclos.length - 1} onclick={() => go(-1)}>‹</button>
      <span class="label grow">Fatura {cicloLabel(s.ciclo)}</span>
      <button class="ghost icon" aria-label="Próxima fatura" disabled={idx <= 0} onclick={() => go(1)}>›</button>
    </div>
    <div class="total mono">{brl(total)}</div>
    <div class="split">
      <div><span class="faint">Pessoal</span><b class="mono">{brl(total - empresa)}</b></div>
      <div><span class="faint">Empresa</span><b class="mono emp">{brl(empresa)}</b></div>
    </div>
    <div class="bar" aria-hidden="true"><i style="width:{total > 0 ? (empresa / total) * 100 : 0}%"></i></div>
    <ul class="cards">
      {#each s.cartoes as k}
        <li class="row"><span class="grow ellipsis">{k.nome.replace(/^itau\s*(uniclass)?\s*/i, '')} <span class="faint mono">·{k.numero}</span></span>
          {#if k.vencimento}<span class="faint mono">{k.vencimento.slice(8, 10)}/{k.vencimento.slice(5, 7)}</span>{/if}
          <span class="mono">{brl(k.total)}</span></li>
      {/each}
    </ul>
    <div class="info faint">
      {#if s.fatura?.pendentes}<span>{s.fatura.pendentes} pendente{s.fatura.pendentes > 1 ? 's' : ''}</span>{/if}
      {#if s.conta && (s.conta.entradas || s.conta.saidas)}
        <span>Conta: <span class="in mono">+{brl(s.conta.entradas)}</span> · <span class="mono">−{brl(s.conta.saidas)}</span></span>
      {/if}
    </div>
    {#if expira !== null && expira <= 30}
      <div class="warn">Autorização do Itaú expira em {expira} dia{expira === 1 ? '' : 's'}: renove no MeuPluggy.</div>
    {/if}
    {#if s.ultimo_sync}<div class="sync faint">Sync {s.ultimo_sync.slice(8, 10)}/{s.ultimo_sync.slice(5, 7)} {s.ultimo_sync.slice(11, 16)}</div>{/if}
  </div>
{/if}

<style>
  .bill { height: 100%; display: flex; flex-direction: column; gap: 8px; min-height: 0; }
  .nav { margin-top: -6px; }
  .nav button { width: 26px; height: 26px; font-size: 18px; }
  .total { font-size: 34px; font-weight: 300; letter-spacing: -0.02em; }
  .x .total { font-size: 56px; }
  .split { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .split div { display: flex; flex-direction: column; font-size: 12px; }
  .split b { font-size: 16px; font-weight: 500; }
  .emp { color: var(--amber); }
  .bar { height: 6px; border-radius: 3px; background: rgba(127, 224, 208, 0.25); overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--amber); }
  .cards { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; font-size: 12.5px; overflow-y: auto; min-height: 0; }
  .cards li { gap: 10px; }
  .info { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 12px; }
  .in { color: var(--moss); }
  .warn { font-size: 12px; color: var(--amber); }
  .sync { margin-top: auto; font-size: 11px; }
  .msg { height: 100%; display: grid; place-items: center; text-align: center; font-size: 13px; padding: 8px; }
</style>
