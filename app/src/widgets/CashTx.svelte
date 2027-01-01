<script lang="ts">
  // Minha conta · Movimentos: o mês, dia a dia, nos mesmos modos dos gastos. Tocar abre a transação em uma janela.
  import FinGate from '../components/FinGate.svelte';
  import FinMonth from '../components/FinMonth.svelte';
  import FinModes from '../components/FinModes.svelte';
  import FinNone from '../components/FinNone.svelte';
  import TxLine from '../components/TxLine.svelte';
  import { din, semDados } from '../lib/financas.svelte';
  import { noValor, type Movimento } from '../lib/financas.ts';
  import { dayHeading, parseDay } from '../lib/util';
  let { expanded = false, controle = true }: { expanded?: boolean; controle?: boolean } = $props(); // no celular o controle fica no topo do app

  let busca = $state('');
  const modo = $derived(din.modo);
  const todos = $derived.by(() => {
    const q = busca.trim().toLowerCase(), ms = (din.vista?.movimentos ?? []).filter(m => noValor(m, modo));
    return q ? ms.filter(m => `${m.nome} ${m.descricao} ${m.categoria_nome} ${m.de_quem ?? ''} ${m.conta_nome}`.toLowerCase().includes(q)) : ms;
  });
  const dias = $derived.by(() => {
    const out: { dia: string; ms: Movimento[] }[] = [];
    for (const m of expanded ? todos : todos.slice(0, 8)) { if (out.at(-1)?.dia !== m.data) out.push({ dia: m.data, ms: [] }); out.at(-1)!.ms.push(m); }
    return out;
  });
</script>

<FinGate vazio={semDados() ? 'Nada do banco ainda.' : ''}>
  <div class="w" class:x={expanded}>
    {#if controle}<FinModes bind:modo={din.modo} />{/if}
    <FinMonth />
    {#if expanded}<input bind:value={busca} placeholder="Buscar loja, pessoa ou categoria" aria-label="Buscar movimentos" />{/if}
    <div class="list">
      {#each dias as d (d.dia)}
        <div class="day">{dayHeading(parseDay(d.dia))}</div>
        {#each d.ms as m (m.id)}
          <button class="l" onclick={() => (din.aberta = m.id)}><TxLine {m} {modo} /></button>
        {/each}
      {:else}{#if busca}<div class="none muted">Nada com esse nome aqui.</div>{:else}<FinNone texto={modo === 'tudo' ? 'Nenhum movimento neste mês ainda.' : modo === 'meu' ? 'Nenhum gasto seu neste mês ainda.' : 'Nada de outras pessoas neste mês.'} />{/if}{/each}
    </div>
    {#if !expanded && todos.length > 8}<span class="sub">{todos.length} no mês. Toque no título para ver todos.</span>{/if}
  </div>
</FinGate>

<style>
  .w { height: 100%; display: flex; flex-direction: column; gap: 8px; min-height: 0; }
  .list { flex: 1; min-height: 0; overflow-y: auto; margin: 0 -8px; }
  .day { padding: 10px 8px 3px; font-size: 12px; font-weight: 600; color: var(--muted); }
  .day::first-letter { text-transform: uppercase; }
  .day:first-child { padding-top: 2px; }
  .l { width: 100%; min-height: 48px; display: flex; align-items: center; gap: 12px; padding: 6px 8px; text-align: left; background: transparent; border-color: transparent; border-radius: 12px; }
  .sub { font-size: 12px; color: var(--muted); }
  .none { padding: 24px 8px; text-align: center; font-size: 13px; }
</style>
