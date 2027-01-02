<script lang="ts">
  // Investimentos · Carteira: cada investimento, do maior para o menor, com quanto ganhou ou perdeu. Tocar abre os detalhes.
  import FinGate from '../components/FinGate.svelte';
  import InvRow from '../components/InvRow.svelte';
  import { din, rs } from '../lib/financas.svelte';
  import { diaMes, ganho } from '../lib/financas.ts';
  let { expanded = false }: { expanded?: boolean } = $props();
  const inv = $derived(din.vista?.investido);
  let tudo = $state(false);
  const lista = $derived(inv ? (expanded || tudo ? inv.ativos : inv.ativos.slice(0, 7)) : []), resto = $derived(inv?.ativos.slice(lista.length) ?? []);
  const gs = $derived(lista.map(ganho)), compra = $derived(gs.some(g => g?.compra)), historia = $derived(gs.some(g => g && !g.compra));
  const nota = $derived(!inv ? '' : compra && !historia && lista.some(a => !ganho(a)) ? 'O ganho é desde a compra, nos que o banco informa o preço dela.' : compra && historia ? `O ganho é desde a compra quando o banco informa o preço dela. Nos outros, desde ${diaMes(inv.desde!)}.` : historia ? `O ganho é desde ${diaMes(inv.desde!)}: o banco não informa o preço de compra.` : compra ? 'O ganho é desde a compra.' : '');
</script>

<FinGate vazio={inv?.ativos.length ? '' : 'Nenhum investimento ainda.'}>
  {#if inv}
    <div class="w">
      <div>{#each lista as a (a.id)}<InvRow {a} />{/each}</div>
      {#if resto.length}<button class="mais" onclick={() => (tudo = true)}>Ver mais {resto.length}, {rs(resto.reduce((a, x) => a + x.saldo, 0))}</button>{/if}
      {#if nota}<span class="s">{nota}</span>{/if}
    </div>
  {/if}
</FinGate>

<style>
  .w { height: 100%; display: flex; flex-direction: column; gap: 10px; min-height: 0; overflow-y: auto; }
  .w > * { flex: none; }
  .s { font-size: 12px; color: var(--muted); }
  .mais { align-self: flex-start; min-height: 32px; padding: 4px 10px; border: 0; border-radius: 10px; background: rgb(var(--tint) / 0.07); color: var(--muted); font-size: 12px; }
</style>
