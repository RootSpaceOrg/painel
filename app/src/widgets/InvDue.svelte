<script lang="ts">
  // Investimentos · Vencimentos: quando cada renda fixa devolve o dinheiro, da mais próxima para a mais distante.
  import FinGate from '../components/FinGate.svelte';
  import InvRow from '../components/InvRow.svelte';
  import { din } from '../lib/financas.svelte';
  import { parseDay } from '../lib/util';
  let { expanded = false }: { expanded?: boolean } = $props();
  const hoje = $derived(din.vista?.hoje ?? '');
  const xs = $derived((din.vista?.investido.ativos ?? []).filter(a => a.vencimento && a.vencimento >= hoje).sort((a, b) => a.vencimento!.localeCompare(b.vencimento!)));
  let tudo = $state(false);
  const lista = $derived(expanded || tudo ? xs : xs.slice(0, 5));
  function falta(d: string) {
    const dias = Math.round((parseDay(d).getTime() - parseDay(hoje).getTime()) / 864e5), meses = Math.round(dias / 30.44), anos = dias / 365.25;
    return dias === 0 ? 'hoje' : dias === 1 ? 'amanhã' : dias < 45 ? `em ${dias} dias` : meses < 24 ? `em ${meses} meses` : `em ${anos.toLocaleString('pt-BR', { maximumFractionDigits: anos < 10 ? 1 : 0 })} anos`;
  }
</script>

<FinGate vazio={xs.length ? '' : 'Nenhum investimento com data de vencimento.'}>
  <div class="w">
    <div>{#each lista as a (a.id)}<InvRow {a} sub="{a.vencimento!.split('-').reverse().join('/')}, {falta(a.vencimento!)}{a.taxa ? ` · ${a.taxa}` : ''}" mostraGanho={false} />{/each}</div>
    {#if xs.length > lista.length}<button class="mais" onclick={() => (tudo = true)}>Ver mais {xs.length - lista.length}</button>{/if}
  </div>
</FinGate>

<style>
  .w { height: 100%; display: flex; flex-direction: column; gap: 10px; min-height: 0; overflow-y: auto; }
  .w > * { flex: none; }
  .mais { align-self: flex-start; min-height: 32px; padding: 4px 10px; border: 0; border-radius: 10px; background: rgb(var(--tint) / 0.07); color: var(--muted); font-size: 12px; }
</style>
