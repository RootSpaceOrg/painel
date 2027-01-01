// Acesso: uma frase só, do dono. O painel e o app trocam a frase por uma chave do aparelho; o Claude entra por OAuth
// (PKCE + registro automático de cliente) e o dono digita a mesma frase na página de autorização.
// Os tokens são assinados (HMAC), sem tabela. Trocar SEGREDO derruba todos de uma vez.
// Finanças pedem mais: a chave da dieta não abre o extrato. Cada aparelho ou conector ganha uma permissão própria, escrita
// no banco e apagável uma a uma, e ela só nasce com a frase digitada para isso.
import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { Store } from './store.ts';

type Kind = 'aparelho' | 'acesso' | 'renova' | 'codigo' | 'cliente' | 'financas';
export interface AuthCfg { secret: string; phraseHash: string } // phraseHash = sal:scrypt, em hex

const b64 = (b: Buffer | string) => Buffer.from(b).toString('base64url');
const same = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b);
export const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export function hashPhrase(phrase: string, salt = randomBytes(16)) { return `${salt.toString('hex')}:${scryptSync(normalize(phrase), salt, 32).toString('hex')}`; }

export function auth(cfg: AuthCfg, store: Store) {
  const mac = (s: string) => createHmac('sha256', cfg.secret).update(s).digest();
  const sign = (kind: Kind, ttlSec: number, data: object = {}) => {
    const body = b64(JSON.stringify({ ...data, k: kind, exp: Math.floor(Date.now() / 1000) + ttlSec, j: b64(randomBytes(9)) }));
    return `${body}.${b64(mac(body))}`;
  };
  const read = (kind: Kind, token: string): any | null => {
    const [body, sig] = String(token ?? '').split('.');
    if (!body || !sig || !same(Buffer.from(sig, 'base64url'), mac(body))) return null;
    const v = JSON.parse(Buffer.from(body, 'base64url').toString());
    return v.k === kind && v.exp > Date.now() / 1000 ? v : null;
  };
  const DAY = 86400;
  return {
    /** 'ok', 'errada' ou 'espere' (muitos erros em 15 min). */
    async checkPhrase(phrase: string): Promise<'ok' | 'errada' | 'espere'> {
      if ((await store.count('frase', 900, 1)) > 10) return 'espere';
      const [salt, hash] = cfg.phraseHash.split(':').map(x => Buffer.from(x, 'hex'));
      if (!same(scryptSync(normalize(phrase).slice(0, 200), salt, 32), hash)) return 'errada';
      await store.count('frase', 900, -1);
      return 'ok';
    },
    deviceToken: () => sign('aparelho', 3650 * DAY),
    valid: (header?: string) => { const t = header?.replace(/^Bearer /i, '') ?? ''; return !!(read('acesso', t) ?? read('aparelho', t)); },
    /** Chave de finanças de um aparelho. `g` é a permissão dele no banco. */
    financeToken: (g: string) => sign('financas', 3650 * DAY, { g }),
    /** A permissão de finanças que esta chave diz ter; quem chama confere no banco se ela ainda existe. */
    financeGrant: (header?: string): string | null => { const t = header?.replace(/^Bearer /i, '') ?? ''; return (read('financas', t) ?? read('acesso', t))?.g ?? null; },

    // só devolve o código para o Claude ou para este computador (Claude Code): um site qualquer não consegue pedir acesso
    redirectOk: (u: string) => /^https:\/\/claude\.(ai|com)\/api\/mcp\/auth_callback$/.test(u) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/[\w\-./]*$/.test(u),
    register: (redirects: string[], name: string) => sign('cliente', 3650 * DAY, { r: redirects, n: name }),
    client: (idv: string) => read('cliente', idv) as { r: string[]; n: string } | null,
    code: (clientId: string, redirect: string, challenge: string, g?: string) => sign('codigo', 120, { ...(g ? { g } : {}), h: createHash('sha256').update(clientId).digest('hex'), r: redirect, c: challenge }),
    async redeem(code: string, clientId: string, redirect: string, verifier: string) {
      const c = read('codigo', code);
      if (!c || c.r !== redirect || c.h !== createHash('sha256').update(clientId).digest('hex')) return null;
      if (createHash('sha256').update(verifier ?? '').digest('base64url') !== c.c) return null;
      return (await store.once(c.j, 600)) ? this.tokens(c.g) : null;
    },
    refresh(token: string) { const r = read('renova', token); return r ? this.tokens(r.g) : null; },
    tokens: (g?: string) => ({ access_token: sign('acesso', DAY, g ? { g } : {}), token_type: 'Bearer', expires_in: DAY, refresh_token: sign('renova', 365 * DAY, g ? { g } : {}), scope: 'painel offline_access' }),
  };
}
