<script lang="ts">
  // Minha conta · A receber: o que você pagou no cartão por outra pessoa e ainda não voltou. Quando um Pix fecha a conta, é só confirmar.
  import FinGate from '../components/FinGate.svelte';
  import { agir, din, rs, semDados } from '../lib/financas.svelte';
  import { diaMes } from '../lib/financas.ts';
  let { expanded = false }: { expanded?: boolean } = $props();

  const r = $derived(din.vista?.receber);
  const ps = $derived(r ? (expanded ? r.palpites : r.palpites.slice(0, 1)) : []);
  let nao = $state<string[]>([]), erro = $state('');
  const confirma = async (p: { pix: string; compras: { id: string; valor: number }[] }) => { erro = await agir({ acao: 'ligar', pix: p.pix, compras: p.compras.map(({ id, valor }) => ({ id, valor })) }); };
</script>

<FinGate vazio={semDados() ? 'Nada do banco ainda.' : ''}>
  {#if r}
    <div class="w" class:x={expanded}>
      <div class="big"><span class="n mono">{rs(r.total)}</span><span class="s">{r.pessoas.length ? `de ${r.pessoas.length} ${r.pessoas.length === 1 ? 'pessoa' : 'pessoas'}` : 'ninguém te deve nada'}</span></div>
      {#each ps.filter(p => !nao.includes(p.pix)) as p (p.pix)}
        <div class="ask">
          <span>O Pix de <b>{p.quem}</b> de {rs(p.valor)}, em {diaMes(p.data)}, paga {p.compras.map(c => c.nome).join(' e ')}?</span>
          <div class="row"><button class="primary" disabled={din.ocupado} onclick={() => confirma(p)}>Sim, ligar</button><button class="ghost" onclick={() => (nao = [...nao, p.pix])}>Agora não</button></div>
        </div>
      {/each}
      {#if erro}<span class="err" role="alert">{erro}</span>{/if}
      <ul>
        {#each r.pessoas as p (p.quem)}
          <li><span class="ellipsis">{p.quem}</span><b class="mono">{rs(p.falta)}</b>
            {#if expanded}{#each p.compras as c (c.id)}<span class="c ellipsis">{diaMes(c.data)} · {c.nome}</span><span class="c mono">{rs(c.falta)}</span>{/each}
            {:else}<span class="c">{p.compras.length} {p.compras.length === 1 ? 'compra' : 'compras'}</span>{/if}</li>
        {/each}
      </ul>
      {#if !r.pessoas.length}<span class="s">Para marcar uma compra de outra pessoa, toque nela em Movimentos ou conte ao Claude.</span>{/if}
    </div>
  {/if}
</FinGate>

<style>
  .w { height: 100%; display: flex; flex-direction: column; gap: 12px; min-height: 0; }
  .big { display: flex; flex-direction: column; }
  .n { font-size: 32px; font-weight: 300; line-height: 1.1; letter-spacing: -0.05em; overflow-wrap: anywhere; }
  .x .n { font-size: 46px; }
  .s { font-size: 12px; color: var(--muted); }
  .ask { display: flex; flex-direction: column; gap: 10px; padding: 12px; border-radius: 14px; background: rgb(var(--tint) / 0.07); font-size: 13.5px; }
  .ask button { padding: 9px 14px; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 12px; overflow-y: auto; min-height: 0; }
  li { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: baseline; gap: 3px 12px; font-size: 14px; }
  li b { font-weight: 500; white-space: nowrap; letter-spacing: -0.03em; }
  .c { font-size: 12px; color: var(--muted); }
  .err { color: var(--danger); font-size: 13px; }
</style>
