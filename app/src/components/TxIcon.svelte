<script lang="ts">
  // O ícone pequeno de uma transação ou de um investimento: o da loja ou da empresa, se o servidor já guardou; senão, o da categoria ou do tipo.
  import Icon from './Icon.svelte';
  import { din } from '../lib/financas.svelte';
  import { corDe, corDoTipo } from '../lib/financas.ts';
  let { icone = null, categoria = null, tipo = 'gasto', ativo = '' }: { icone?: string | null; categoria?: string | null; tipo?: string; ativo?: string } = $props();
  const CAT: Record<string, string> = {
    mercado: 'cart', restaurante: 'food', delivery: 'bag', transporte: 'car', combustivel: 'fuel', moradia: 'home', contas: 'bolt', saude: 'pulse', academia: 'dumbbell', educacao: 'book', assinaturas: 'repeat', ferramentas: 'tool',
    lazer: 'ticket', viagem: 'plane', roupas: 'shirt', compras: 'box', eletronicos: 'screen', casa: 'lamp', pets: 'paw', presentes: 'gift', seguros: 'shield', impostos: 'bank', tarifas: 'percent', pessoas: 'person', 'outro-cartao': 'card',
  };
  const TIPO: Record<string, string> = { entrada: 'arrowin', estorno: 'undo', fatura: 'card', pagamento: 'card', interna: 'shuffle', investimento: 'growth' };
  const ATIVO: Record<string, string> = { acao: 'candles', bdr: 'globe', fii: 'building', etf: 'layers', tesouro: 'bank', cdb: 'percent', renda: 'percent', lci: 'leaf', cri: 'doc', previdencia: 'shield', fundo: 'pie', conta: 'wallet' };
  let falhou = $state('');
  const cor = $derived(ativo ? corDoTipo(ativo) : tipo === 'entrada' || tipo === 'estorno' ? 'var(--entra)' : tipo !== 'gasto' && !categoria ? '' : corDe(categoria));
  const src = $derived(icone ? din.icones[icone] ?? '' : '');
</script>

<span class="ic" class:img={src && src !== falhou} style={cor && !(src && src !== falhou) ? `color:${cor};background:color-mix(in srgb, ${cor} 17%, transparent)` : ''} aria-hidden="true">{#if src && src !== falhou}<img {src} alt="" onerror={() => (falhou = src)} />{:else}<Icon name={ativo ? ATIVO[ativo] ?? 'growth' : (tipo !== 'gasto' && TIPO[tipo]) || (categoria && CAT[categoria]) || 'tag'} />{/if}</span>

<style>
  .ic { flex: none; width: var(--ic, 22px); height: var(--ic, 22px); display: grid; place-items: center; border-radius: var(--ic-r, 7px); background: rgb(var(--tint) / 0.09); color: var(--muted); overflow: hidden; }
  .ic.img { background: #fff; } /* muitos ícones são escuros com fundo transparente */
  .ic :global(svg) { width: calc(var(--ic, 22px) * 0.5 + 2.5px); height: calc(var(--ic, 22px) * 0.5 + 2.5px); }
  img { width: 100%; height: 100%; object-fit: contain; }
</style>
