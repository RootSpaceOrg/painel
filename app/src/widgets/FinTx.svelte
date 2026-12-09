<script lang="ts">
  // Finanças · Últimas transações com a categoria dada pelo Claude. Tocar abre a correção (categoria / empresa).
  import { fin, loadFin, reloadFin, brl, dataCurta, catLabel } from '../lib/fin.svelte';
  import { finSet, type FinTx } from '../lib/api';

  let { expanded = false }: { expanded?: boolean } = $props();
  $effect(() => { loadFin(); });

  let busca = $state('');
  let edit = $state<{ id: string; category: number | null; empresa: boolean } | null>(null);

  const lista = $derived.by(() => {
    const q = busca.trim().toLowerCase();
    const t = q ? fin.txs.filter(x => `${x.descricao} ${x.grupo ?? ''} ${x.categoria ?? ''}`.toLowerCase().includes(q)) : fin.txs;
    return expanded ? t : t.slice(0, 40);
  });
  const grupos = $derived([...new Set(fin.cats.map(c => c.grupo))]);

  const open = (t: FinTx) => (edit = edit?.id === t.id ? null : { id: t.id, category: t.category_id, empresa: !!t.empresa });
  async function save() {
    if (!edit) return;
    await finSet(edit.id, edit.category, edit.empresa).catch(e => (fin.error = String(e)));
    edit = null;
    reloadFin();
  }
  const por = (t: FinTx) => (t.categorizada_por === 'usuario' ? 'você' : t.categorizada_por === 'regra' ? 'regra' : t.categorizada_por === 'claude' ? 'Claude' : '');
</script>

<div class="tx" class:x={expanded}>
  {#if expanded}<input bind:value={busca} placeholder="Buscar descrição ou categoria…" aria-label="Buscar transações" />{/if}
  <ul class="scroll">
    {#each lista as t (t.id)}
      <li class:ign={t.ignorada}>
        <button class="it" onclick={() => open(t)} aria-expanded={edit?.id === t.id}>
          <span class="d mono faint">{dataCurta(t.data)}</span>
          <span class="grow col0">
            <span class="ds ellipsis">{t.descricao}{#if t.total_parcelas}<small class="faint"> {t.parcela}/{t.total_parcelas}</small>{/if}</span>
            <span class="cat ellipsis" class:none={!t.categoria} title={por(t) ? `por ${por(t)}` : ''}>
              {#if t.ignorada}pagamento de fatura{:else}{catLabel(t)}{/if}
              {#if t.pergunta}<b class="q" title="Claude perguntou">?</b>{/if}
              {#if t.empresa}<b class="emp">empresa</b>{/if}
            </span>
          </span>
          <span class="v mono" class:in={t.valor > 0}>{brl(t.valor)}</span>
        </button>
        {#if edit?.id === t.id}
          <div class="ed row">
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
      </li>
    {:else}
      <li class="empty faint">{fin.error || 'Nenhuma transação ainda.'}</li>
    {/each}
  </ul>
</div>

<style>
  .tx { height: 100%; display: flex; flex-direction: column; gap: 8px; min-height: 0; }
  ul { list-style: none; margin: 0; padding: 0; flex: 1; display: flex; flex-direction: column; gap: 2px; }
  .it { width: 100%; display: flex; align-items: center; gap: 10px; padding: 6px 8px; text-align: left; border-radius: 10px; background: transparent; border-color: transparent; }
  .it:hover { background: rgba(190, 240, 225, 0.05); }
  .ign { opacity: 0.45; }
  .d { font-size: 11.5px; width: 38px; }
  .col0 { display: flex; flex-direction: column; }
  .ds { font-size: 13.5px; }
  .x .ds { font-size: 15px; }
  .cat { font-size: 11.5px; color: var(--teal); display: flex; gap: 6px; align-items: center; }
  .cat.none { color: var(--faint); }
  .q { color: var(--amber); font-weight: 700; }
  .emp { color: var(--amber); font-weight: 500; font-size: 10.5px; border: 1px solid rgba(232, 194, 124, 0.4); border-radius: 999px; padding: 0 6px; }
  .v { font-size: 13.5px; white-space: nowrap; }
  .v.in { color: var(--moss); }
  .ed { padding: 4px 8px 10px 56px; flex-wrap: wrap; }
  .ed select { flex: 1; min-width: 140px; }
  .tog.on { background: rgba(232, 194, 124, 0.18); border-color: rgba(232, 194, 124, 0.5); color: var(--amber); }
  .empty { padding: 20px; text-align: center; font-size: 13px; }
</style>
