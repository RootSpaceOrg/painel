<script lang="ts">
  // Aparência: as cores dos gráficos, no app e nos widgets da tela inicial. Depois, o que aparece na tela inicial e quem vê as finanças.
  import { unlink } from '../lib/fit.svelte';
  import { agir, desligarFinancas, din } from '../lib/financas.svelte';
  import { THEMES, linha, pickTheme, wallpaper, type Theme } from './themes';
  let { theme = $bindable(), off }: { theme: string; off: () => void } = $props();
  const native = (window as any).PainelApp;
  const paper = wallpaper();
  const list = paper ? [THEMES[0], paper, ...THEMES.slice(1)] : THEMES;
  const bars = [[13, 9, 6], [17, 11, 8], [11, 8, 5], [20, 12, 9]]; // só um desenho: nenhum dado
  const choose = (t: Theme) => { theme = t.id; pickTheme(t.id); };
  let valores = $state(native?.valores?.() === '1');
  const troca = () => { valores = !valores; native?.mostrarValores?.(valores); };
  const quando = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');
  let erro = $state('');
  async function tira(a: { id: string; nome: string; este: boolean }) {
    if (!confirm(a.este ? 'Parar de ver as finanças neste celular? Para voltar é preciso a frase de acesso.' : `Tirar o acesso de "${a.nome}" às finanças?`)) return;
    if (a.este) await desligarFinancas(); else erro = await agir({ acao: 'revogar', id: a.id });
  }
  const leave = async () => { if (confirm('Desligar este celular? Os dados continuam no servidor, e para voltar é preciso a frase de acesso.')) { if (din.ligado) await desligarFinancas(); off(); unlink(); } };
</script>

<div class="looks">
  <section class="glass">
    <h2>Cores dos gráficos</h2>
    <span class="muted">Valem para o app e para os widgets da tela inicial.</span>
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
            <polygon points="62,46 62,12 76,18 90,15 104,27 116,31 116,46" fill={linha(t)} fill-opacity="0.25" />
            <polyline points="62,12 76,18 90,15 104,27 116,31" fill="none" stroke={linha(t)} stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
            <circle cx="116" cy="31" r="3" fill={linha(t)} />
          </svg>
          <span>{t.name}{#if theme === t.id}{' '}<b aria-hidden="true">✓</b>{/if}</span>
        </button>
      {/each}
    </div>
  </section>

  {#if native?.mostrarValores}
    <section class="glass">
      <h2>Dinheiro na tela inicial</h2>
      <span class="muted">Os widgets de finanças começam com os valores escondidos, porque outras pessoas podem ver a sua tela. O olho em cada widget também mostra e esconde.</span>
      <label class="sw"><span class="grow">Mostrar os valores nos widgets</span><input type="checkbox" role="switch" checked={valores} onchange={troca} /></label>
    </section>
  {/if}

  {#if din.ligado && din.vista}
    <section class="glass">
      <h2>Quem vê suas finanças</h2>
      <span class="muted">Cada aparelho ou conector que entrou com a sua frase. Se não reconhecer algum, tire.</span>
      <ul>
        {#each din.vista.acessos as a (a.id)}
          <li><span class="grow">{a.nome}{a.este ? ' (este)' : ''}<small>desde {quando(a.criado)}</small></span><button class="ghost del" disabled={din.ocupado} onclick={() => tira(a)}>Tirar</button></li>
        {/each}
      </ul>
      {#if erro}<span class="del" role="alert">{erro}</span>{/if}
    </section>
  {/if}

  <section class="glass">
    <h2>Este celular</h2>
    <span class="muted">Ele envia e recebe tudo do servidor sozinho.</span>
    <button class="ghost del leave" onclick={leave}>Desligar este celular</button>
  </section>
</div>

<style>
  .looks { display: flex; flex-direction: column; gap: 12px; font-size: 14px; }
  h2 { margin: 0; font-size: 16px; font-weight: 600; letter-spacing: -0.02em; }
  section { display: flex; flex-direction: column; gap: 8px; padding: 18px; }
  .muted { font-size: 13px; }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-top: 4px; }
  .grid button { display: flex; flex-direction: column; gap: 10px; padding: 14px 12px 12px; border-radius: 16px; text-align: left; font-size: 14px; }
  .grid .on { border-color: #fff; background: #26262b; }
  svg { width: 100%; height: auto; }
  .sw { display: flex; align-items: center; gap: 12px; min-height: 48px; }
  .sw input { appearance: none; flex: none; width: 50px; height: 30px; padding: 0; border-radius: 15px; background: rgb(var(--tint) / 0.16); position: relative; transition: background 0.2s; }
  .sw input::after { content: ''; position: absolute; top: 3px; left: 3px; width: 22px; height: 22px; border-radius: 50%; background: var(--text); transition: transform 0.2s; }
  .sw input:checked { background: #22b36b; }
  .sw input:checked::after { transform: translateX(20px); background: #fff; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; gap: 10px; min-height: 52px; border-top: 1px solid var(--line); }
  small { display: block; font-size: 12px; color: var(--muted); }
  .del { color: var(--danger); }
  li .del { padding: 12px; }
  .leave { align-self: flex-start; padding: 12px 16px; margin-left: -16px; }
</style>
