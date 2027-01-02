// Onde as finanças moram: chave → dado, numa partição só delas. Nunca passam pela sincronização da dieta (/api/mudancas).
//   conta#<id>     conta ou cartão, como o banco mandou
//   mov#<id>       movimento, como o banco mandou (ou manual: true, se foi lançado à mão)
//   fatura#<id>    fatura fechada
//   inv#<id>       investimento (ou manual: true)       patr#<dia>  total investido naquele dia, e valor e quantidade de cada ativo
//   marca#<chave>  o que a pessoa ou o Claude mudou num movimento ou investimento. O sync nunca escreve aqui
//   acerto#<pix>   quais compras aquele Pix pagou        regra#<loja>  categoria ou dono de tudo que vier dessa loja
//   cat#<id>       categoria criada ou renomeada         hist#<quando> como estava antes de cada mudança (para desfazer)
//   icone#<loja>   de que site veio o ícone; a imagem fica em outra partição, para não pesar cada leitura
//   estado         última atualização e avisos do banco
export type FinDb = Record<string, any>;
export interface FinOp { sk: string; data: any | null; ttl?: number } // null = apagar
export interface Grant { id: string; nome: string; criado: string }
export interface FinStore {
  rev(): Promise<number>;
  all(): Promise<FinDb>;
  write(ops: FinOp[]): Promise<void>;
  icones(): Promise<Record<string, { tipo: string; b64: string }>>;
  poeIcone(id: string, i: { tipo: string; b64: string }): Promise<void>;
  /** Uma atualização por vez. false se outra ainda está rodando. */
  lock(sec: number): Promise<boolean>;
  unlock(): Promise<void>;
  // quem pode ver as finanças: cada aparelho e cada conector, um por um
  grants(): Promise<Grant[]>;
  grant(id: string): Promise<Grant | null>;
  allow(g: Grant): Promise<void>;
  revoke(id: string): Promise<void>;
}

/** Em memória: testes e servidor local. */
export function memoryFinStore(seed: FinDb = {}): FinStore {
  const db = new Map<string, any>(Object.entries(structuredClone(seed))), gs = new Map<string, Grant>(), ics = new Map<string, { tipo: string; b64: string }>();
  let rev = 1, until = 0;
  return {
    rev: async () => rev,
    all: async () => structuredClone(Object.fromEntries(db)),
    write: async ops => { rev++; for (const o of ops) if (o.data === null) db.delete(o.sk); else db.set(o.sk, structuredClone(o.data)); },
    icones: async () => Object.fromEntries(ics),
    poeIcone: async (id, i) => { ics.set(id, i); },
    lock: async sec => (until > Date.now() ? false : !!(until = Date.now() + sec * 1000)),
    unlock: async () => { until = 0; },
    grants: async () => [...gs.values()],
    grant: async id => gs.get(id) ?? null,
    allow: async g => { gs.set(g.id, g); },
    revoke: async id => { gs.delete(id); },
  };
}

/** Guarda a última leitura na memória: o celular pergunta a cada 15 minutos e quase nunca mudou nada. */
export function cached(s: FinStore): FinStore {
  let at = -1, db: FinDb = {};
  return {
    ...s,
    async all() {
      const r = await s.rev();
      if (r !== at) { db = await s.all(); at = r; }
      return db;
    },
  };
}
