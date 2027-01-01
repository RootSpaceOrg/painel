<script lang="ts">
  // Aparência: as cores dos gráficos, no app e nos widgets da tela inicial. No fim, desligar este celular do servidor.
  import { unlink } from '../lib/fit.svelte';
  import { THEMES, pickTheme, wallpaper, type Theme } from './themes';
  let { theme = $bindable(), off }: { theme: string; off: () => void } = $props();
  const paper = wallpaper();
  const list = paper ? [THEMES[0], paper, ...THEMES.slice(1)] : THEMES;
  const bars = [[13, 9, 6], [17, 11, 8], [11, 8, 5], [20, 12, 9]]; // só um desenho: nenhum dado
  const choose = (t: Theme) => { theme = t.id; pickTheme(t.id); };
  const leave = () => { if (confirm('Desligar este celular? Os dados continuam no servidor, e para voltar é preciso a frase de acesso.')) { off(); unlink(); } };
</script>

<div class="looks">
  <p class="muted">As cores valem para os gráficos do app e para os widgets da tela inicial.</p>
  <div class="grid" role="group" aria-label="Cores dos gráficos">
    {#each list as t (t.id)}
      <button aria-pressed={theme === t.id} class:on={theme === t.id} onclick={() => choose(t)}>
        <svg viewBox="0 0 120 48" aria-hidden="true">
          {#each bars as [c, p, f], i}
            <g transform="translate({2 + i * 13} 0)">
              <rect x="0" width="9" y={46 - c} height={c - 1} rx="1.5" fill={t.carb} />
              <rect x="0" width="9" y={46 - c - p} height={p - 1} rx="1.5" fill={t.prot} />
              <rect x="0" width="9" y={46 - c - p - f} height={f - 1} rx="1.5" fill={t.fat} />
            </g>
          {/each}
          <polygon points="62,46 62,12 76,18 90,15 104,27 116,31 116,46" fill={t.main} fill-opacity="0.25" />
          <polyline points="62,12 76,18 90,15 104,27 116,31" fill="none" stroke={t.main} stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
          <circle cx="116" cy="31" r="3" fill={t.main} />
        </svg>
        <span>{t.name}{#if theme === t.id}{' '}<b aria-hidden="true">✓</b>{/if}</span>
      </button>
    {/each}
  </div>
  <section>
    <b>Este celular</b>
    <span class="muted">Ele envia e recebe tudo do servidor sozinho.</span>
    <button class="ghost leave" onclick={leave}>Desligar este celular</button>
  </section>
</div>

<style>
  .looks { display: flex; flex-direction: column; gap: 16px; font-size: 14px; }
  p { margin: 0; }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .grid button { display: flex; flex-direction: column; gap: 10px; padding: 14px 12px 12px; border-radius: 16px; text-align: left; font-size: 14px; }
  .grid .on { border-color: var(--text); background: rgb(var(--tint) / 0.14); }
  svg { width: 100%; height: auto; }
  section { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; margin-top: 8px; padding-top: 18px; border-top: 1px solid var(--line); }
  .leave { padding: 12px 16px; margin-left: -16px; color: var(--danger); }
</style>
