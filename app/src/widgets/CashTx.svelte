<script lang="ts">
  // Minha conta · Movimentos: o mês, dia a dia. Tocar abre a categoria e de quem é a compra.
  import FinGate from '../components/FinGate.svelte';
  import FinMonth from '../components/FinMonth.svelte';
  import FinNone from '../components/FinNone.svelte';
  import { agir, din, rs, semDados } from '../lib/financas.svelte';
  import type { Movimento } from '../lib/financas.ts';
  import { dayHeading, parseDay } from '../lib/util';
  let { expanded = false }: { expanded?: boolean } = $props();

  let busca = $state(''), erro = $state('');
  let ed = $state<{ id: string; cat: string; quem: string; parte: string; sempre: boolean } | null>(null);
  const todos = $derived.by(() => {
    const q = busca.trim().toLowerCase(), ms = din.vista?.movimentos ?? [];
    return q ? ms.filter(m => `${m.nome} ${m.descricao} ${m.categoria_nome} ${m.de_quem ?? ''} ${m.conta_nome}`.toLowerCase().includes(q)) : ms;
  });
  const dias = $derived.by(() => {
    const out: { dia: string; ms: Movimento[] }[] = [];
    for (const m of expanded ? todos : todos.slice(0, 8)) { if (out.at(-1)?.dia !== m.data) out.push({ dia: m.data, ms: [] }); out.at(-1)!.ms.push(m); }
    return out;
  });
  const SEM: Record<string, string> = { fatura: 'Pagamento de fatura', interna: 'Entre suas contas', investimento: 'Investimento', estorno: 'Estorno' };
  const ENTRADA: Record<string, string> = { trabalho: 'Trabalho', reembolsos: 'Devolução', rendimentos: 'Rendimento', outras: 'Entrada' };
  const legenda = (m: Movimento) => [m.tipo === 'gasto' ? m.categoria_nome : m.tipo === 'entrada' ? (m.pix.length ? 'Devolução' : ENTRADA[m.entrada ?? 'outras']) : SEM[m.tipo] ?? '', m.parcelas ? `${m.parcela}/${m.parcelas}` : '', m.de_quem ? `de ${m.de_quem}${m.falta ? '' : ' ✓'}` : '', m.pendente ? 'pendente' : ''].filter(Boolean).join(' · ');
  const abre = (m: Movimento) => { erro = ''; ed = ed?.id === m.id ? null : { id: m.id, cat: m.categoria ?? '', quem: m.de_quem ?? '', parte: m.de_outros && m.de_outros !== -m.valor ? String(m.de_outros).replace('.', ',') : '', sempre: false }; };
  async function salva(m: Movimento) {
    if (!ed) return;
    const parte = ed.parte.trim() ? Number(ed.parte.replace(/\./g, '').replace(',', '.')) : null, quem = ed.quem.trim() || null;
    erro = await agir({ acao: 'editar', itens: [{ id: m.id, ...(ed.cat !== (m.categoria ?? '') || ed.sempre ? { categoria: ed.cat || null } : {}), ...(m.valor < 0 ? { de_quem: quem, ...(quem ? { valor_de_quem: parte } : {}) } : {}), ...(ed.sempre ? { sempre: true } : {}) }] });
    if (!erro) ed = null;
  }
  async function exclui(m: Movimento) {
    if (!confirm(`Tirar "${m.nome}" das suas contas? Dá para trazer de volta pedindo ao Claude.`)) return;
    erro = await agir({ acao: 'excluir', ids: [m.id] });
    if (!erro) ed = null;
  }
</script>

<FinGate vazio={semDados() ? 'Nada do banco ainda.' : ''}>
  <div class="w" class:x={expanded}>
    <FinMonth />
    {#if expanded}<input bind:value={busca} placeholder="Buscar loja, pessoa ou categoria" aria-label="Buscar movimentos" />{/if}
    <div class="list">
      {#each dias as d (d.dia)}
        <div class="day">{dayHeading(parseDay(d.dia))}</div>
        {#each d.ms as m (m.id)}
          <div class="it" class:on={ed?.id === m.id}>
            <button class="l" onclick={() => abre(m)} aria-expanded={ed?.id === m.id}>
              <span class="main"><span class="quebra">{m.nome}</span><span class="sub quebra">{legenda(m)}</span></span>
              <b class="mono" class:in={m.valor > 0}>{m.valor > 0 ? '+' : ''}{rs(Math.abs(m.valor))}</b>
            </button>
            {#if ed?.id === m.id}
              <div class="ed">
                <span class="sub">{m.descricao} · {m.conta_nome}</span>
                {#if m.valor < 0 && m.tipo === 'gasto'}
                  <label>Categoria<select bind:value={ed.cat}><option value="">Sem categoria</option>{#each din.vista!.categorias as c (c.id)}<option value={c.id}>{c.nome}</option>{/each}</select></label>
                  <label>De quem é (vazio = sua)<input bind:value={ed.quem} placeholder="Nome, ou Empresa" maxlength="60" /></label>
                  {#if ed.quem.trim()}<label>Parte dessa pessoa (vazio = tudo)<input bind:value={ed.parte} inputmode="decimal" placeholder={rs(-m.valor)} /></label>{/if}
                  <label class="chk"><input type="checkbox" bind:checked={ed.sempre} />Usar sempre esta categoria nesta loja</label>
                  <div class="row"><button class="primary" disabled={din.ocupado} onclick={() => salva(m)}>{din.ocupado ? 'Salvando…' : 'Salvar'}</button><button class="ghost del" disabled={din.ocupado} onclick={() => exclui(m)}>Excluir</button></div>
                {:else}<div class="row"><button class="ghost del" disabled={din.ocupado} onclick={() => exclui(m)}>Excluir</button></div>{/if}
                {#if erro}<span class="err" role="alert">{erro}</span>{/if}
              </div>
            {/if}
          </div>
        {/each}
      {:else}{#if busca}<div class="none muted">Nada com esse nome neste mês.</div>{:else}<FinNone texto="Nenhum movimento neste mês ainda." />{/if}{/each}
    </div>
    {#if !expanded && todos.length > 8}<span class="sub">{todos.length} no mês. Toque no título para ver todos.</span>{/if}
  </div>
</FinGate>

<style>
  .w { height: 100%; display: flex; flex-direction: column; gap: 8px; min-height: 0; }
  .list { flex: 1; min-height: 0; overflow-y: auto; margin: 0 -8px; }
  .day { padding: 10px 8px 3px; font-size: 12px; font-weight: 600; color: var(--muted); }
  .day::first-letter { text-transform: uppercase; }
  .day:first-child { padding-top: 2px; }
  .it { border-radius: 12px; }
  .it.on { background: rgb(var(--tint) / 0.06); }
  .l { width: 100%; min-height: 48px; display: flex; align-items: center; gap: 12px; padding: 6px 8px; text-align: left; background: transparent; border-color: transparent; border-radius: 12px; }
  .main { flex: 1; min-width: 0; display: flex; flex-direction: column; font-size: 14px; }
  .sub { font-size: 12px; color: var(--muted); }
  .l b { font-size: 13.5px; font-weight: 500; white-space: nowrap; letter-spacing: -0.04em; }
  .in { color: var(--teal); }
  .ed { display: flex; flex-direction: column; gap: 10px; padding: 4px 8px 12px; }
  .ed label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--muted); }
  .ed input, .ed select { padding: 10px; font-size: 14px; }
  .ed .chk { flex-direction: row; align-items: center; gap: 10px; font-size: 13px; }
  .chk input { width: 20px; height: 20px; accent-color: var(--teal); }
  .ed button { padding: 10px 16px; }
  .del { color: var(--danger); }
  .err { color: var(--danger); font-size: 13px; }
  .none { padding: 24px 8px; text-align: center; font-size: 13px; }
</style>
