<script lang="ts" module>
  import type { Movimento } from '../lib/financas.ts';
  export interface Linha { quem: string; valor: string; pct: string; usa: 'valor' | 'pct' }
  const escreve = (v: number, casas = 2) => v.toLocaleString('pt-BR', { maximumFractionDigits: casas, useGrouping: false });
  export const le = (s: string) => { const t = s.trim(), v = Number(/,/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t); return t && Number.isFinite(v) ? v : NaN; };
  export const linhasDe = (m: Movimento): Linha[] => m.partes.filter(p => p.quem).map(p => ({ quem: p.quem!, valor: escreve(p.valor), pct: escreve(p.pct, 1), usa: 'valor' }));
  /** O que mandar ao servidor, ou o que está errado. */
  export function divisao(ls: Linha[], total: number): { pessoas: { quem: string; valor?: number; pct?: number }[] } | { erro: string } {
    const xs = ls.filter(l => l.quem.trim() || l.valor.trim());
    for (const l of xs) {
      if (!l.quem.trim()) return { erro: 'Falta o nome de uma pessoa.' };
      if (!(le(l[l.usa]) > 0)) return { erro: `Diga quanto é de ${l.quem.trim()}.` };
    }
    if (xs.reduce((a, l) => a + (l.usa === 'pct' ? (le(l.pct) * total) / 100 : le(l.valor)), 0) > total + 0.01) return { erro: 'As partes passam do valor da compra.' };
    return { pessoas: xs.map(l => ({ quem: l.quem.trim(), [l.usa]: le(l[l.usa]) })) };
  }
</script>

<script lang="ts">
  // De quem é a compra: cada pessoa com o valor e a porcentagem dela. O que sobra é seu.
  import { din, rs } from '../lib/financas.svelte';
  import Icon from './Icon.svelte';
  let { linhas = $bindable(), total, parcelas = null }: { linhas: Linha[]; total: number; parcelas?: number | null } = $props();
  const id = $props.id();
  const usado = $derived(linhas.reduce((a, l) => a + (l.usa === 'pct' ? (le(l.pct) * total) / 100 : le(l.valor)) || a, 0));
  const minha = $derived(Math.round((total - usado) * 100) / 100);
  const conhecidos = $derived([...new Set([...(din.vista?.receber.pessoas ?? []).map(p => p.quem), ...(din.vista?.movimentos ?? []).flatMap(m => m.partes.map(p => p.quem ?? '')), 'Empresa'])].filter(Boolean));
  const mais = () => { const v = Math.max(0, minha); linhas = [...linhas, { quem: '', valor: v ? escreve(v) : '', pct: v ? escreve((v / total) * 100, 1) : '', usa: 'valor' }]; };
  function igual() { const n = linhas.length + 1; linhas = linhas.map(l => ({ ...l, usa: 'pct', pct: String(100 / n).replace('.', ','), valor: escreve(total / n) })); }
  const doValor = (l: Linha) => { l.usa = 'valor'; const v = le(l.valor); l.pct = v >= 0 ? escreve((v / total) * 100, 1) : ''; };
  const doPct = (l: Linha) => { l.usa = 'pct'; const p = le(l.pct); l.valor = p >= 0 ? escreve((total * p) / 100) : ''; };
  const mostra = (p: string) => (p.length > 6 ? escreve(le(p), 1) : p);
</script>

<div class="split">
  {#if linhas.length}
    {#each linhas as l, i (i)}
      <div class="p">
        <input class="q" bind:value={l.quem} list="{id}-nomes" placeholder="Nome" aria-label="Nome da pessoa {i + 1}" maxlength="60" />
        <label class="u">R$<input bind:value={l.valor} oninput={() => doValor(l)} inputmode="decimal" aria-label="Valor de {l.quem || `pessoa ${i + 1}`}" /></label>
        <label class="u pc"><input value={mostra(l.pct)} oninput={e => { l.pct = e.currentTarget.value; doPct(l); }} inputmode="decimal" aria-label="Porcentagem de {l.quem || `pessoa ${i + 1}`}" />%</label>
        <button class="ghost icon" aria-label="Tirar {l.quem || `pessoa ${i + 1}`}" onclick={() => (linhas = linhas.filter((_, j) => j !== i))}><Icon name="x" /></button>
      </div>
    {/each}
    <span class="eu" class:ruim={minha < -0.005}>{minha < -0.005 ? `Passou ${rs(-minha)} do valor da compra` : `Sua parte: ${rs(minha)} (${escreve((minha / total) * 100, 1)}%)`}</span>
  {/if}
  <div class="row">
    <button onclick={mais}>{linhas.length ? '+ Pessoa' : 'É de outra pessoa ou dividida'}</button>
    {#if linhas.length}<button class="ghost" onclick={igual}>Dividir igual</button>{/if}
  </div>
  {#if linhas.length && parcelas}<span class="eu">Vale para as {parcelas} parcelas.</span>{/if}
  <datalist id="{id}-nomes">{#each conhecidos as n}<option value={n}></option>{/each}</datalist>
</div>

<style>
  .split { display: flex; flex-direction: column; gap: 8px; }
  .p { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .q { flex: 1 1 8em; min-width: 0; padding: 10px; font-size: 14px; }
  .u { display: flex; align-items: center; gap: 4px; font-size: 12px; color: var(--muted); }
  .u input { width: 6em; padding: 10px 8px; font-size: 14px; text-align: right; }
  .pc input { width: 4em; }
  .icon { width: 36px; height: 36px; color: var(--muted); }
  .icon :global(svg) { width: 16px; height: 16px; }
  .eu { font-size: 12px; color: var(--muted); }
  .ruim { color: var(--danger); }
  .row { flex-wrap: wrap; }
  .row button { padding: 9px 14px; font-size: 13px; }
</style>
