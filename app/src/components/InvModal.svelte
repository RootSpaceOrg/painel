<script lang="ts">
  // Um investimento em uma janela: quanto vale, quanto ganhou, os dados que o banco informa e o que já pagou. Serve também para quem pagou renda e não está mais na carteira.
  import { din, rs, sinal } from '../lib/financas.svelte';
  import { diaMes, ganho, porcento, ticker } from '../lib/financas.ts';
  import Icon from './Icon.svelte';
  import PayRow from './PayRow.svelte';
  import TxIcon from './TxIcon.svelte';

  const inv = $derived(din.vista?.investido);
  const a = $derived(inv?.ativos.find(x => x.id === din.ativo)), f = $derived(inv?.renda.fontes.find(x => x.id === din.ativo));
  const fecha = () => (din.ativo = null);
  const nome = $derived(ticker(a?.codigo) ?? a?.nome ?? f?.codigo ?? f?.nome ?? ''), g = $derived(a ? ganho(a) : null);
  const pagos = $derived(f ? inv!.renda.itens.filter(i => i.fonte === f.id).sort((x, y) => y.data.localeCompare(x.data)) : []);
  let janela = $state<HTMLElement>(), tudo = $state(false);
  $effect(() => { void din.ativo; tudo = false; });
  $effect(() => { if (janela) { const volta = document.activeElement as HTMLElement | null; janela.focus(); return () => volta?.focus?.(); } });
  const data = (d: string) => d.split('-').reverse().join('/');
  const num = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 6 });
  const conta = $derived(!!a?.quantidade && (!!ticker(a.codigo) || a.tipo === 'tesouro')); // em CDB, a quantidade é de centavos: não diz nada
  const dados = $derived(!a ? [] : [
    ['Categoria', a.tipo_nome], ['Fatia da carteira', porcento(a.pct)], conta ? ['Quantidade', num(a.quantidade!)] : null, conta ? ['Preço de cada', rs(a.saldo / a.quantidade!)] : null, a.aplicado ? ['Aplicado', rs(a.aplicado)] : null,
    a.taxa ? ['Taxa', a.taxa] : null, a.emissao ? ['Aplicado em', data(a.emissao)] : null, a.vencimento ? ['Vence em', data(a.vencimento)] : null, a.emissor ? ['Emissor', a.emissor] : null,
  ].filter((x): x is string[] => !!x));
  function tecla(e: KeyboardEvent) {
    if (!din.ativo || din.aberta) return;
    if (e.key === 'Escape') { fecha(); e.preventDefault(); e.stopPropagation(); }
    else if (e.key === 'Tab' && janela) { // o foco fica dentro da janela
      const xs = [...janela.querySelectorAll<HTMLElement>('button')], p = xs[0], z = xs.at(-1);
      if (e.shiftKey && (document.activeElement === p || document.activeElement === janela)) { z?.focus(); e.preventDefault(); } else if (!e.shiftKey && document.activeElement === z) { p?.focus(); e.preventDefault(); }
    }
  }
</script>

<svelte:window onkeydowncapture={tecla} />

{#if a || f}
  <div class="overlay" role="presentation" onclick={e => e.target === e.currentTarget && fecha()}>
    <div class="panel glass" role="dialog" aria-modal="true" aria-label={nome} tabindex="-1" bind:this={janela}>
      <header>
        <span class="ic"><TxIcon icone={a?.icone ?? f?.icone} ativo={a?.tipo ?? f?.tipo ?? 'outro'} /></span>
        <b class="nome quebra">{nome}</b>
        <button class="ghost icon" aria-label="Fechar" onclick={fecha}><Icon name="x" /></button>
      </header>
      <div class="corpo">
        <div>
          {#if a}<span class="n mono">{rs(a.saldo)}</span>
            {#if g}<span class="g"><b class="mono" class:in={g.v > 0} class:out={g.v < 0}>{sinal(g.v)}{g.pct !== null ? ` (${porcento(Math.abs(g.pct), 2)})` : ''}</b> desde {g.compra ? 'a compra' : diaMes(inv!.desde!)}</span>{/if}
            {#if !g?.compra}<span class="s">{a.valorizou === null ? 'O banco não informa o preço de compra. Quanto valorizou aparece quando houver dois dias para comparar.' : 'O banco não informa o preço de compra.'}</span>{/if}
          {:else if f}<span class="n mono in">+{rs(f.total)}</span><span class="s">em 12 meses{f.na_carteira ? '' : '. Não está na carteira que o banco envia hoje'}</span>{/if}
          {#if ticker(a?.codigo) && a?.nome !== a?.codigo}<span class="s quebra">{a?.nome}</span>{/if}
        </div>
        {#if dados.length}<dl>{#each dados as [k, v] (k)}<div><dt>{k}</dt><dd class="quebra">{v}</dd></div>{/each}</dl>{/if}
        {#if pagos.length}
          <div class="pg"><div class="cab"><span>{pagos.length === 1 ? '1 pagamento' : `${pagos.length} pagamentos`} em 12 meses</span>{#if a && f}<b class="mono in">+{rs(f.total)}</b>{/if}</div>
            {#if f?.pct}<span class="s">{porcento(f.pct)} do valor de hoje</span>{/if}
            {#each tudo ? pagos : pagos.slice(0, 12) as p (p.id)}<div class="t"><PayRow {p} so /></div>{/each}
            {#if pagos.length > 12 && !tudo}<button class="mais" onclick={() => (tudo = true)}>Ver mais {pagos.length - 12}</button>{/if}</div>
        {:else if a}<span class="s">Nenhum pagamento dele caiu na conta em 12 meses.</span>{/if}
      </div>
    </div>
  </div>
{/if}

<style>
  .overlay { position: fixed; inset: 0; z-index: 80; display: grid; place-items: center; padding: 12px; background: rgba(3, 8, 10, 0.62); animation: fade 0.15s; }
  .panel { width: min(460px, 100%); max-height: 100%; min-height: 0; padding: 0; display: flex; flex-direction: column; background: var(--card, var(--sheet)); outline: none; animation: sobe 0.2s cubic-bezier(0.2, 0.8, 0.2, 1); overflow: hidden; }
  header { display: flex; align-items: center; gap: 12px; padding: 16px 12px 8px 18px; }
  .ic { --ic: 32px; --ic-r: 10px; }
  :global(.dentro) .ic { --ic: 44px; --ic-r: 50%; }
  .nome { flex: 1; min-width: 0; letter-spacing: -0.02em; font-size: 17px; font-weight: 600; }
  .icon { width: 44px; height: 44px; }
  .icon :global(svg) { width: 20px; height: 20px; }
  .corpo { flex: 1; min-height: 0; overflow-y: auto; padding: 4px 18px 14px; display: flex; flex-direction: column; gap: 14px; }
  .corpo > div:first-child { display: flex; flex-direction: column; gap: 3px; }
  .n { font-size: 32px; font-weight: 600; font-variant-numeric: normal; letter-spacing: -0.05em; line-height: 1.2; overflow-wrap: anywhere; }
  .in { color: var(--entra); }
  .out { color: var(--sai); }
  .s { font-size: 12.5px; color: var(--muted); }
  .g { font-size: 13.5px; color: var(--muted); }
  .g b { letter-spacing: -0.04em; }
  dl { margin: 0; display: flex; flex-direction: column; gap: 9px; padding-top: 14px; border-top: 1px solid var(--line); font-size: 13.5px; }
  dl div { display: flex; justify-content: space-between; gap: 14px; }
  dt { color: var(--muted); }
  dd { margin: 0; text-align: right; }
  .pg { display: flex; flex-direction: column; gap: 2px; padding-top: 14px; border-top: 1px solid var(--line); }
  .cab { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 12px; font-size: 14px; font-weight: 600; }
  .t { min-height: 34px; display: flex; align-items: center; gap: 10px; }
  .mais { align-self: flex-start; min-height: 32px; padding: 4px 10px; border: 0; border-radius: 10px; background: rgb(var(--tint) / 0.07); color: var(--muted); font-size: 12px; }
  @keyframes fade { from { opacity: 0; } }
  @keyframes sobe { from { opacity: 0; transform: translateY(14px); } }
  @media (prefers-reduced-motion: reduce) { .overlay, .panel { animation: none; } }
</style>
