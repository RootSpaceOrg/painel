<script lang="ts">
  // Minha conta · Gastos do mês por categoria. Meu: só a sua parte. Tudo: com a parte das outras pessoas, para bater com o banco.
  import FinBars from '../components/FinBars.svelte';
  import FinGate from '../components/FinGate.svelte';
  import FinMonth from '../components/FinMonth.svelte';
  import FinNone from '../components/FinNone.svelte';
  import { din, rs, semDados } from '../lib/financas.svelte';
  import { noModo } from '../lib/financas.ts';
  let { expanded = false, modo = 'meu' }: { expanded?: boolean; modo?: 'meu' | 'tudo' } = $props();
  const gs = $derived(din.vista?.gastos ?? []);
  const soma = (m: 'meu' | 'outros' | 'tudo') => gs.reduce((a, g) => a + Math.max(0, noModo(g, m)), 0);
  const total = $derived(soma(modo)), outros = $derived(soma('outros'));
</script>

<FinGate vazio={semDados() ? 'Nada do banco ainda.' : ''}>
  <div class="w">
    <FinMonth />
    {#if total <= 0}<FinNone texto={modo === 'meu' && outros > 0 ? 'Nenhum gasto seu neste mês ainda.' : 'Nenhum gasto neste mês ainda.'} />
    {:else}
      <div class="big"><span class="n mono">{rs(total)}</span><span class="s">{modo === 'meu' ? 'só o que é seu' : outros > 0 ? `${rs(outros)} é de outras pessoas` : 'tudo é seu neste mês'}</span></div>
      <FinBars {gs} {modo} {expanded} ms={din.vista?.movimentos} />
    {/if}
  </div>
</FinGate>

<style>
  .w { height: 100%; display: flex; flex-direction: column; gap: 10px; min-height: 0; overflow-y: auto; }
  .big { display: flex; flex-direction: column; }
  .n { font-size: 30px; font-weight: 600; font-variant-numeric: normal; line-height: 1.1; letter-spacing: -0.04em; overflow-wrap: anywhere; }
  .s { font-size: 12px; color: var(--muted); }
</style>
