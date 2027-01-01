<script lang="ts">
  // Minha conta · Gastos, no celular: os quatro modos no mesmo cartão. No computador e na tela inicial, cada modo é um widget.
  import FinModes from '../components/FinModes.svelte';
  import { din } from '../lib/financas.svelte';
  import CashCats from './CashCats.svelte';
  import CashNext from './CashNext.svelte';
  import CashOwed from './CashOwed.svelte';
  let { expanded = false }: { expanded?: boolean } = $props();
</script>

<div class="w"><FinModes bind:modo={din.modo} />
  {#if din.modo === 'outros'}<CashOwed {expanded} />{:else if din.modo === 'futuros'}<CashNext {expanded} />{:else}<CashCats {expanded} modo={din.modo} />{/if}</div>

<style>
  .w { display: flex; flex-direction: column; gap: 12px; }
</style>
