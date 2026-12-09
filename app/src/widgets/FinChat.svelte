<script lang="ts">
  // Finanças · Chat com o Claude Code (headless, MCP do financeiro). Conversa continua via --resume até "Nova".
  import { fin, chat, reloadFin } from '../lib/fin.svelte';
  import { finChat } from '../lib/api';

  let { expanded = false }: { expanded?: boolean } = $props();
  let draft = $state('');
  let list: HTMLElement | undefined = $state();

  $effect(() => { chat.msgs.length; chat.busy; list?.scrollTo({ top: list.scrollHeight }); });

  async function send() {
    const m = draft.trim();
    if (!m || chat.busy) return;
    draft = '';
    chat.msgs.push({ me: true, text: m });
    chat.busy = true;
    try {
      const r = await finChat(m, chat.session);
      chat.session = r.session;
      chat.msgs.push({ me: false, text: r.text });
    } catch (e) {
      chat.msgs.push({ me: false, text: `⚠ ${e}` });
    }
    chat.busy = false;
    reloadFin(); // o Claude pode ter mudado categorias
  }
  const reset = () => { chat.msgs = []; chat.session = null; };
</script>

<div class="chat" class:x={expanded}>
  <div class="msgs scroll" bind:this={list}>
    {#each chat.msgs as m}
      <div class="m" class:me={m.me}>{m.text}</div>
    {:else}
      <div class="hint faint">Pergunte sobre seus gastos: “quanto foi delivery nesta fatura?”, “marca o Uber de ontem como empresa”.</div>
    {/each}
    {#if chat.busy}<div class="m wait faint">Pensando…</div>{/if}
  </div>
  <form class="row" onsubmit={e => { e.preventDefault(); send(); }}>
    <input class="grow" bind:value={draft} placeholder="Mensagem…" aria-label="Mensagem para o Claude" disabled={!!fin.error && !fin.summary} />
    {#if chat.msgs.length}<button type="button" class="ghost" onclick={reset} title="Nova conversa">Nova</button>{/if}
  </form>
</div>

<style>
  .chat { height: 100%; display: flex; flex-direction: column; gap: 8px; min-height: 0; }
  .msgs { flex: 1; display: flex; flex-direction: column; gap: 8px; user-select: text; }
  .m { max-width: 92%; padding: 7px 11px; border-radius: 12px; font-size: 13px; white-space: pre-wrap; background: rgba(190, 240, 225, 0.06); align-self: flex-start; }
  .x .m { font-size: 15px; max-width: 75%; }
  .m.me { align-self: flex-end; background: rgba(127, 224, 208, 0.16); color: var(--teal); }
  .wait { background: transparent; }
  .hint { font-size: 12.5px; padding: 8px 2px; }
</style>
