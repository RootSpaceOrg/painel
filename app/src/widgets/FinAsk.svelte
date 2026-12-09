<script lang="ts">
  // Finanças · Dúvidas do Claude: uma por vez, resposta com um toque; ‹ › pula.
  import { fin, loadFin, reloadFin, brl, dataCurta, limpaDesc } from '../lib/fin.svelte';
  import { finAnswer } from '../lib/api';

  let { expanded = false }: { expanded?: boolean } = $props();
  $effect(() => { loadFin(); });

  let i = $state(0);
  const n = $derived(fin.questions.length);
  const q = $derived(fin.questions[Math.min(i, n - 1)]);
  const opts = (o: string): { label: string }[] => { try { return JSON.parse(o); } catch { return []; } };
  let busy = $state(false);
  async function answer(id: number, k: number) {
    busy = true;
    await finAnswer(id, k).catch(e => (fin.error = String(e)));
    await reloadFin();
    busy = false;
    if (i >= fin.questions.length) i = 0;
  }
</script>

{#if q}
  <div class="ask" class:x={expanded}>
    <div class="head">
      <span class="faint mono cnt grow">{Math.min(i, n - 1) + 1} de {n}</span>
      <button class="ghost icon" aria-label="Anterior" disabled={i === 0} onclick={() => i--}>‹</button>
      <button class="ghost icon" aria-label="Próxima" disabled={i >= n - 1} onclick={() => i++}>›</button>
    </div>
    <div class="tx">
      <span class="ellipsis">{limpaDesc(q.descricao)}</span>
      <span class="mono faint">{dataCurta(q.data)} · {brl(Math.abs(q.valor))}</span>
    </div>
    <p class="p">{q.pergunta}</p>
    <div class="opts">
      {#each opts(q.opcoes) as o, k}<button disabled={busy} onclick={() => answer(q.id, k)}>{o.label}</button>{/each}
    </div>
  </div>
{:else}
  <div class="none faint">Nenhuma dúvida pendente.</div>
{/if}

<style>
  .ask { height: 100%; display: flex; flex-direction: column; gap: 8px; min-height: 0; }
  .head { display: flex; align-items: center; gap: 2px; margin: -6px -6px -4px 0; }
  .cnt { font-size: 11px; margin-right: 4px; }
  .head button { width: 26px; height: 26px; font-size: 16px; }
  .tx { display: flex; justify-content: space-between; gap: 10px; font-size: 13px; font-weight: 500; }
  .tx .mono { font-size: 12px; font-weight: 400; white-space: nowrap; }
  .p { margin: 0; font-size: 13px; color: var(--muted); overflow-y: auto; min-height: 0; }
  .x .p { font-size: 16px; }
  .opts { display: flex; flex-wrap: wrap; gap: 6px; margin-top: auto; }
  .opts button { padding: 5px 12px; font-size: 12.5px; border-radius: 999px; }
  .none { height: 100%; display: grid; place-items: center; font-size: 13px; }
</style>
