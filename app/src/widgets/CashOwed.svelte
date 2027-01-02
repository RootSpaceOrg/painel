<script lang="ts">
  // Minha conta · Outras pessoas: quem ainda te deve, quanto de cada compra é dela, e o que foi gasto com elas no mês. Quando um Pix fecha a conta, é só confirmar.
  import FinBars from '../components/FinBars.svelte';
  import FinGate from '../components/FinGate.svelte';
  import FinMonth from '../components/FinMonth.svelte';
  import TxIcon from '../components/TxIcon.svelte';
  import { agir, din, rs, semDados } from '../lib/financas.svelte';
  import { diaMes, mesCurto } from '../lib/financas.ts';
  let { expanded = false, mes = true }: { expanded?: boolean; mes?: boolean } = $props();

  const r = $derived(din.vista?.receber), gs = $derived(din.vista?.gastos ?? []), doMes = $derived(gs.reduce((a, g) => a + g.outros, 0));
  const ps = $derived(r ? (expanded ? r.palpites : r.palpites.slice(0, 1)) : []);
  const pct = (v: number) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
  let nao = $state<string[]>([]), erro = $state('');
  const confirma = async (p: { pix: string; compras: { id: string; valor: number; quem?: string }[] }) => { erro = await agir({ acao: 'ligar', pix: p.pix, compras: p.compras.map(({ id, valor, quem }) => ({ id, valor, ...(quem ? { quem } : {}) })) }); };
</script>

<FinGate vazio={semDados() ? 'Nada do banco ainda.' : ''}>
  {#if r}
    <div class="w">
      <div class="big"><span class="n mono">{rs(r.total)}</span><span class="s">{r.pessoas.length ? `falta voltar, de ${r.pessoas.length} ${r.pessoas.length === 1 ? 'pessoa' : 'pessoas'}` : 'ninguém te deve nada'}</span></div>
      {#each ps.filter(p => !nao.includes(p.pix)) as p (p.pix)}
        <div class="ask">
          <span>O Pix de <b>{p.quem}</b> de {rs(p.valor)}, em {diaMes(p.data)}, paga {p.compras.map(c => c.nome).join(' e ')}?</span>
          <div class="row"><button class="primary" disabled={din.ocupado} onclick={() => confirma(p)}>Sim, ligar</button><button class="ghost" onclick={() => (nao = [...nao, p.pix])}>Agora não</button></div>
        </div>
      {/each}
      {#if erro}<span class="err" role="alert">{erro}</span>{/if}
      <ul>
        {#each r.pessoas as p (p.quem)}
          <li><div class="l"><span class="quebra">{p.quem}</span><b class="mono in">{rs(p.falta)}</b></div>
            {#if expanded}{#each p.compras as c (c.id)}<button class="c" onclick={() => (din.aberta = c.id)}><TxIcon icone={c.icone} categoria={c.categoria} /><span class="quebra">{diaMes(c.data)} · {c.nome}{c.pct < 99.95 ? ` · ${pct(c.pct)} da compra` : ''}{c.quando.length ? ` · paga em ${c.quando.map(q => mesCurto(q.mes)).join(', ')}` : ''}</span><span class="mono">{rs(c.falta)}</span></button>{/each}
            {:else}<span class="s">{p.compras.length} {p.compras.length === 1 ? 'compra' : 'compras'}</span>{/if}</li>
        {/each}
      </ul>
      {#if !r.pessoas.length}<span class="s">Para marcar uma compra de outra pessoa, toque nela em Movimentos ou conte ao Claude.</span>{/if}
      {#if mes && (doMes > 0 || expanded)}
        <div class="sep"><FinMonth /><span class="s">{doMes > 0 ? `${rs(doMes)} gastos com outras pessoas` : 'Nada de outras pessoas neste mês.'}</span></div>
        {#if doMes > 0}<FinBars {gs} modo="outros" {expanded} quantas={4} ms={din.vista?.movimentos} />{/if}
      {/if}
    </div>
  {/if}
</FinGate>

<style>
  .w { height: 100%; display: flex; flex-direction: column; gap: 12px; min-height: 0; overflow-y: auto; }
  .big { display: flex; flex-direction: column; }
  .n { font-size: 30px; font-weight: 600; font-variant-numeric: normal; line-height: 1.1; letter-spacing: -0.04em; overflow-wrap: anywhere; }
  .s { font-size: 12px; color: var(--muted); }
  .ask { display: flex; flex-direction: column; gap: 10px; padding: 12px; border-radius: 14px; background: rgb(var(--tint) / 0.07); font-size: 13.5px; }
  .ask button { padding: 9px 14px; }
  ul { flex: none; list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 12px; }
  li { display: flex; flex-direction: column; gap: 5px; font-size: 14px; }
  .l { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
  b { font-weight: 500; white-space: nowrap; letter-spacing: -0.03em; }
  .in, .c .mono { color: var(--entra); }
  .c { width: 100%; min-height: 36px; display: flex; align-items: center; gap: 9px; padding: 2px 0; border: 0; border-radius: 8px; background: none; text-align: left; font-size: 12.5px; color: var(--muted); }
  .c .quebra { flex: 1; }
  .c .mono { white-space: nowrap; letter-spacing: -0.04em; }
  .sep { display: flex; flex-direction: column; gap: 2px; padding-top: 10px; border-top: 1px solid var(--line); }
  .err { color: var(--danger); font-size: 13px; }
</style>
