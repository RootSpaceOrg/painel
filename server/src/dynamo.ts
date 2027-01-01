import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { BatchWriteCommand, DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, TransactWriteCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import type { Change, Op, Store } from './store.ts';
import type { FinDb, FinStore, Grant } from './financas/banco.ts';

const PK = 'dados', SYS = 'sistema';

export function dynamoStore(table: string): Store {
  const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });
  const now = () => Math.floor(Date.now() / 1000);
  const rev = async () => (await db.send(new GetCommand({ TableName: table, Key: { pk: SYS, sk: 'rev' }, ConsistentRead: true }))).Item?.rev ?? 0;

  async function applyChunk(ops: Op[]): Promise<number> {
    for (let i = 0; ; i++) {
      const cur = await rev(), next = cur + 1;
      try {
        // tudo ou nada, e em fila: quem lê a revisão N já enxerga todas as anteriores
        await db.send(new TransactWriteCommand({
          TransactItems: [
            { Update: { TableName: table, Key: { pk: SYS, sk: 'rev' }, UpdateExpression: 'SET rev = :n', ConditionExpression: 'attribute_not_exists(rev) OR rev = :c', ExpressionAttributeValues: { ':n': next, ':c': cur } } },
            ...ops.map(o => ({ Put: { TableName: table, Item: { pk: PK, sk: o.sk, rev: next, data: o.data } } })),
          ],
        }));
        return next;
      } catch (e: any) {
        if (!/TransactionCanceled|TransactionConflict/.test(e.name) || i >= 6) throw e;
        await new Promise(ok => setTimeout(ok, 30 * 2 ** i * Math.random() + 10));
      }
    }
  }

  return {
    rev,
    async since(n) {
      const out: Change[] = [];
      let start: Record<string, any> | undefined;
      do {
        const res = await db.send(new QueryCommand({
          TableName: table, IndexName: 'rev', ConsistentRead: true, ExclusiveStartKey: start,
          KeyConditionExpression: 'pk = :p AND rev > :n', ExpressionAttributeValues: { ':p': PK, ':n': n },
        }));
        for (const i of res.Items ?? []) out.push({ sk: i.sk, data: i.data ?? null, rev: i.rev });
        start = res.LastEvaluatedKey;
      } while (start);
      return out;
    },
    async apply(ops) {
      const last = [...new Map(ops.map(o => [o.sk, o])).values()]; // a mesma chave duas vezes: vale a última
      let n = await rev();
      for (let i = 0; i < last.length; i += 90) n = await applyChunk(last.slice(i, i + 90));
      return n;
    },
    async once(id, ttl) {
      try {
        await db.send(new PutCommand({ TableName: table, Item: { pk: SYS, sk: `uso#${id}`, ttl: now() + ttl }, ConditionExpression: 'attribute_not_exists(pk)' }));
        return true;
      } catch (e: any) { if (e.name === 'ConditionalCheckFailedException') return false; throw e; }
    },
    async count(id, ttl, add) {
      const sk = `conta#${id}#${Math.floor(now() / ttl)}`;
      const res = await db.send(new UpdateCommand({
        TableName: table, Key: { pk: SYS, sk }, UpdateExpression: 'ADD n :a SET #t = :t', ReturnValues: 'ALL_NEW',
        ExpressionAttributeNames: { '#t': 'ttl' }, ExpressionAttributeValues: { ':a': add, ':t': now() + ttl * 2 },
      }));
      return res.Attributes?.n ?? 0;
    },
  };
}

const FIN = 'financas', ACESSO = 'financas-acesso', ICONES = 'financas-icones';
/** Finanças: partição própria, sem o número `rev` nos itens, então o índice da sincronização da dieta nem os enxerga. */
export function dynamoFinStore(table: string): FinStore {
  const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });
  const rev = async () => (await db.send(new GetCommand({ TableName: table, Key: { pk: SYS, sk: 'financas-rev' }, ConsistentRead: true }))).Item?.n ?? 0;
  const bump = () => db.send(new UpdateCommand({ TableName: table, Key: { pk: SYS, sk: 'financas-rev' }, UpdateExpression: 'ADD n :u', ExpressionAttributeValues: { ':u': 1 } }));
  async function query(pk: string) {
    const out: Record<string, any>[] = [];
    let start: Record<string, any> | undefined;
    do {
      const res = await db.send(new QueryCommand({ TableName: table, ConsistentRead: true, ExclusiveStartKey: start, KeyConditionExpression: 'pk = :p', ExpressionAttributeValues: { ':p': pk } }));
      out.push(...(res.Items ?? []));
      start = res.LastEvaluatedKey;
    } while (start);
    return out;
  }
  return {
    rev,
    all: async () => Object.fromEntries((await query(FIN)).map(i => [i.sk, i.data])) as FinDb,
    async write(ops) {
      const reqs = ops.map(o => (o.data === null ? { DeleteRequest: { Key: { pk: FIN, sk: o.sk } } } : { PutRequest: { Item: { pk: FIN, sk: o.sk, data: o.data, ...(o.ttl ? { ttl: o.ttl } : {}) } } }));
      const lotes = Array.from({ length: Math.ceil(reqs.length / 25) }, (_, i) => reqs.slice(i * 25, i * 25 + 25));
      const um = async (lote: any[]) => {
        for (let i = 0; lote.length; i++) {
          const res = await db.send(new BatchWriteCommand({ RequestItems: { [table]: lote } }));
          lote = res.UnprocessedItems?.[table] ?? [];
          if (lote.length && i >= 7) throw new Error('banco ocupado');
          if (lote.length) await new Promise(ok => setTimeout(ok, 50 * 2 ** i));
        }
      };
      try { for (let i = 0; i < lotes.length; i += 8) await Promise.all(lotes.slice(i, i + 8).map(um)); }
      finally { await bump(); } // mesmo pela metade: quem tem a leitura guardada precisa ler de novo
    },
    icones: async () => Object.fromEntries((await query(ICONES)).map(i => [i.sk, i.data])),
    poeIcone: async (id, i) => { await db.send(new PutCommand({ TableName: table, Item: { pk: ICONES, sk: id, data: i } })); },
    async lock(sec) {
      const t = Math.floor(Date.now() / 1000);
      try {
        await db.send(new PutCommand({ TableName: table, Item: { pk: SYS, sk: 'financas-trava', ate: t + sec }, ConditionExpression: 'attribute_not_exists(pk) OR ate < :t', ExpressionAttributeValues: { ':t': t } }));
        return true;
      } catch (e: any) { if (e.name === 'ConditionalCheckFailedException') return false; throw e; }
    },
    unlock: async () => { await db.send(new PutCommand({ TableName: table, Item: { pk: SYS, sk: 'financas-trava', ate: 0 } })); },
    grants: async () => (await query(ACESSO)).map(i => i.data as Grant),
    grant: async id => (await db.send(new GetCommand({ TableName: table, Key: { pk: ACESSO, sk: id }, ConsistentRead: true }))).Item?.data ?? null,
    allow: async g => { await db.send(new PutCommand({ TableName: table, Item: { pk: ACESSO, sk: g.id, data: g } })); },
    revoke: async id => { await db.send(new DeleteCommand({ TableName: table, Key: { pk: ACESSO, sk: id } })); },
  };
}
