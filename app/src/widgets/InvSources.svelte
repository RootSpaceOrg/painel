<script lang="ts">
  // Investimentos · De onde vem a renda: quanto cada investimento pagou em 12 meses. Tocar mostra os pagamentos dele.
  import { getContext } from 'svelte';
  import FinGate from '../components/FinGate.svelte';
  import Rosca from '../components/Rosca.svelte';
  import TxIcon from '../components/TxIcon.svelte';
  import { din, rs } from '../lib/financas.svelte';
  import { corDoTipo, porcento, type FonteRenda } from '../lib/financas.ts';
  let { expanded = false }: { expanded?: boolean } = $props();

  const inv = $derived(din.vista?.investido), r = $derived(inv?.renda), dentro = getContext('dentro') === true;
  let tudo = $state(false);
  const lista = $derived(expanded || tudo ? r?.fontes ?? [] : (r?.fontes ?? []).slice(0, 6)), resto = $derived((r?.fontes ?? []).slice(lista.length));
  const NOMES: Record<string, string> = { conta: 'Conta e poupança', fii: 'Fundos imobiliários', acao: 'Ações' };
  const tipos = $derived.by(() => { const t = new Map<string, number>(); for (const f of r?.fontes ?? []) t.set(f.tipo, (t.get(f.tipo) ?? 0) + f.total); return [...t].map(([id, v]) => ({ nome: inv?.tipos.find(x => x.tipo === id)?.nome ?? NOMES[id] ?? 'Outros', v, cor: corDoTipo(id) })).sort((a, b) => b.v - a.v); });
  const sub = (f: FonteRenda) => [!f.na_carteira ? 'não está na carteira' : f.pct !== null ? `${porcento(f.pct)} do valor` : '', f.vezes === 1 ? '1 vez' : `${f.vezes} vezes`].filter(Boolean).join(' · ');
</script>

<FinGate vazio={r?.total ? '' : 'Nenhum rendimento caiu na conta ainda.'}>
  {#if r}
    <div class="w">
      {#if dentro && tipos.length > 1}<Rosca partes={tipos.map(t => ({ ...t, sub: rs(t.v) }))} />{/if}
      <ul>
        {#each lista as f (f.id)}
          <li><button class="t" onclick={() => (din.ativo = f.id)}>
            <TxIcon icone={f.icone} ativo={f.tipo} />
            <span class="main"><span class="quebra">{f.codigo ?? f.nome}</span><span class="s">{sub(f)}</span></span>
            <b class="mono in">+{rs(f.total)}</b>
            {#if !dentro}<span class="bar"><i style="width:{(f.total / r.fontes[0].total) * 100}%;background:{corDoTipo(f.tipo)}"></i></span>{/if}
          </button></li>
        {/each}
      </ul>
      {#if resto.length}<button class="mais" onclick={() => (tudo = true)}>Ver mais {resto.length}, {rs(resto.reduce((a, f) => a + f.total, 0))}</button>{/if}
      <span class="s">Últimos 12 meses. A porcentagem é sobre o valor de hoje.{expanded ? ' "Não está na carteira" é o que pagou e hoje não aparece na leitura do banco: foi vendido, ou o banco deixou de enviar.' : ''}</span>
    </div>
  {/if}
</FinGate>

<style>
  .w { height: 100%; display: flex; flex-direction: column; gap: 12px; min-height: 0; overflow-y: auto; }
  .w > * { flex: none; }
  .s { font-size: 12px; color: var(--muted); }
  .in { color: var(--entra); }
  b { font-weight: 500; white-space: nowrap; letter-spacing: -0.04em; }
  .t { width: 100%; min-height: 44px; display: flex; align-items: center; flex-wrap: wrap; gap: 5px 10px; padding: 5px 0; border: 0; border-radius: 8px; background: none; color: inherit; text-align: left; }
  :global(.dentro) .t { --ic: 38px; --ic-r: 50%; gap: 12px; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
  .main { flex: 1; min-width: 0; display: flex; flex-direction: column; font-size: 14px; }
  .bar { flex: 0 0 100%; height: 6px; border-radius: 3px; background: rgb(var(--tint) / 0.08); overflow: hidden; }
  .bar i { display: block; height: 100%; border-radius: 3px; }
  .mais { align-self: flex-start; min-height: 32px; padding: 4px 10px; border: 0; border-radius: 10px; background: rgb(var(--tint) / 0.07); color: var(--muted); font-size: 12px; }
</style>
