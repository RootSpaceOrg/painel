<script lang="ts">
  // A transação em uma janela: o que é, a categoria, de quem é e quando cada pessoa paga. Abre igual em qualquer lista, no computador e no celular.
  import { achar, agir, din, rs } from '../lib/financas.svelte';
  import { mesCurto, type Movimento } from '../lib/financas.ts';
  import { dayHeading, parseDay } from '../lib/util';
  import FinSplit, { divisao, linhasDe, type Linha } from './FinSplit.svelte';
  import Icon from './Icon.svelte';
  import TxIcon from './TxIcon.svelte';

  const m = $derived(achar(din.aberta));
  const fecha = () => (din.aberta = null);
  interface Acerto { quem: string; pagou: boolean; mes: string; vezes: string }
  const acertosDe = (x: Movimento): Acerto[] => x.partes.filter(p => p.quem).map(p => ({ quem: p.quem!, pagou: p.falta <= 0, mes: p.quando[0]?.mes ?? '', vezes: String(Math.max(1, p.quando.length)) }));
  let cat = $state(''), linhas = $state<Linha[]>([]), acertos = $state<Acerto[]>([]), sempre = $state(false), erro = $state(''), antes = { linhas: '', acertos: [] as Acerto[] };
  let de = '', janela = $state<HTMLElement>();
  const comeca = (x: Movimento) => { cat = x.categoria ?? ''; linhas = linhasDe(x); acertos = acertosDe(x); antes = { linhas: JSON.stringify(linhasDe(x)), acertos: acertosDe(x) }; sempre = false; erro = ''; };
  $effect.pre(() => { if (m && m.id !== de) { de = m.id; comeca(m); } if (!m) de = ''; });
  $effect(() => { if (janela) { const volta = document.activeElement as HTMLElement | null; janela.focus(); return () => volta?.focus?.(); } });

  const gasto = $derived(!!m && m.valor < 0 && (m.tipo === 'gasto' || m.tipo === 'fatura'));
  const neutra = $derived(m?.tipo === 'interna' || m?.tipo === 'investimento');
  const dividiu = $derived(JSON.stringify(linhas) !== antes.linhas); // mudou a divisão: os acertos dela só depois de salvar
  const meses = $derived.by(() => { const h = din.vista?.hoje ?? '2027-01-01', t = +h.slice(0, 4) * 12 + +h.slice(5, 7) - 1; return Array.from({ length: 13 }, (_, i) => `${Math.floor((t + i) / 12)}-${String(((t + i) % 12) + 1).padStart(2, '0')}`); });
  const parte = (q: string) => m?.partes.find(p => p.quem === q);
  const TIPO: Record<string, string> = { entrada: 'Entrada', estorno: 'Estorno', fatura: 'Pagamento de fatura', pagamento: 'Pagamento da fatura', interna: 'Entre suas contas', investimento: 'Investimento' };

  async function salva() {
    if (!m) return;
    const d = dividiu ? divisao(linhas, -m.valor) : null; // só manda a divisão se ela mudou
    if (d && 'erro' in d) { erro = d.erro; return; }
    const id = m.id, x: Record<string, unknown> = { id, ...(cat !== (m.categoria ?? '') || sempre ? { categoria: cat || null } : {}), ...(d ?? {}), ...(sempre ? { sempre: true } : {}) };
    const mudou = d ? [] : acertos.filter((a, i) => JSON.stringify(a) !== JSON.stringify(antes.acertos[i]));
    if (mudou.some((a, i) => a.pagou !== antes.acertos.find(b => b.quem === a.quem)?.pagou)) x.quitado_por = acertos.filter(a => a.pagou && (parte(a.quem)?.recebido ?? 0) < (parte(a.quem)?.valor ?? 0)).map(a => a.quem);
    if (Object.keys(x).length > 1) erro = await agir({ acao: 'editar', itens: [x] }); else erro = '';
    for (const a of mudou) {
      const b = antes.acertos.find(y => y.quem === a.quem);
      if (erro || a.pagou || (a.mes === b?.mes && a.vezes === b?.vezes) || (!a.mes && !b?.mes)) continue;
      erro = await agir({ acao: 'combinar', quem: a.quem, desde: a.mes || null, ...(a.mes ? { vezes: Number(a.vezes) } : {}), ids: [id] });
    }
    if (!erro) fecha();
  }
  async function exclui() {
    if (!m || !confirm(`Tirar "${m.nome}" das suas contas? Dá para trazer de volta pedindo ao Claude.`)) return;
    erro = await agir({ acao: 'excluir', ids: [m.id] });
    if (!erro) fecha();
  }
  function tecla(e: KeyboardEvent) {
    if (!m) return;
    if (e.key === 'Escape') { fecha(); e.preventDefault(); e.stopPropagation(); }
    else if (e.key === 'Tab' && janela) { // o foco fica dentro da janela
      const xs = [...janela.querySelectorAll<HTMLElement>('button:not(:disabled), input, select')], a = xs[0], z = xs.at(-1);
      if (e.shiftKey && (document.activeElement === a || document.activeElement === janela)) { z?.focus(); e.preventDefault(); } else if (!e.shiftKey && document.activeElement === z) { a?.focus(); e.preventDefault(); }
    }
  }
</script>

<svelte:window onkeydowncapture={tecla} />

{#if m}
  <div class="overlay" role="presentation" onclick={e => e.target === e.currentTarget && fecha()}>
    <div class="panel glass" role="dialog" aria-modal="true" aria-label={m.nome} tabindex="-1" bind:this={janela}>
      <header>
        <span class="ic"><TxIcon icone={m.icone} categoria={m.categoria} tipo={m.tipo} /></span>
        <b class="nome quebra">{m.nome}</b>
        <button class="ghost icon" aria-label="Fechar" onclick={fecha}><Icon name="x" /></button>
      </header>
      <div class="corpo">
        <div><span class="n mono" class:in={!neutra && m.valor > 0} class:out={!neutra && m.valor < 0}>{m.valor > 0 ? '+ ' : ''}{rs(Math.abs(m.valor))}</span>
          <span class="s">{[dayHeading(parseDay(m.data)), m.parcelas ? `parcela ${m.parcela} de ${m.parcelas}` : '', m.pendente ? 'pendente' : '', TIPO[m.tipo] ?? ''].filter(Boolean).join(' · ')}</span>
          <span class="s quebra">{m.descricao} · {m.conta_nome}</span></div>
        {#if gasto}
          <label>Categoria<select bind:value={cat}><option value="">Sem categoria</option>{#each din.vista!.categorias as c (c.id)}<option value={c.id}>{c.nome}</option>{/each}</select></label>
          <label class="chk"><input type="checkbox" bind:checked={sempre} />Usar sempre esta categoria nesta loja</label>
          <FinSplit bind:linhas total={-m.valor} parcelas={m.parcelas} />
          {#if acertos.length && !dividiu}
            <div class="ac"><span class="s">Quando cada um paga{m.parcelas ? ', só desta parcela' : ''}</span>
              {#each acertos as a (a.quem)}{@const p = parte(a.quem)}
                <div class="a"><div class="l"><span class="quebra">{a.quem}</span><b class="mono in">{rs(p && p.falta > 0 ? p.falta : p?.valor ?? 0)}</b></div>
                  {#if p && p.recebido >= p.valor}<span class="s">já voltou por Pix</span>
                  {:else}<div class="l"><label class="chk"><input type="checkbox" bind:checked={a.pagou} />Já pagou</label>
                    {#if !a.pagou}<span class="q"><select bind:value={a.mes} aria-label="Mês em que {a.quem} paga"><option value="">sem data</option>{#each a.mes && !meses.includes(a.mes) ? [a.mes, ...meses] : meses as x}<option value={x}>{mesCurto(x)}</option>{/each}</select>
                      {#if a.mes}<select bind:value={a.vezes} aria-label="Em quantas vezes">{#each Array.from({ length: 12 }, (_, i) => String(i + 1)) as n}<option value={n}>{n}x</option>{/each}</select>{/if}</span>{/if}</div>{/if}
                </div>
              {/each}</div>
          {/if}
        {/if}
        {#if erro}<span class="err" role="alert">{erro}</span>{/if}
      </div>
      <footer>{#if gasto}<button class="primary" disabled={din.ocupado} onclick={salva}>{din.ocupado ? 'Salvando…' : 'Salvar'}</button>{/if}<button class="ghost del" disabled={din.ocupado} onclick={exclui}>Excluir</button></footer>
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
  label { display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; color: var(--muted); }
  select { min-height: 42px; padding: 9px 10px; font-size: 14px; }
  .chk { flex-direction: row; align-items: center; gap: 10px; min-height: 32px; font-size: 13.5px; }
  .chk input { width: 20px; height: 20px; accent-color: var(--accent-check, #6fdc8c); }
  .ac { display: flex; flex-direction: column; gap: 12px; padding-top: 14px; border-top: 1px solid var(--line); }
  .a { display: flex; flex-direction: column; gap: 4px; font-size: 14px; }
  .l { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 12px; }
  .l b { font-weight: 500; letter-spacing: -0.03em; }
  .q { display: flex; gap: 6px; }
  footer { display: flex; gap: 8px; padding: 12px 18px 16px; border-top: 1px solid var(--line); }
  footer button { min-height: 44px; padding: 10px 20px; }
  footer .primary { flex: 1; }
  .del, .err { color: var(--danger); }
  .err { font-size: 13px; }
  @keyframes fade { from { opacity: 0; } }
  @keyframes sobe { from { opacity: 0; transform: translateY(14px); } }
  @media (prefers-reduced-motion: reduce) { .overlay, .panel { animation: none; } }
</style>
