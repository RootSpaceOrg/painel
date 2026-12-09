<script lang="ts">
  // Finanças · Transações agrupadas por dia, com a categoria dada pelo Claude. Tocar abre a correção.
  import { fin, loadFin, reloadFin, brl, limpaDesc, diaLabel } from '../lib/fin.svelte';
  import { finSet, type FinTx } from '../lib/api';

  let { expanded = false }: { expanded?: boolean } = $props();
  $effect(() => { loadFin(); });

  let busca = $state('');
  let edit = $state<{ id: string; category: number | null; empresa: boolean } | null>(null);

  const dias = $derived.by(() => {
    const q = busca.trim().toLowerCase();
    let t = q ? fin.txs.filter(x => `${x.nome ?? ''} ${x.descricao} ${x.grupo ?? ''} ${x.categoria ?? ''}`.toLowerCase().includes(q)) : fin.txs;
    if (!expanded) t = t.slice(0, 60);
    const out: { dia: string; txs: FinTx[] }[] = [];
    for (const x of t) {
      if (out.at(-1)?.dia !== x.data) out.push({ dia: x.data, txs: [] });
      out.at(-1)!.txs.push(x);
    }
    return out;
  });
  const grupos = $derived([...new Set(fin.cats.map(c => c.grupo))]);

  const open = (t: FinTx) => (edit = edit?.id === t.id ? null : { id: t.id, category: t.category_id, empresa: !!t.empresa });
  async function save() {
    if (!edit) return;
    await finSet(edit.id, edit.category, edit.empresa).catch(e => (fin.error = String(e)));
    edit = null;
    reloadFin();
  }
</script>

<div class="tx" class:x={expanded}>
  {#if expanded}<input bind:value={busca} placeholder="Buscar descrição ou categoria…" aria-label="Buscar transações" />{/if}
  <div class="list scroll">
    {#each dias as d (d.dia)}
      <div class="day label">{diaLabel(d.dia)}</div>
      {#each d.txs as t (t.id)}
        <div class="row-wrap" class:ign={t.ignorada} class:on={edit?.id === t.id}>
          <button class="it" title={t.descricao} onclick={() => open(t)} aria-expanded={edit?.id === t.id}>
            <span class="main">
              <span class="ds ellipsis">{#if t.pergunta}<i class="q" title="O Claude tem uma dúvida sobre esta"></i>{/if}{t.nome ?? limpaDesc(t.descricao)}</span>
              <span class="meta ellipsis">
                {#if t.ignorada}pagamento de fatura{:else}{t.categoria ?? 'sem categoria'}{/if}{#if t.total_parcelas} · {t.parcela}/{t.total_parcelas}{/if}{#if t.empresa} · <span class="emp">empresa</span>{/if}
              </span>
            </span>
            <span class="v mono" class:in={t.valor > 0}>{t.valor > 0 ? '+' : ''}{brl(Math.abs(t.valor))}</span>
          </button>
          {#if edit?.id === t.id}
            <div class="ed">
              <select bind:value={edit.category} aria-label="Categoria">
                <option value={null}>Sem categoria</option>
                {#each grupos as g}
                  <optgroup label={g}>{#each fin.cats.filter(c => c.grupo === g) as c}<option value={c.id}>{c.nome}</option>{/each}</optgroup>
                {/each}
              </select>
              <button class="tog" class:on={edit.empresa} aria-pressed={edit.empresa} onclick={() => edit && (edit.empresa = !edit.empresa)}>Empresa</button>
              <button class="primary" onclick={save}>Salvar</button>
            </div>
          {/if}
        </div>
      {/each}
    {:else}
      <div class="empty faint">{fin.error || 'Nenhuma transação ainda.'}</div>
    {/each}
  </div>
</div>

<style>
  .tx { height: 100%; display: flex; flex-direction: column; gap: 8px; min-height: 0; }
  .list { flex: 1; margin: 0 -6px; }
  .day { padding: 12px 8px 4px; }
  .day:first-child { padding-top: 0; }
  .row-wrap { border-radius: 10px; }
  .row-wrap.on { background: rgba(190, 240, 225, 0.05); }
  .ign { opacity: 0.4; }
  .it { width: 100%; display: flex; align-items: center; gap: 12px; padding: 5px 8px; text-align: left; border-radius: 10px; background: transparent; border-color: transparent; }
  .it:hover { background: rgba(190, 240, 225, 0.05); }
  .main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .ds { font-size: 13.5px; color: var(--text); }
  .x .ds { font-size: 15px; }
  .meta { font-size: 11.5px; color: var(--faint); }
  .emp { color: var(--amber); }
  .q { display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: var(--amber); margin-right: 7px; vertical-align: 2px; }
  .v { font-size: 13px; white-space: nowrap; color: var(--muted); }
  .v.in { color: var(--moss); }
  .ed { display: flex; gap: 8px; padding: 2px 8px 10px; flex-wrap: wrap; }
  .ed select { flex: 1; min-width: 140px; }
  .tog.on { background: rgba(232, 194, 124, 0.18); border-color: rgba(232, 194, 124, 0.5); color: var(--amber); }
  .empty { padding: 20px; text-align: center; font-size: 13px; }
</style>
