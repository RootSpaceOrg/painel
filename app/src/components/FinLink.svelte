<script lang="ts">
  // Libera as finanças neste aparelho: a frase de novo, separada da que liga a dieta.
  import { entrarFinancas } from '../lib/financas.svelte';
  let { aparelho }: { aparelho: string } = $props();
  let frase = $state(''), msg = $state(''), ocupado = $state(false);
  async function vai(e: Event) {
    e.preventDefault();
    if (!frase.trim()) return;
    ocupado = true; msg = await entrarFinancas(frase, aparelho); ocupado = false;
    if (!msg) frase = '';
  }
</script>

<form onsubmit={vai}>
  <label for="frase-fin">Frase de acesso</label>
  <div class="row"><input id="frase-fin" class="grow" type="password" autocomplete="current-password" bind:value={frase} />
    <button class="primary" disabled={ocupado}>{ocupado ? 'Abrindo…' : 'Ver finanças'}</button></div>
  {#if msg}<span class="err" role="alert">{msg}</span>{/if}
</form>

<style>
  form { display: flex; flex-direction: column; gap: 6px; }
  label { font-size: 13px; color: var(--muted); }
  input { padding: 10px 12px; }
  button { padding: 10px 16px; }
  .row { flex-wrap: wrap; }
  .err { color: var(--danger); font-size: 13px; }
</style>
