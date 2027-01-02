// npm run dev — o servidor nesta máquina, com o banco em memória e a frase "teste". Para mexer sem tocar nos dados reais.
import { createServer } from 'node:http';
import { app } from './app.ts';
import { hashPhrase } from './auth.ts';
import { memoryStore } from './store.ts';
import { memoryFinStore } from './financas/banco.ts';
import { exemplo } from './financas/exemplo.ts';
import { today } from '../../app/src/lib/util.ts';

import { deflateSync } from 'node:zlib';
const fin = memoryFinStore(process.env.VAZIO ? {} : exemplo(today()));
const png = (r: number, g: number, b: number) => { const t = (n: string, d: Buffer) => { const x = Buffer.concat([Buffer.from(n), d]), c = Buffer.alloc(4), l = Buffer.alloc(4); let z = ~0; for (const y of x) { z ^= y; for (let k = 0; k < 8; k++) z = z & 1 ? (z >>> 1) ^ 0xedb88320 : z >>> 1; } c.writeUInt32BE(~z >>> 0); l.writeUInt32BE(d.length); return Buffer.concat([l, x, c]); }, h = Buffer.alloc(13); h.writeUInt32BE(32, 0); h.writeUInt32BE(32, 4); h[8] = 8; h[9] = 2; const px: number[] = []; for (let y = 0; y < 32; y++) { px.push(0); for (let x = 0; x < 32; x++) px.push(...(Math.hypot(x - 15.5, y - 15.5) < 8 ? [255, 255, 255] : [r, g, b])); } return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), t('IHDR', h), t('IDAT', deflateSync(Buffer.from(px))), t('IEND', Buffer.alloc(0))]).toString('base64'); };
if (!process.env.VAZIO) for (const [id, c] of [['netflix', [180, 40, 90]], ['uber', [40, 60, 90]], ['ifood', [210, 90, 30]]] as const) { await fin.poeIcone(id, { tipo: 'image/png', b64: png(c[0], c[1], c[2]) }); await fin.write([{ sk: `icone#${id}`, data: { v: 'teste', tentou: '2027-01-01T00:00:00Z' } }]); } // figuras inventadas
const handle = app(memoryStore(), { secret: 'local', phraseHash: hashPhrase('teste') }, undefined, undefined,
  { store: fin, chave: async () => null }); // finanças inventadas; VAZIO=1 mostra como fica antes de ligar o banco
createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const u = new URL(req.url!, 'http://x');
  const r = await handle({ method: req.method!, path: u.pathname, query: u.searchParams, headers: { ...req.headers, 'x-forwarded-proto': 'http' } as any, body: Buffer.concat(chunks).toString() });
  res.writeHead(r.status, r.headers).end(r.body);
}).listen(Number(process.env.PORTA ?? 8787), '127.0.0.1', () => console.log('http://localhost:8787 (frase: teste)'));
