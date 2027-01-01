// npm run dev — o servidor nesta máquina, com o banco em memória e a frase "teste". Para mexer sem tocar nos dados reais.
import { createServer } from 'node:http';
import { app } from './app.ts';
import { hashPhrase } from './auth.ts';
import { memoryStore } from './store.ts';
import { memoryFinStore } from './financas/banco.ts';
import { exemplo } from './financas/exemplo.ts';
import { today } from '../../app/src/lib/util.ts';

const handle = app(memoryStore(), { secret: 'local', phraseHash: hashPhrase('teste') }, undefined, undefined,
  { store: memoryFinStore(process.env.VAZIO ? {} : exemplo(today())), chave: async () => null }); // finanças inventadas; VAZIO=1 mostra como fica antes de ligar o banco
createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const u = new URL(req.url!, 'http://x');
  const r = await handle({ method: req.method!, path: u.pathname, query: u.searchParams, headers: { ...req.headers, 'x-forwarded-proto': 'http' } as any, body: Buffer.concat(chunks).toString() });
  res.writeHead(r.status, r.headers).end(r.body);
}).listen(8787, '127.0.0.1', () => console.log('http://localhost:8787 (frase: teste)'));
