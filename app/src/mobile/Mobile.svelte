<script lang="ts">
  // App do celular: os mesmos widgets da Academia, um embaixo do outro, e a barra com o que mais se usa.
  import { fit, fitUi, loadFit, sync } from '../lib/fit.svelte';
  import { WIDGETS } from './cards';
  import Icon from '../components/Icon.svelte';
  import FitLink from '../components/FitLink.svelte';
  import FitLogModal from '../components/FitLogModal.svelte';
  import FitWeightModal from '../components/FitWeightModal.svelte';
  import Looks from './Looks.svelte';
  import { paintTheme, savedTheme } from './themes';

  loadFit();
  const native = (window as any).PainelApp;
  let open = $state<string | null>(null);
  const card = $derived(WIDGETS.find(w => w.id === open));

  // cores dos gráficos. O papel de parede pode ter mudado enquanto o app estava fechado
  let theme = $state(savedTheme());
  paintTheme(theme);
  (window as any).painelCores = () => paintTheme(theme);

  // botão voltar do Android: fecha o que estiver aberto; true = já tratei
  (window as any).painelVoltar = () => {
    if (fitUi.log) fitUi.log = null; else if (fitUi.weight) fitUi.weight = false; else if (open) open = null; else return false;
    return true;
  };
  // atalhos dos widgets da tela inicial
  (window as any).painelAbrir = (what: string) => { if (what === 'peso') fitUi.weight = true; if (what === 'refeicao') fitUi.log = { mealId: null }; };
  $effect(() => { if (fit.ready) native?.pronto(); });

  // desfoque dos widgets: precisa de uma permissão do Android, que a pessoa liga uma vez
  let glass = $state<string>(native?.vidro?.() ?? ''), later = $state(!!localStorage.getItem('vidro:depois'));
  (window as any).painelVidro = (s: string) => (glass = s);
  const notNow = () => { later = true; localStorage.setItem('vidro:depois', '1'); };

  // versão nova: o Android procura ao abrir e avisa aqui
  let update = $state({ version: '', step: '', error: '' });
  (window as any).painelVersao = (version: string) => { if (!update.step) update = { version, step: '', error: '' }; };
  (window as any).painelPasso = (step: string, error = '') => { update.step = step; update.error = error; };
</script>

{#snippet blur()}
  <section class="glass card up">
    <b>Desfoque nos widgets</b>
    <span class="muted">O Android só deixa ler o papel de parede com duas permissões: fotos ("Permitir tudo") e acesso a todos os arquivos. O Painel usa só o papel de parede, e a imagem não sai do celular.</span>
    <div class="row"><button class="primary" onclick={() => native.ligarVidro()}>Ligar</button>
      {#if !later}<button class="ghost" onclick={notNow}>Agora não</button>{/if}</div>
  </section>
{/snippet}

{#if !fit.ready}
  <div class="empty">Carregando…</div>
{:else if !fit.linked}
  <main class="first"><div class="glass box"><h1>Painel</h1><p class="muted">Digite a sua frase de acesso. É só desta vez.</p><FitLink /></div></main>
{:else}
  <main>
    {#if fit.offline}<button class="off" onclick={() => sync()}>Sem conexão. O que você lançar sobe depois. Tentar agora</button>{/if}
    {#if update.version}
      <section class="glass card up" role="status">
        <div class="row"><span class="grow"><b>Versão {update.version} disponível</b></span>
          <button class="primary" disabled={!!update.step} onclick={() => { update.error = ''; native.atualizar(); }}>{update.step || 'Atualizar'}</button></div>
        {#if update.error}<span class="err" role="alert">{update.error}</span>
        {:else if update.step}<span class="muted">O app fecha para trocar de versão. É só abrir de novo.</span>{/if}
      </section>
    {/if}
    {#if glass === 'pedir' && !later}{@render blur()}{/if}
    {#each WIDGETS as w (w.id)}
      <section class="glass card" style="height:{w.height}">
        {#if w.label}<button class="title label" onclick={() => (open = w.id)}>{w.label} <span aria-hidden="true">›</span></button>{/if}
        <div class="body"><w.comp {...w.props} /></div>
      </section>
    {/each}
    <button class="glass looks" onclick={() => (open = 'aparencia')}><span class="grow">Aparência</span><i class="sw" aria-hidden="true"><b></b><b></b><b></b></i><span aria-hidden="true">›</span></button>
    {#if glass === 'pedir' && later}{@render blur()}{/if}
    {#if native?.versao}<span class="ver muted">Versão {native.versao()}</span>{/if}
  </main>
  <nav class="glass">
    <button onclick={() => (fitUi.log = { mealId: null })}><Icon name="plus" />Lançar</button>
    {#if native}<button class="talk" onclick={() => native.abrirClaude()}>Falar com o Claude</button>{/if}
    <button onclick={() => (fitUi.weight = true)}><span class="sc">⚖</span>Peso</button>
  </nav>
  {#if card}
    <div class="full"><header><b>{card.label}</b><button class="ghost icon" aria-label="Fechar" onclick={() => (open = null)}><Icon name="x" /></button></header>
      <div class="fb"><card.comp expanded {...card.props} /></div></div>
  {:else if open === 'aparencia'}
    <div class="full"><header><b>Aparência</b><button class="ghost icon" aria-label="Fechar" onclick={() => (open = null)}><Icon name="x" /></button></header>
      <div class="fb"><Looks bind:theme off={() => (open = null)} /></div></div>
  {/if}
  {#if fitUi.log}<FitLogModal />{/if}
  {#if fitUi.weight}<FitWeightModal />{/if}
{/if}

<style>
  /* Vidro neutro: a cor vem só do papel de parede (que o Android mostra desfocado atrás) e dos dados */
  :global(:root) { --ink: #141416; --tint: 255 255 255; --accent: 244 244 247; --teal: #f4f4f7; --leaf: #f4f4f7; --sheet: rgba(24, 24, 27, 0.97);
    --glass: rgba(20, 20, 22, 0.48); --glass-strong: rgba(24, 24, 27, 0.92); --line: rgba(255, 255, 255, 0.13); --line-strong: rgba(255, 255, 255, 0.26);
    --text: #fafafa; --muted: rgba(255, 255, 255, 0.74); --faint: rgba(255, 255, 255, 0.55); }
  :global(html), :global(body) { background: transparent; }
  :global(.glass) { backdrop-filter: blur(18px); }
  main { height: 100%; overflow: hidden auto; padding: 12px 12px 92px; display: flex; flex-direction: column; gap: 12px; }
  .card { flex: none; padding: 14px; display: flex; flex-direction: column; gap: 10px; }
  .card :global(.acts) { display: none; } /* a barra de baixo já tem os dois */
  .body { flex: 1; min-width: 0; min-height: 0; }
  .body, .fb { --teal: var(--chart); --accent: var(--chart-rgb); --amber: var(--warn); } /* o tema pinta os gráficos, não os botões */
  .looks { flex: none; display: flex; align-items: center; gap: 10px; min-height: 52px; padding: 0 14px; border-radius: var(--radius); font-size: 14px; text-align: left; }
  .sw { display: flex; gap: 4px; }
  .sw b { width: 12px; height: 12px; border-radius: 50%; background: var(--prot); }
  .sw b:nth-child(2) { background: var(--carb); }
  .sw b:nth-child(3) { background: var(--fat); }
  .title { align-self: flex-start; background: none; border: 0; padding: 4px 0; font-size: 12px; color: var(--muted); }
  .up { font-size: 14px; }
  .up button { padding: 10px 16px; }
  .err { color: var(--danger); font-size: 13px; }
  .ver { text-align: center; font-size: 12px; }
  .first { justify-content: center; }
  .box { padding: 24px; display: grid; gap: 14px; }
  h1, p { margin: 0; }
  .off { flex: none; background: rgba(232, 194, 124, 0.16); color: var(--amber); font-size: 13px; padding: 10px; }
  nav { position: fixed; left: 12px; right: 12px; bottom: 12px; display: flex; gap: 8px; padding: 8px; border-radius: 22px; background: rgba(28, 28, 31, 0.78); }
  nav button { flex: 1; display: flex; align-items: center; justify-content: center; gap: 6px; min-height: 48px; border-radius: 16px; padding: 0 8px; }
  nav .talk { flex: 1.7; background: var(--teal); color: var(--ink); border: 0; font-weight: 700; }
  .sc { font-size: 17px; }
  .full { position: fixed; inset: 0; z-index: 60; display: flex; flex-direction: column; background: #18181b; }
  .full header { display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; font-size: 18px; }
  .fb { flex: 1; min-height: 0; padding: 0 16px 16px; overflow-y: auto; }
</style>
