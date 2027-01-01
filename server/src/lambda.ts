process.env.TZ = 'America/Sao_Paulo'; // "hoje" é o dia dele, não o do servidor
import { existsSync, readFileSync } from 'node:fs';
import { app } from './app.ts';
import { dynamoFinStore, dynamoStore } from './dynamo.ts';
import { chaveDaPluggy } from './segredo.ts';
import { cached } from './financas/banco.ts';

const APK = new URL('./painel.apk', import.meta.url), RELEASE = new URL('./painel.json', import.meta.url);
const handle = app(dynamoStore(process.env.TABELA!), { secret: process.env.SEGREDO!, phraseHash: process.env.FRASE! }, () => (existsSync(APK) ? readFileSync(APK) : null), () => (existsSync(RELEASE) ? JSON.parse(readFileSync(RELEASE, 'utf8')) : null),
  { store: cached(dynamoFinStore(process.env.TABELA!)), chave: chaveDaPluggy });

export async function handler(e: any) {
  const res = await handle({
    method: e.requestContext.http.method, path: e.rawPath, query: new URLSearchParams(e.rawQueryString), headers: e.headers,
    body: e.isBase64Encoded ? Buffer.from(e.body, 'base64').toString() : e.body ?? '',
  });
  const bin = Buffer.isBuffer(res.body);
  return { statusCode: res.status, headers: res.headers, body: bin ? (res.body as Buffer).toString('base64') : res.body, isBase64Encoded: bin };
}
