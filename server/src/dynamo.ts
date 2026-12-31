import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, TransactWriteCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import type { Change, Op, Store } from './store.ts';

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
