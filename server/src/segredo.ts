// A chave da Pluggy mora só no Parameter Store da AWS (SecureString), posta à mão pelo dono. Nunca no código, no GitHub, no estado do Terraform nem no registro.
//   {"clientId": "...", "clientSecret": "...", "itemIds": ["..."]}
import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import type { PluggyCfg } from './financas/pluggy.ts';

const NOME = process.env.PARAMETRO_PLUGGY ?? '/painel/pluggy';
let ssm: SSMClient | undefined, guardada: PluggyCfg | null = null, ate = 0;
export async function chaveDaPluggy(): Promise<PluggyCfg | null> {
  if (Date.now() < ate) return guardada;
  try {
    const v = JSON.parse((await (ssm ??= new SSMClient({})).send(new GetParameterCommand({ Name: NOME, WithDecryption: true }))).Parameter?.Value ?? '');
    const itens = Array.isArray(v.itemIds) ? v.itemIds.filter((x: unknown) => typeof x === 'string' && x) : [];
    guardada = typeof v.clientId === 'string' && typeof v.clientSecret === 'string' && itens.length ? { clientId: v.clientId, clientSecret: v.clientSecret, itemIds: itens } : null;
    if (!guardada) console.error('financas: o parâmetro da Pluggy está incompleto');
  } catch (e: any) {
    guardada = null;
    if (e?.name !== 'ParameterNotFound') console.error('financas: não li o parâmetro da Pluggy', e?.name); // só o nome do erro, nunca o conteúdo
  }
  ate = Date.now() + (guardada ? 10 : 1) * 60_000; // sem chave ainda: olha de novo em um minuto
  return guardada;
}
