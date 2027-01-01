<script lang="ts">
  // ‹ janeiro de 2027 ›: o mês que os widgets de finanças mostram. É o mesmo para todos.
  import { din, verMes } from '../lib/financas.svelte';
  import { mesLongo } from '../lib/financas.ts';
  const v = $derived(din.vista!), i = $derived(v.meses.indexOf(v.mes));
</script>

<div class="nav">
  <button class="ghost icon" aria-label="Mês anterior" disabled={i >= v.meses.length - 1} onclick={() => verMes(v.meses[i + 1])}>‹</button>
  <span>{mesLongo(v.mes)}</span>
  <button class="ghost icon" aria-label="Próximo mês" disabled={i <= 0} onclick={() => verMes(v.meses[i - 1])}>›</button>
</div>

<style>
  .nav { display: flex; align-items: center; gap: 4px; font-size: 14px; margin-left: -8px; }
  .nav span { text-align: center; }
  .nav span::first-letter { text-transform: uppercase; }
  .icon { font-size: 18px; color: var(--muted); }
</style>
