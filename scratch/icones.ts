import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { baixar } from '../server/src/financas/icones.ts';
const t = readFileSync('server/src/financas/icones.ts', 'utf8'), bloco = t.slice(t.indexOf('const PAPEIS'), t.indexOf('const SITE'));
const sites = new Map<string, string[]>();
for (const [, k, s] of bloco.matchAll(/\b([A-Z0-9]{4}): '([a-z0-9.-]+)'/g)) sites.set(s, [...(sites.get(s) ?? []), k]);
for (const [, k, s] of bloco.matchAll(/\['([a-z0-9]+)', '([a-z0-9.-]+)', \//g)) sites.set(s, [...(sites.get(s) ?? []), 'banco ' + k]);
sites.set('tesourodireto.com.br', ['tesouro']);
mkdirSync('icones', { recursive: true });
const xs = [...sites];
const um = async ([s, ks]: [string, string[]]) => {
  let titulo = '?', fim = '';
  for (const u of [`https://${s}/`, `https://www.${s}/`]) try { const r = await fetch(u, { signal: AbortSignal.timeout(12000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; icone)' } }); const h = await r.text(); titulo = `${r.status} ${(/<title[^>]*>([^<]*)/i.exec(h)?.[1] ?? '').replace(/\s+/g, ' ').trim().slice(0, 70)}`; fim = new URL(r.url).host; if (r.ok) break; } catch (e) { titulo = String((e as any).cause?.code ?? e).slice(0, 40); }
  const i = await baixar(s).catch(e => String(e.message));
  if (typeof i !== 'string') writeFileSync(`icones/${s}.${i.tipo.split('/')[1].replace('x-icon', 'ico')}`, Buffer.from(i.b64, 'base64'));
  return `SITE ${s} | ${ks.join(',')} | ${fim} | ${titulo} | ${typeof i === 'string' ? 'SEM: ' + i : i.tipo + ' ' + i.b64.length}`;
};
for (let i = 0; i < xs.length; i += 12) console.log((await Promise.all(xs.slice(i, i + 12).map(um))).join('\n'));
