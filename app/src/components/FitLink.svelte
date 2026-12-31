<script lang="ts">
  // Liga este aparelho ao banco único com a frase de acesso.
  import { fit, link, unlink, sync } from '../lib/fit.svelte';
  let phrase = $state(''), msg = $state(''), busy = $state(false);
  async function go(e: Event) {
    e.preventDefault();
    if (!phrase.trim()) return;
    busy = true; msg = await link(phrase); busy = false;
    if (!msg) phrase = '';
  }
</script>

{#if fit.linked}
  <div class="row on"><span class="grow">{fit.offline ? 'Sem conexão. Tudo que você lançar sobe depois.' : fit.pending ? `Enviando ${fit.pending}…` : 'Ligado: o que o Claude gravar aparece aqui.'}</span>
    <button onclick={() => sync()}>Atualizar</button>
    <button class="ghost" onclick={() => confirm('Desligar este aparelho? Os dados continuam no servidor.') && unlink()}>Desligar</button></div>
{:else}
  <form onsubmit={go}>
    <label for="frase">Frase de acesso</label>
    <div class="row"><input id="frase" class="grow" type="password" autocomplete="current-password" bind:value={phrase} />
      <button class="primary" disabled={busy}>{busy ? 'Ligando…' : 'Ligar'}</button></div>
    {#if msg}<span class="err" role="alert">{msg}</span>{/if}
  </form>
{/if}

<style>
  form { display: flex; flex-direction: column; gap: 6px; }
  label { font-size: 13px; color: var(--muted); }
  input { padding: 10px 12px; }
  button { padding: 10px 16px; }
  .on { font-size: 14px; }
  .err { color: var(--danger); font-size: 13px; }
</style>
