const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
/** Página com a frase de acesso: autorizar o Claude ou baixar o app. */
export function phrasePage(o: { title: string; text: string; button: string; fields?: Record<string, string>; check?: { name: string; label: string; on: boolean }; error?: string }) {
  const hidden = Object.entries(o.fields ?? {}).map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`).join('');
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(o.title)}</title>
<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:20px;color:#e9f4ec;font:16px/1.5 system-ui,sans-serif;background:radial-gradient(60% 50% at 20% 20%,#1f5a5c,transparent 70%),radial-gradient(60% 50% at 90% 90%,#3a2f55,transparent 70%),#07161a}
form{width:100%;max-width:380px;padding:28px;border-radius:22px;background:rgba(8,30,34,.6);border:1px solid rgba(190,240,225,.16);display:grid;gap:14px}h1{font-size:22px;margin:0}p{margin:0;color:rgba(225,242,232,.7)}
input,button{font:inherit;width:100%;padding:14px;border-radius:12px}input{color:#fff;background:rgba(0,0,0,.3);border:1px solid rgba(190,240,225,.25)}button{border:0;background:#7fe0d0;color:#07161a;font-weight:700}.e{color:#ff9a9a}
label{display:flex;gap:12px;align-items:flex-start;padding:12px;border-radius:12px;border:1px solid rgba(190,240,225,.16);font-size:15px}label input{width:22px;height:22px;flex:none;margin:1px 0 0;accent-color:#7fe0d0}</style></head>
<body><form method="post"><h1>${esc(o.title)}</h1><p>${esc(o.text)}</p>${hidden}<input name="frase" type="password" autocomplete="current-password" placeholder="Frase de acesso" aria-label="Frase de acesso" required autofocus>${o.check ? `<label><input type="checkbox" name="${esc(o.check.name)}" value="1"${o.check.on ? ' checked' : ''}><span>${esc(o.check.label)}</span></label>` : ''}${o.error ? `<p class="e" role="alert">${esc(o.error)}</p>` : ''}<button>${esc(o.button)}</button></form></body></html>`;
}
