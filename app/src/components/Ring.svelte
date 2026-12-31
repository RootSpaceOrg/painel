<script lang="ts">
  // Anel de progresso em relação à meta, feito de uma ou mais fatias coloridas. Passou da meta: um segundo traço por fora.
  import type { Snippet } from 'svelte';
  let { parts, goal, size = 120, stroke = 10, children }:
    { parts: { value: number; color: string }[]; goal: number; size?: number; stroke?: number; children?: Snippet } = $props();

  const r = $derived((size - stroke) / 2 - 3);
  const C = $derived(2 * Math.PI * r);
  const total = $derived(parts.reduce((a, p) => a + p.value, 0));
  const scale = $derived(goal > 0 ? 1 / Math.max(goal, total) : 0); // acima da meta, as fatias dividem a volta inteira
  const arcs = $derived.by(() => {
    let at = 0;
    return parts.map(p => { const a = { color: p.color, len: p.value * scale, at }; at += a.len; return a; });
  });
  const over = $derived(goal > 0 && total > goal * 1.01);
</script>

<div class="ring" style="width:{size}px;height:{size}px">
  <svg viewBox="0 0 {size} {size}" aria-hidden="true">
    <circle cx={size / 2} cy={size / 2} {r} class="trk" stroke-width={stroke} />
    {#each arcs as a}
      <circle cx={size / 2} cy={size / 2} {r} class="val" stroke-width={stroke} stroke={a.color}
        stroke-dasharray="{C * a.len} {C}" stroke-dashoffset={-C * a.at} />
    {/each}
    {#if over}<circle cx={size / 2} cy={size / 2} r={size / 2 - 1} class="over" />{/if}
  </svg>
  <div class="mid">{@render children?.()}</div>
</div>

<style>
  .ring { position: relative; flex: none; }
  svg { width: 100%; height: 100%; rotate: -90deg; }
  circle { fill: none; }
  .trk { stroke: rgba(190, 240, 225, 0.1); }
  .val { transition: stroke-dasharray 0.6s cubic-bezier(0.3, 0.7, 0.2, 1), stroke-dashoffset 0.6s cubic-bezier(0.3, 0.7, 0.2, 1); }
  .over { stroke: var(--amber); stroke-width: 1.5; stroke-dasharray: 4 5; }
  .mid { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
  @media (prefers-reduced-motion: reduce) { .val { transition: none; } }
</style>
