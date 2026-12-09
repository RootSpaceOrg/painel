<script lang="ts">
  // Finanças · Perguntas: o que o Claude não soube categorizar. Um toque responde.
  import { fin, loadFin, reloadFin, brl, dataCurta } from '../lib/fin.svelte';
  import { finAnswer } from '../lib/api';

  let { expanded = false }: { expanded?: boolean } = $props();
  $effect(() => { loadFin(); });

  const opts = (o: string): { label: string }[] => { try { return JSON.parse(o); } catch { return []; } };
  async function answer(id: number, i: number) {
    await finAnswer(id, i).catch(e => (fin.error = String(e)));
    reloadFin();
  }
</script>

<div class="ask" class:x={expanded}>
  {#each fin.questions as q (q.id)}
    <div class="q">
      <div class="row"><span class="grow ellipsis tx">{q.descricao}</span><span class="mono faint">{dataCurta(q.data)} · {brl(q.valor)}</span></div>
      <div class="p">{q.pergunta}</div>
      <div class="opts">{#each opts(q.opcoes) as o, i}<button onclick={() => answer(q.id, i)}>{o.label}</button>{/each}</div>
    </div>
  {:else}
    <div class="none faint">Nenhuma dúvida pendente.</div>
  {/each}
</div>

<style>
  .ask { height: 100%; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; }
  .q { display: flex; flex-direction: column; gap: 6px; padding-bottom: 10px; border-bottom: 1px solid var(--line); }
  .tx { font-size: 12.5px; font-weight: 500; }
  .mono { font-size: 11.5px; }
  .p { font-size: 13px; color: var(--muted); }
  .x .p { font-size: 15px; }
  .opts { display: flex; flex-wrap: wrap; gap: 6px; }
  .opts button { padding: 5px 10px; font-size: 12.5px; border-radius: 999px; }
  .none { height: 100%; display: grid; place-items: center; font-size: 13px; }
</style>
