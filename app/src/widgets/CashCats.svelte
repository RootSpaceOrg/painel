<script lang="ts">
  // Minha conta · Gastos por categoria: as suas compras do mês, já sem a parte dos outros.
  import FinGate from '../components/FinGate.svelte';
  import FinMonth from '../components/FinMonth.svelte';
  import { din, rs, semDados } from '../lib/financas.svelte';
  let { expanded = false }: { expanded?: boolean } = $props();

  const gs = $derived((din.vista?.gastos ?? []).filter(g => g.total > 0));
  const total = $derived(gs.reduce((a, g) => a + g.total, 0));
  const max = $derived(Math.max(1, ...gs.map(g => g.total)));
  const lista = $derived(expanded ? gs : gs.slice(0, 7));
  const resto = $derived(gs.slice(lista.length).reduce((a, g) => a + g.total, 0));
  // comparação só quando o mês passado tem o que comparar
  const delta = (g: { total: number; anterior: number }) => (g.anterior > 20 ? Math.round((g.total / g.anterior - 1) * 100) : null);
</script>

<FinGate vazio={semDados() ? 'Nada do banco ainda.' : ''}>
  <div class="w">
    <FinMonth />
    {#if !gs.length}<div class="none muted">Nenhum gasto neste mês ainda.</div>
    {:else}
      <div class="big"><span class="n mono">{rs(total)}</span><span class="s">só o que é seu</span></div>
      <ul class:x={expanded}>
        {#each lista as g (g.id)}
          {@const d = delta(g)}
          <li>
            <span class="ellipsis" class:muted={!g.id}>{g.nome}</span>
            <span class="d">{#if d !== null && Math.abs(d) >= 10}{d > 0 ? '▲' : '▼'} {Math.min(999, Math.abs(d))}%{/if}</span>
            <b class="mono">{rs(g.total)}</b>
            <span class="bar"><i class:sem={!g.id} style="width:{(g.total / max) * 100}%"></i></span>
          </li>
        {/each}
      </ul>
      {#if resto > 0}<span class="s">e mais {rs(resto)} em outras {gs.length - lista.length}</span>{/if}
      {#if expanded}<span class="s">▲ e ▼ comparam com o mesmo período do mês anterior.</span>{/if}
    {/if}
  </div>
</FinGate>

<style>
  .w { height: 100%; display: flex; flex-direction: column; gap: 10px; min-height: 0; }
  .none { flex: 1; display: grid; place-items: center; min-height: 60px; font-size: 13px; }
  .big { display: flex; flex-direction: column; }
  .n { font-size: 28px; font-weight: 300; line-height: 1.1; letter-spacing: -0.05em; overflow-wrap: anywhere; }
  .s { font-size: 12px; color: var(--muted); }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; overflow-y: auto; min-height: 0; }
  li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: baseline; gap: 4px 10px; font-size: 13.5px; }
  .x li { font-size: 15px; }
  .d { font-size: 11px; color: var(--muted); white-space: nowrap; }
  li b { font-weight: 500; white-space: nowrap; letter-spacing: -0.03em; }
  .bar { grid-column: 1 / -1; height: 6px; border-radius: 3px; background: rgb(var(--tint) / 0.08); overflow: hidden; }
  .bar i { display: block; height: 100%; border-radius: 3px; background: var(--teal); }
  .bar .sem { opacity: 0.4; }
</style>
