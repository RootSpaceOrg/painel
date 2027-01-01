<script lang="ts">
  // O ícone pequeno de uma transação: o da loja, se o servidor já guardou; senão, o da categoria.
  import Icon from './Icon.svelte';
  import { din } from '../lib/financas.svelte';
  import { corDe } from '../lib/financas.ts';
  let { icone = null, categoria = null, tipo = 'gasto' }: { icone?: string | null; categoria?: string | null; tipo?: string } = $props();
  const CAT: Record<string, string> = {
    mercado: 'cart', restaurante: 'food', delivery: 'bag', transporte: 'car', combustivel: 'fuel', moradia: 'home', contas: 'bolt', saude: 'pulse', academia: 'dumbbell', educacao: 'book', assinaturas: 'repeat', ferramentas: 'tool',
    lazer: 'ticket', viagem: 'plane', roupas: 'shirt', compras: 'box', eletronicos: 'screen', casa: 'lamp', pets: 'paw', presentes: 'gift', seguros: 'shield', impostos: 'bank', tarifas: 'percent', pessoas: 'person', 'outro-cartao': 'card',
  };
  const TIPO: Record<string, string> = { entrada: 'arrowin', estorno: 'undo', fatura: 'card', pagamento: 'card', interna: 'shuffle', investimento: 'growth' };
  let falhou = $state('');
  const cor = $derived(tipo === 'entrada' || tipo === 'estorno' ? '#6fdc8c' : tipo !== 'gasto' && !categoria ? '' : corDe(categoria));
  const src = $derived(icone ? din.icones[icone] ?? '' : '');
</script>

<span class="ic" class:img={src && src !== falhou} style={cor && !(src && src !== falhou) ? `color:${cor};background:${cor}2b` : ''} aria-hidden="true">{#if src && src !== falhou}<img {src} alt="" onerror={() => (falhou = src)} />{:else}<Icon name={(tipo !== 'gasto' && TIPO[tipo]) || (categoria && CAT[categoria]) || 'tag'} />{/if}</span>

<style>
  .ic { flex: none; width: 22px; height: 22px; display: grid; place-items: center; border-radius: 7px; background: rgb(var(--tint) / 0.09); color: var(--muted); overflow: hidden; }
  .ic.img { background: #fff; } /* muitos ícones são escuros com fundo transparente */
  .ic :global(svg) { width: 14px; height: 14px; }
  img { width: 100%; height: 100%; object-fit: contain; }
</style>
