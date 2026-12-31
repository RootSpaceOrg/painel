<script lang="ts">
  // App do celular: os mesmos widgets da Academia, um embaixo do outro, e a barra com o que mais se usa.
  import { fit, fitUi, loadFit, sync } from '../lib/fit.svelte';
  import { WIDGETS } from './cards';
  import Icon from '../components/Icon.svelte';
  import FitLink from '../components/FitLink.svelte';
  import FitLogModal from '../components/FitLogModal.svelte';
  import FitWeightModal from '../components/FitWeightModal.svelte';

  loadFit();
  const native = (window as any).PainelApp;
  let open = $state<string | null>(null);
  const card = $derived(WIDGETS.find(w => w.id === open));

  // botão voltar do Android: fecha o que estiver aberto; true = já tratei
  (window as any).painelVoltar = () => {
    if (fitUi.log) fitUi.log = null; else if (fitUi.weight) fitUi.weight = false; else if (open) open = null; else return false;
    return true;
  };
  // atalhos dos widgets da tela inicial
  (window as any).painelAbrir = (what: string) => { if (what === 'peso') fitUi.weight = true; if (what === 'refeicao') fitUi.log = { mealId: null }; };
  $effect(() => { if (fit.ready) native?.pronto(); });
</script>

<div class="bg"></div>
{#if !fit.ready}
  <div class="empty">Carregando…</div>
{:else if !fit.linked}
  <main class="first"><div class="glass box"><h1>Painel</h1><p class="muted">Digite a sua frase de acesso. É só desta vez.</p><FitLink /></div></main>
{:else}
  <main>
    {#if fit.offline}<button class="off" onclick={() => sync()}>Sem conexão. O que você lançar sobe depois. Tentar agora</button>{/if}
    {#each WIDGETS as w (w.id)}
      <section class="glass card" style="height:{w.height}">
        {#if w.label}<button class="title label" onclick={() => (open = w.id)}>{w.label} <span aria-hidden="true">›</span></button>{/if}
        <div class="body"><w.comp /></div>
      </section>
    {/each}
    <section class="glass card"><FitLink /></section>
  </main>
  <nav class="glass">
    <button onclick={() => (fitUi.log = { mealId: null })}><Icon name="plus" />Lançar</button>
    {#if native}<button class="talk" onclick={() => native.abrirClaude()}>Falar com o Claude</button>{/if}
    <button onclick={() => (fitUi.weight = true)}><span class="sc">⚖</span>Peso</button>
  </nav>
  {#if card}
    <div class="full"><header><b>{card.label}</b><button class="ghost icon" aria-label="Fechar" onclick={() => (open = null)}><Icon name="x" /></button></header>
      <div class="fb"><card.comp expanded /></div></div>
  {/if}
  {#if fitUi.log}<FitLogModal />{/if}
  {#if fitUi.weight}<FitWeightModal />{/if}
{/if}

<style>
  .bg { position: fixed; inset: 0; z-index: -1; background:
    radial-gradient(80% 40% at 10% 8%, rgba(77, 171, 247, 0.32), transparent 70%), radial-gradient(70% 35% at 100% 38%, rgba(255, 212, 59, 0.16), transparent 70%),
    radial-gradient(80% 40% at 0% 88%, rgba(255, 107, 107, 0.2), transparent 70%), linear-gradient(180deg, #0c2a30, #07161a); }
  main { height: 100%; overflow-y: auto; padding: 12px 12px 92px; display: flex; flex-direction: column; gap: 12px; }
  .card { flex: none; padding: 14px; display: flex; flex-direction: column; gap: 10px; }
  .card :global(.acts) { display: none; } /* a barra de baixo já tem os dois */
  .body { flex: 1; min-height: 0; }
  .title { align-self: flex-start; background: none; border: 0; padding: 4px 0; font-size: 12px; color: var(--muted); }
  .first { justify-content: center; }
  .box { padding: 24px; display: grid; gap: 14px; }
  h1, p { margin: 0; }
  .off { flex: none; background: rgba(232, 194, 124, 0.16); color: var(--amber); font-size: 13px; padding: 10px; }
  nav { position: fixed; left: 12px; right: 12px; bottom: 12px; display: flex; gap: 8px; padding: 8px; border-radius: 22px; background: rgba(8, 30, 34, 0.86); }
  nav button { flex: 1; display: flex; align-items: center; justify-content: center; gap: 6px; min-height: 48px; border-radius: 16px; padding: 0 8px; }
  nav .talk { flex: 1.7; background: var(--teal); color: var(--ink); border: 0; font-weight: 700; }
  .sc { font-size: 17px; }
  .full { position: fixed; inset: 0; z-index: 60; display: flex; flex-direction: column; background: #0a2226; }
  .full header { display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; font-size: 18px; }
  .fb { flex: 1; min-height: 0; padding: 0 16px 16px; overflow-y: auto; }
</style>
