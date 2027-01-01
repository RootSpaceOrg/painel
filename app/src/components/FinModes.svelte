<script lang="ts">
  // Meu · Tudo · Outras pessoas: de quem são os gastos que a tela mostra.
  import { MODOS, type Modo } from '../lib/financas.ts';
  let { modo = $bindable() }: { modo: Modo } = $props();
</script>

<div class="modos" role="group" aria-label="De quem são os gastos">
  {#each MODOS as m (m.id)}<button class:on={modo === m.id} aria-pressed={modo === m.id} onclick={() => (modo = m.id)}>{m.nome}</button>{/each}
</div>

<style>
  .modos { flex: none; display: flex; flex-wrap: wrap; gap: 2px; padding: 3px; border-radius: 14px; background: rgb(var(--tint) / 0.07); }
  button { flex: 1 1 auto; min-height: 34px; padding: 4px 9px; border: 0; border-radius: 11px; background: none; color: var(--muted); font-size: 12.5px; white-space: nowrap; }
  .on { background: rgb(var(--tint) / 0.16); color: var(--text); font-weight: 600; }
  :global(.dentro) .modos { gap: 8px; padding: 0; background: none; }
  :global(.dentro) .modos button { min-height: 42px; border-radius: 999px; background: var(--pill); font-size: 13px; }
  :global(.dentro) .modos button.on { background: #fff; color: #0b0b0d; }
</style>
