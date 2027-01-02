<script lang="ts">
  // App do celular: quatro seções no menu de baixo. Cada cartão é o mesmo widget do painel; tocar no título abre em tela cheia.
  import { setContext, tick } from 'svelte';
  import { fit, fitUi, loadFit, sync } from '../lib/fit.svelte';
  import { abrirFinancas, buscar, din, esconder, recarregar, semDados } from '../lib/financas.svelte';
  import { CONTA, DIETA, INVESTE, type Card } from './cards';
  import Icon from '../components/Icon.svelte';
  import FitLink from '../components/FitLink.svelte';
  import FinLink from '../components/FinLink.svelte';
  import FitLogModal from '../components/FitLogModal.svelte';
  import FitWeightModal from '../components/FitWeightModal.svelte';
  import FinModes from '../components/FinModes.svelte';
  import TxModal from '../components/TxModal.svelte';
  import InvModal from '../components/InvModal.svelte';
  import Looks from './Looks.svelte';
  import { paintTheme, savedTheme } from './themes';

  type Aba = 'dieta' | 'conta' | 'investe' | 'aparencia';
  const ABAS: { id: Aba; label: string; icon: string; cards: Card[] }[] = [
    { id: 'dieta', label: 'Dieta', icon: 'food', cards: DIETA }, { id: 'conta', label: 'Minha conta', icon: 'wallet', cards: CONTA },
    { id: 'investe', label: 'Investimentos', icon: 'growth', cards: INVESTE }, { id: 'aparencia', label: 'Aparência', icon: 'drop', cards: [] },
  ];

  loadFit();
  setContext('dentro', true); // o visual de dentro do app (app.css, .dentro)
  const native = (window as any).PainelApp;
  let aba = $state<Aba>('dieta'), open = $state<string | null>(null), pagina = $state<HTMLElement>();
  // título comprido ou letra grande: o botão do Claude encurta antes de o título ser cortado
  let titulo = $state<HTMLElement>(), largura = $state(0), curto = $state(false), mini = $state(false);
  const atual = $derived(ABAS.find(a => a.id === aba)!);
  const card = $derived(atual.cards.find(w => w.id === open));
  const dinheiro = $derived(aba === 'conta' || aba === 'investe');
  async function vai(a: Aba) { open = null; din.aberta = din.ativo = null; aba = a; await tick(); pagina?.scrollTo(0, 0); }
  $effect(() => { if (fit.linked && (dinheiro || aba === 'aparencia')) abrirFinancas(); });

  $effect(() => { const h = titulo; void [aba, largura, !!din.vista]; curto = mini = false; const passa = () => h!.scrollWidth > h!.clientWidth + 1; if (h) tick().then(async () => { curto = passa(); await tick(); mini = passa(); }); });

  // cores dos gráficos. O papel de parede pode ter mudado enquanto o app estava fechado
  let theme = $state(savedTheme());
  paintTheme(theme);
  (window as any).painelCores = () => paintTheme(theme);

  // botão voltar do Android: fecha o que estiver aberto, depois volta para a Dieta; true = já tratei
  (window as any).painelVoltar = () => {
    if (din.aberta) din.aberta = null; else if (din.ativo) din.ativo = null; else if (fitUi.log) fitUi.log = null; else if (fitUi.weight) fitUi.weight = false; else if (open) open = null; else if (aba !== 'dieta') vai('dieta'); else return false;
    return true;
  };
  // atalhos dos widgets da tela inicial
  (window as any).painelAbrir = (what: string) => {
    if (what === 'conta' || what === 'investe') { vai(what); return; }
    vai('dieta');
    if (what === 'peso') fitUi.weight = true; if (what === 'refeicao') fitUi.log = { mealId: null };
  };
  $effect(() => { if (fit.ready) native?.pronto(); });

  // desfoque dos widgets: precisa de uma permissão do Android, que a pessoa liga uma vez
  let glass = $state<string>(native?.vidro?.() ?? ''), later = $state(!!localStorage.getItem('vidro:depois'));
  (window as any).painelVidro = (s: string) => (glass = s);
  const notNow = () => { later = true; localStorage.setItem('vidro:depois', '1'); };

  // versão nova: o Android procura ao abrir e avisa aqui
  let update = $state({ version: '', step: '', error: '' });
  (window as any).painelVersao = (version: string) => { if (!update.step) update = { version, step: '', error: '' }; };
  (window as any).painelPasso = (step: string, error = '') => { update.step = step; update.error = error; };

  const lida = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ' às');
</script>

<svelte:window bind:innerWidth={largura} />

{#snippet blur()}
  <section class="glass card up">
    <b>Desfoque nos widgets</b>
    <span class="muted">O Android só deixa ler o papel de parede com duas permissões: fotos ("Permitir tudo") e acesso a todos os arquivos. O Painel usa só o papel de parede, e a imagem não sai do celular.</span>
    <div class="row"><button class="primary" onclick={() => native.ligarVidro()}>Ligar</button>
      {#if !later}<button class="ghost" onclick={notNow}>Agora não</button>{/if}</div>
  </section>
{/snippet}

{#snippet cartoes(cards: Card[])}
  {#each cards as w (w.id)}
    <section class="glass card" style="height:{w.height}">
      {#if w.label}<button class="title" onclick={() => (open = w.id)}><span>{w.label}</span><span aria-hidden="true">›</span></button>{/if}
      <div class="body" class:linha={w.linha}><w.comp {...w.props ?? {}} /></div>
    </section>
  {/each}
{/snippet}

{#if !fit.ready}
  <div class="empty">Carregando…</div>
{:else if !fit.linked}
  <main class="first"><div class="glass box"><h1>Painel</h1><p class="muted">Digite a sua frase de acesso. É só desta vez.</p><FitLink /></div></main>
{:else}
  <main bind:this={pagina}>
    <header class="top">
      <h1 bind:this={titulo} class:mini>{atual.label}</h1>
      {#if dinheiro && din.vista}<button class="ghost icon" aria-label={din.oculto ? 'Mostrar valores' : 'Esconder valores'} onclick={() => esconder(!din.oculto)}><Icon name={din.oculto ? 'eyeoff' : 'eye'} /></button>{/if}
      {#if native && aba !== 'aparencia'}<button class="talk" class:curto aria-label="Falar com o Claude" onclick={() => native.abrirClaude()}>{curto ? 'Claude' : 'Falar com o Claude'}</button>{/if}
    </header>
    {#if update.version}
      <section class="glass card up" role="status">
        <div class="row"><span class="grow"><b>Versão {update.version} disponível</b></span>
          <button class="primary" disabled={!!update.step} onclick={() => { update.error = ''; native.atualizar(); }}>{update.step || 'Atualizar'}</button></div>
        {#if update.error}<span class="err" role="alert">{update.error}</span>
        {:else if update.step}<span class="muted">O app fecha para trocar de versão. É só abrir de novo.</span>{/if}
      </section>
    {/if}

    {#if aba === 'dieta'}
      {#if fit.offline}<button class="off" onclick={() => sync()}>Sem conexão. O que você lançar sobe depois. Tentar agora</button>{/if}
      {#if glass === 'pedir' && !later}{@render blur()}{/if}
      {@render cartoes(DIETA)}
    {:else if dinheiro}
      {#if !din.pronto || (din.ligado && !din.vista && !din.erro)}<div class="empty">Carregando…</div>
      {:else if !din.ligado}
        <section class="glass card up">
          <b>Ver as finanças neste celular</b>
          <span class="muted">O extrato tem uma chave separada da dieta. Digite a mesma frase de acesso, só desta vez. Os números ficam no servidor: o celular guarda só o resumo dos widgets da tela inicial.</span>
          <FinLink aparelho="Celular" />
        </section>
      {:else if !din.vista}
        <section class="glass card up"><b>{din.erro}</b><div class="row"><button class="primary" onclick={() => recarregar()}>Tentar de novo</button></div></section>
      {:else}
        {#if din.erro}<button class="off" onclick={() => recarregar()}>{din.erro} Estes são os últimos números. Tentar agora</button>{/if}
        {#if din.vista.estado.aviso}<div class="off" role="status">{din.vista.estado.aviso}</div>{/if}
        {#if semDados()}
          <section class="glass card up">
            {#if din.vista.estado.ligado}<b>{din.atualizando ? 'Lendo o banco…' : 'Nada do banco ainda'}</b><span class="muted">A primeira leitura traz até um ano e pode levar meio minuto.</span>
              <div class="row"><button class="primary" disabled={din.atualizando} onclick={() => buscar()}>{din.atualizando ? 'Lendo…' : 'Ler o banco agora'}</button></div>
            {:else}<b>Falta conectar o Itaú</b><span class="muted">O servidor ainda não tem a chave da Pluggy. Assim que ela estiver lá, o extrato, as faturas e os investimentos aparecem aqui.</span>
              <div class="row"><button class="primary" onclick={() => recarregar()}>Verificar de novo</button></div>{/if}
          </section>
        {:else}
          {#if aba === 'conta'}<div class="modo"><FinModes bind:modo={din.modo} /></div>{/if}
          {@render cartoes(atual.cards)}
          <div class="read muted"><span>{din.atualizando ? 'Lendo o banco…' : din.vista.estado.ultima ? `Banco lido em ${lida(din.vista.estado.ultima)}` : ''}</span>
            {#if din.vista.estado.ligado && !din.atualizando}<button class="ghost" onclick={() => buscar()}>Ler agora</button>{/if}</div>
        {/if}
      {/if}
    {:else}
      {#if glass === 'pedir' && later}{@render blur()}{/if}
      <Looks bind:theme off={() => vai('dieta')} />
      {#if native?.versao}<span class="ver muted">Versão {native.versao()}</span>{/if}
    {/if}
  </main>

  <nav class="glass" aria-label="Seções">
    {#each ABAS as a (a.id)}
      <button class:on={aba === a.id} aria-current={aba === a.id ? 'page' : undefined} onclick={() => vai(a.id)}><Icon name={a.icon} /><span>{a.label}</span></button>
    {/each}
  </nav>

  {#if card}
    <div class="full"><header><button class="ghost icon" aria-label="Voltar" onclick={() => (open = null)}><Icon name="back" /></button><b>{card.label}</b><span class="lado"></span></header>
      {#if card.modos}<div class="fm"><FinModes bind:modo={din.modo} /></div>{/if}
      <div class="fb" class:linha={card.linha}><card.comp expanded {...card.props ?? {}} /></div></div>
  {/if}
  <InvModal />
  <TxModal />
  {#if fitUi.log}<FitLogModal />{/if}
  {#if fitUi.weight}<FitWeightModal />{/if}
{/if}

<style>
  :global(body) { background: radial-gradient(90% 46% at 100% 0%, #202024, transparent 70%), radial-gradient(70% 40% at 0% 55%, #151518, transparent 75%), #060607; }
  main { height: 100%; overflow: hidden auto; padding: 8px 14px calc(5.6em + 26px); display: flex; flex-direction: column; gap: 14px; }
  main > :global(*) { flex: none; }
  .top { display: flex; align-items: center; gap: 8px; min-height: 48px; padding: 0 4px; }
  .top h1 { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 25px; font-weight: 600; letter-spacing: -0.035em; }
  .top .mini { font-size: 19px; }
  .top .icon { width: 44px; height: 44px; }
  .top .icon :global(svg) { width: 22px; height: 22px; }
  .talk { flex: none; min-height: 40px; padding: 0 16px; border-radius: 999px; background: #fff; color: #0b0b0d; border: 0; font-size: 13px; font-weight: 600; }
  .curto { padding: 0 12px; }
  .card { padding: 18px; display: flex; flex-direction: column; gap: 10px; }
  .modo { position: sticky; top: -8px; z-index: 5; margin: 0 -14px; padding: 8px 14px 10px; background: linear-gradient(#0c0c0e 78%, transparent); } /* fica à vista ao rolar */
  .fm { padding: 0 16px 10px; }
  .body { flex: 1; min-width: 0; min-height: 0; }
  .body, .fb { --teal: var(--chart); --accent: var(--chart-rgb); --amber: var(--warn); } /* o tema pinta os gráficos, não os botões */
  .linha { --teal: var(--linha); --accent: var(--linha-rgb); }
  .title { display: flex; align-items: center; justify-content: space-between; margin: -18px -18px -8px; padding: 16px 18px 8px; min-height: 48px; background: none; border: 0; border-radius: var(--radius); font-size: 16px; font-weight: 600; letter-spacing: -0.02em; text-align: left; }
  .title span:last-child { font-size: 20px; line-height: 1; color: var(--muted); }
  .up { font-size: 14px; }
  .up button { padding: 10px 16px; }
  .err { color: var(--danger); font-size: 13px; }
  .ver { text-align: center; font-size: 12px; }
  .read { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 4px; min-height: 44px; font-size: 12px; }
  .read button { padding: 10px 12px; text-decoration: underline; text-underline-offset: 3px; }
  .first { justify-content: center; }
  .box { padding: 24px; display: grid; gap: 14px; }
  h1, p { margin: 0; }
  .off { padding: 12px 14px; border-radius: 14px; background: rgba(232, 194, 124, 0.16); color: #f3d9a4; font-size: 13px; text-align: left; }
  nav { position: fixed; left: 12px; right: 12px; bottom: 12px; display: flex; gap: 2px; padding: 6px; border-radius: 28px; background: #141416; }
  nav button { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; min-height: 54px; padding: 4px 2px; border: 0; border-radius: 22px; background: none; color: var(--muted); font-size: 11px; }
  nav button:first-child { flex-shrink: 0; }
  nav button span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  nav button :global(svg) { width: 22px; height: 22px; }
  nav .on { background: #232327; color: #fff; font-weight: 600; }
  .full { position: fixed; inset: 0; z-index: 60; display: flex; flex-direction: column; background: radial-gradient(90% 46% at 100% 0%, #202024, transparent 70%), #060607; }
  .full header { display: flex; align-items: center; gap: 4px; min-height: 56px; padding: 6px 8px; font-size: 17px; }
  .full header b { flex: 1; text-align: center; font-weight: 600; letter-spacing: -0.02em; }
  .lado { width: 44px; }
  .full header .icon { width: 44px; height: 44px; }
  .full header :global(svg) { width: 22px; height: 22px; }
  .fb { flex: 1; min-height: 0; padding: 4px 16px 20px; overflow-y: auto; }
</style>
