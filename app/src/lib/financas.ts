// Finanças: o que o servidor manda para as telas (server/src/financas) e como escrever os valores. Nenhuma conta é feita aqui:
// o painel, o app, os widgets da tela inicial e o Claude mostram o número que o servidor calculou.
// valor: positivo = entrou, negativo = saiu. Datas 'AAAA-MM-DD', meses e faturas 'AAAA-MM' (fatura = mês em que vence).

export type TipoMov = 'gasto' | 'estorno' | 'entrada' | 'fatura' | 'pagamento' | 'interna' | 'investimento';
export type QuemMarcou = 'pessoa' | 'claude' | 'regra' | 'sugestao';
export interface Movimento {
  id: string; data: string; nome: string; descricao: string; valor: number; tipo: TipoMov; entrada: string | null;
  conta: string; conta_nome: string; cartao: boolean; fatura: string | null; parcela: number | null; parcelas: number | null; pendente: boolean;
  categoria: string | null; categoria_nome: string; categoria_por: QuemMarcou | null;
  de_quem: string | null; de_outros: number; recebido: number; falta: number; // o que é de outras pessoas, e quanto já voltou
  partes: Parte[]; minha: number; minha_pct: number; icone: string | null;
  nota: string | null; manual: boolean; oculta: boolean; editada: boolean; pix: { id: string; valor: number }[];
}
/** O pedaço de uma compra que é de outra pessoa. */
export interface Parte { quem: string | null; valor: number; pct: number; recebido: number; falta: number }
export interface Devedor { quem: string; valor: number; recebido: number; falta: number }
export interface Gasto { id: string; nome: string; total: number; outros: number; anterior: number; outros_antes: number } // total = seu
export interface Futuros { total: number; minha: number; outros: number; meses: { mes: string; total: number; minha: number; outros: number }[]; pessoas: Devedor[]; itens: Movimento[] }
export type Modo = 'meu' | 'tudo' | 'outros' | 'futuros';
export const MODOS: { id: Modo; nome: string }[] = [{ id: 'meu', nome: 'Meu' }, { id: 'tudo', nome: 'Tudo' }, { id: 'outros', nome: 'Outras pessoas' }, { id: 'futuros', nome: 'Futuros' }];
/** Quanto este gasto vale no modo escolhido. */
export const noModo = (g: { total: number; outros: number }, modo: Modo) => (modo === 'meu' ? g.total : modo === 'outros' ? g.outros : g.total + g.outros);
/** Quanto um movimento vale no modo, com sinal. Zero = não aparece nele. */
export const noValor = (m: Movimento, modo: Modo) => {
  if (modo === 'tudo' || modo === 'futuros') return m.valor;
  const gasto = m.tipo === 'gasto' || (m.tipo === 'fatura' && !!m.categoria);
  return modo === 'outros' ? (gasto ? -m.de_outros : 0) : m.tipo === 'estorno' && m.cartao ? m.valor : gasto ? -m.minha : 0;
};
/** Quanto um movimento pesa no total de gastos do modo. Zero = não foi contado. Segue as contas do servidor (`meu` e `deles`). */
export const contado = (m: Movimento, modo: Modo) => {
  if (m.tipo === 'estorno') return m.cartao && modo !== 'outros' ? -m.valor : 0;
  if (m.tipo !== 'gasto' && !(m.tipo === 'fatura' && m.categoria)) return 0;
  return modo === 'outros' ? m.de_outros : modo === 'meu' ? m.minha : -m.valor;
};
/** As transações por trás do número de uma categoria. id vazio = sem categoria. */
export const daCategoria = (ms: Movimento[], id: string, modo: Modo) => ms.filter(m => (m.categoria ?? '') === id && contado(m, modo));
export interface Categoria { id: string; nome: string; propria: boolean }
export interface Caixa {
  entrou: number; saiu: number; sobra: number; guardou: number;
  entradas: { trabalho: number; reembolsos: number; rendimentos: number; outras: number };
  saidas: { faturas: number; outras: number };
}
export interface Fatura {
  ciclo: string; total: number; minha: number; outros: number; recebido: number; empresa: number; aberta: boolean; vence: string | null;
  a_vir: number; gastos: { id: string; nome: string; total: number; outros: number }[]; pessoas: Devedor[]; // a_vir = parcelas desta fatura que ainda não entraram
  cartoes: { nome: string; final: string; total: number; vence: string | null }[];
}
export interface Divida { quem: string; falta: number; compras: { id: string; nome: string; data: string; falta: number; valor: number; pct: number; icone: string | null; categoria: string | null }[] }
export interface Palpite { pix: string; quem: string; valor: number; data: string; compras: { id: string; nome: string; data: string; valor: number; quem?: string }[] }
export interface Ativo {
  id: string; nome: string; codigo: string | null; tipo: string; tipo_nome: string; saldo: number; quantidade: number | null; aplicado: number | null; rendeu: number | null;
  emissao: string | null; vencimento: string | null; taxa: string | null; emissor: string | null; manual: boolean;
}
export interface Investido { total: number; tipos: { tipo: string; nome: string; total: number }[]; ativos: Ativo[]; linha: { data: string; total: number }[] }
export interface Estado { ligado: boolean; atualizar: boolean; ultima: string | null; aviso: string | null; consentimento: string | null }
export interface Acesso { id: string; nome: string; criado: string; este: boolean }
export interface VistaFinancas {
  estado: Estado; hoje: string; mes: string; meses: string[]; saldo: number | null;
  caixa: Caixa; historico: { mes: string; entrou: number; saiu: number; faturas: number }[];
  ciclo: string; faturas: Fatura[]; gastos: Gasto[]; pessoas: Devedor[]; futuros: Futuros; icones: Record<string, string>; // ícone pronto: chave e versão
  meses_tudo: { mes: string; total: number }[];
  passado: { mes: string; gastos: { nome: string; total: number }[] };
  receber: { total: number; pessoas: Divida[]; palpites: Palpite[] };
  movimentos: Movimento[]; ultimos: Movimento[]; categorias: Categoria[]; investido: Investido; acessos: Acesso[];
}

export const reais = (v: number, centavos = true) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: centavos ? 2 : 0, maximumFractionDigits: centavos ? 2 : 0 });
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const mesCurto = (m: string) => `${MESES[+m.slice(5, 7) - 1].slice(0, 3)}/${m.slice(2, 4)}`;
export const mesLongo = (m: string) => `${MESES[+m.slice(5, 7) - 1]} de ${m.slice(0, 4)}`;
export const diaMes = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
/** Marcas redondas do eixo, do zero (ou de `de`) até o teto. */
export function eixo(max: number, min = 0, quantas = 3): { lo: number; hi: number; marcas: number[] } {
  const faixa = Math.max(max - min, 1), bruto = faixa / quantas, p = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k >= bruto)!;
  const lo = Math.floor(min / passo) * passo, hi = Math.max(lo + passo, Math.ceil(max / passo) * passo), marcas: number[] = [];
  for (let v = lo; v <= hi + passo / 1e6; v += passo) marcas.push(Math.round(v * 100) / 100);
  return { lo, hi, marcas };
}
/** 1.234 -> "1,2 mil": para eixo e barra estreita. */
export const curto = (v: number) => {
  const a = Math.abs(v), n = (x: number, d: number) => x.toLocaleString('pt-BR', { maximumFractionDigits: d });
  return a >= 1e6 ? `${n(v / 1e6, 1)} mi` : a >= 1e3 ? `${n(v / 1e3, a < 1e4 ? 1 : 0)} mil` : n(v, 0);
};
