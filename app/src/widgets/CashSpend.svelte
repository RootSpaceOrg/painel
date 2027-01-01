<script lang="ts">
  // Minha conta · Gastos, no celular: segue o controle do topo (Meu, Tudo, Outras pessoas). No computador e na tela inicial, cada modo é um widget.
  import { din } from '../lib/financas.svelte';
  import CashCats from './CashCats.svelte';
  import CashOwed from './CashOwed.svelte';
  let { expanded = false }: { expanded?: boolean } = $props();
</script>

{#if din.modo === 'outros'}<CashOwed {expanded} />{:else}<CashCats {expanded} modo={din.modo} />{/if}
