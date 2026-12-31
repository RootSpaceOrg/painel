// O banco único: chave → dado, com um número de revisão que só cresce. Cada aparelho pede "o que mudou desde a revisão N".
import type { Db } from '../../app/src/lib/fit.ts';

export interface Op { sk: string; data: any | null } // null = apagar
export interface Change extends Op { rev: number }
export interface Store {
  rev(): Promise<number>;
  since(rev: number): Promise<Change[]>;
  apply(ops: Op[]): Promise<number>; // devolve a revisão nova
  /** Marca algo como usado; false se já estava (códigos de login valem uma vez). */
  once(id: string, ttlSec: number): Promise<boolean>;
  /** Conta erros de senha na janela e devolve o total. */
  count(id: string, ttlSec: number, add: number): Promise<number>;
}
export const allOf = async (s: Store): Promise<Db> => Object.fromEntries((await s.since(0)).filter(c => c.data).map(c => [c.sk, c.data]));

/** Em memória: testes e servidor local. */
export function memoryStore(): Store {
  const items = new Map<string, Change>(), used = new Set<string>(), counts = new Map<string, number>();
  let rev = 0;
  return {
    rev: async () => rev,
    since: async n => structuredClone([...items.values()].filter(c => c.rev > n)),
    apply: async ops => { rev++; for (const o of ops) items.set(o.sk, structuredClone({ ...o, rev })); return rev; },
    once: async id => !used.has(id) && !!used.add(id),
    count: async (id, _ttl, add) => { counts.set(id, (counts.get(id) ?? 0) + add); return counts.get(id)!; },
  };
}
