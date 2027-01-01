<script lang="ts">
  // Rosca: as partes de um total, com a legenda ao lado. Fatia pequena demais para ver entra em "Outras".
  let { partes, quantas = 4 }: { partes: { nome: string; v: number; cor: string; sub?: string }[]; quantas?: number } = $props();
  const total = $derived(partes.reduce((a, p) => a + p.v, 0) || 1);
  const fatias = $derived.by(() => {
    const xs = partes.length > quantas + 1 ? [...partes.slice(0, quantas), { nome: 'Outras', v: partes.slice(quantas).reduce((a, p) => a + p.v, 0), cor: '#5d5d66', sub: undefined }] : partes;
    let de = 0;
    return xs.map(p => { const f = { ...p, pct: (p.v / total) * 100, de }; de += f.pct; return f; });
  });
  const folga = $derived(fatias.length > 1 ? 0.9 : 0);
  const pct = (v: number) => (v > 0 && v < 1 ? '<1%' : `${Math.round(v)}%`);
</script>

<div class="r">
  <svg viewBox="0 0 42 42" aria-hidden="true">
    {#each fatias as f}<circle cx="21" cy="21" r="15.9155" stroke={f.cor} stroke-dasharray="{Math.max(0.4, f.pct - folga)} 100" stroke-dashoffset={-f.de} />{/each}
  </svg>
  <ul>{#each fatias as f}<li><i style="background:{f.cor}"></i><span class="quebra">{f.nome}{#if f.sub}<strong class="mono">{f.sub}</strong>{/if}</span><b class="mono">{pct(f.pct)}</b></li>{/each}</ul>
</div>

<style>
  .r { flex: none; display: flex; align-items: center; gap: 20px; padding: 6px 0; }
  svg { flex: none; width: min(8.8em, 38%); max-width: 190px; aspect-ratio: 1; transform: rotate(-90deg); }
  circle { fill: none; stroke-width: 7.4; }
  ul { flex: 1; min-width: 0; max-width: 340px; list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 9px; font-size: 13px; }
  li { display: flex; align-items: baseline; gap: 9px; }
  li span { flex: 1; color: var(--muted); }
  i { flex: none; width: 8px; height: 8px; border-radius: 50%; }
  b { font-weight: 600; }
  strong { display: block; font-size: 15px; font-weight: 600; letter-spacing: -0.03em; white-space: nowrap; color: var(--text); }
</style>
