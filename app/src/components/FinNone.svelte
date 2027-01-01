<script lang="ts">
  // Mês sem nada ainda: diz isso e leva ao mês anterior, que é o que se quer ver no dia 1.
  import { din, verMes } from '../lib/financas.svelte';
  import { mesLongo } from '../lib/financas.ts';
  let { texto }: { texto: string } = $props();
  const antes = $derived(din.vista!.meses[din.vista!.meses.indexOf(din.vista!.mes) + 1]);
</script>

<div class="none muted">{texto}{#if antes}<button class="ghost" onclick={() => verMes(antes)}>Ver {mesLongo(antes)}</button>{/if}</div>

<style>
  .none { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; min-height: 60px; padding: 8px 0; font-size: 13px; text-align: center; }
  button { padding: 10px 12px; text-decoration: underline; text-underline-offset: 3px; }
</style>
