<script lang="ts">
  // Moldura dos widgets de finanças: mostra o widget quando há dado, e diz o que falta quando não há.
  import type { Snippet } from 'svelte';
  import { abrirFinancas, din, recarregar } from '../lib/financas.svelte';
  let { children, vazio = '' }: { children: Snippet; vazio?: string } = $props();
  $effect(() => { abrirFinancas(); });
</script>

{#if !din.pronto || (din.ligado && !din.vista && !din.erro)}<div class="g">Carregando…</div>
{:else if !din.ligado}<div class="g">Para ver aqui, digite a frase de acesso em ⚙ → Finanças.</div>
{:else if !din.vista}<div class="g"><span>{din.erro}</span><button onclick={() => recarregar()}>Tentar de novo</button></div>
{:else if vazio}<div class="g">{din.vista.estado.ligado ? vazio : 'O Itaú ainda não está conectado ao servidor.'}</div>
{:else}{@render children()}{/if}

<style>
  .g { height: 100%; min-height: 72px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; text-align: center; font-size: 13px; color: var(--muted); }
</style>
