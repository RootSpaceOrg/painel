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
export interface Parte { quem: string | null; valor: number; pct: number; recebido: number; falta: number; quando: Combinado[] } // quando = em que mês ela combinou pagar o que falta
export interface Combinado { mes: string; valor: number }
/** Um dinheiro que ainda vai entrar ou sair, no mês em que passa pela conta. outros = quanto do que sai é de outras pessoas. */
export interface Previsao { tipo: 'entra' | 'sai'; id: string | null; nome: string; quem: string | null; valor: number; outros: number; data: string | null; atrasada: boolean; icone: string | null; categoria: string | null }
export interface Previsto { entra: number; sai: number; sai_outros: number; meses: { mes: string; entra: number; sai: number; sai_outros: number; itens: Previsao[] }[]; sem_data: Previsao[] }
export interface Devedor { quem: string; valor: number; recebido: number; falta: number }
export interface Gasto { id: string; nome: string; total: number; outros: number; anterior: number; outros_antes: number } // total = seu
export interface Futuros { total: number; minha: number; outros: number; meses: { mes: string; total: number; minha: number; outros: number }[]; pessoas: Devedor[]; itens: Movimento[] }
export type Modo = 'meu' | 'tudo' | 'outros';
export const MODOS: { id: Modo; nome: string }[] = [{ id: 'meu', nome: 'Meu' }, { id: 'tudo', nome: 'Tudo' }, { id: 'outros', nome: 'Outras pessoas' }];
/** Quanto este gasto vale no modo escolhido. */
export const noModo = (g: { total: number; outros: number }, modo: Modo) => (modo === 'meu' ? g.total : modo === 'outros' ? g.outros : g.total + g.outros);
/** Quanto um movimento vale no modo, com sinal. Zero = não aparece nele. */
export const noValor = (m: Movimento, modo: Modo) => {
  if (modo === 'tudo') return m.valor;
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
  cartoes: { nome: string; final: string; total: number; outros: number; vence: string | null; paga: boolean }[];
}
export interface Divida { quem: string; falta: number; compras: { id: string; nome: string; data: string; falta: number; valor: number; pct: number; icone: string | null; categoria: string | null; quando: Combinado[] }[] }
export interface Palpite { pix: string; quem: string; valor: number; data: string; compras: { id: string; nome: string; data: string; valor: number; quem?: string }[] }
export interface Ativo {
  id: string; nome: string; codigo: string | null; tipo: string; tipo_nome: string; saldo: number; quantidade: number | null; aplicado: number | null; rendeu: number | null;
  emissao: string | null; vencimento: string | null; taxa: string | null; emissor: string | null; manual: boolean;
  icone: string | null; pct: number; valorizou: number | null; renda: number; // pct = fatia da carteira; valorizou = só preço, desde o começo do histórico; renda = o que pagou em 12 meses
}
/** De onde vem a renda: um investimento, um que já saiu da carteira, ou a própria conta. pct = quanto pagou em 12 meses sobre o valor de hoje. */
export interface FonteRenda { id: string; nome: string; codigo: string | null; tipo: string; icone: string | null; na_carteira: boolean; total: number; vezes: number; ultimo: string; pct: number | null }
export interface PagamentoRenda { id: string; data: string; valor: number; fonte: string; que: string }
export interface Renda { total: number; media: number | null; meses: { mes: string; total: number }[]; fontes: FonteRenda[]; itens: PagamentoRenda[] }
export interface Aporte { mes: string; aplicou: number; resgatou: number }
export interface Investido {
  total: number; tipos: { tipo: string; nome: string; total: number; quantos: number }[]; ativos: Ativo[];
  linha: { data: string; total: number; valorizou: number | null }[]; desde: string | null; cegos: number; // valorizou = acumulado, só preço; desde = primeiro dia em que dá para separar isso; cegos = quantos não dizem a quantidade
  compra: { aplicado: number; rendeu: number; pct: number; quantos: number; sem: number } | null; // ganho desde a compra, só onde o banco diz quanto foi aplicado
  renda: Renda; aportes: Aporte[];
}
export interface Estado { ligado: boolean; atualizar: boolean; ultima: string | null; aviso: string | null; consentimento: string | null }
export interface Acesso { id: string; nome: string; criado: string; este: boolean }
export interface VistaFinancas {
  estado: Estado; hoje: string; mes: string; meses: string[]; saldo: number | null;
  caixa: Caixa; historico: { mes: string; entrou: number; saiu: number; faturas: number }[];
  ciclo: string; faturas: Fatura[]; gastos: Gasto[]; pessoas: Devedor[]; futuros: Futuros; previsto: Previsto; icones: Record<string, string>; // ícone pronto: chave e versão
  meses_tudo: { mes: string; total: number }[];
  passado: { mes: string; gastos: { id: string; nome: string; total: number }[] };
  receber: { total: number; pessoas: Divida[]; palpites: Palpite[] };
  // devidas = compras de outros meses que ainda têm parte a receber
  movimentos: Movimento[]; ultimos: Movimento[]; devidas: Movimento[]; categorias: Categoria[]; investido: Investido; acessos: Acesso[];
}

/** Cor de cada categoria, clara o bastante para o fundo escuro de todos os temas. Verde e vermelho ficam para o dinheiro que entra e sai. */
const CORES: Record<string, string> = {
  mercado: '#c5e063', restaurante: '#ffa45c', delivery: '#ff80b5', transporte: '#45d0c8', combustivel: '#c9a27a', moradia: '#6bb5ff', contas: '#ffd84d', saude: '#7fe3d4', academia: '#a8b545', educacao: '#8f9dff', assinaturas: '#b990ff', ferramentas: '#9db2bf',
  lazer: '#ee82ee', viagem: '#4fc3f7', roupas: '#f7aed0', compras: '#ffbf47', eletronicos: '#63e0f2', casa: '#dcb27c', pets: '#ffb8a0', presentes: '#f48fb1', seguros: '#8cc7bd', impostos: '#c4b0a8', tarifas: '#ccd5db', pessoas: '#a5aee0', 'outro-cartao': '#b59a8f',
};
const SOBRAS = ['#d6a2e8', '#8fd3ff', '#e6c84f', '#f2a07b', '#9fd8c0', '#c2c9f5', '#e59bbf'];
export const corDe = (id: string | null) => (!id ? '#9a9aa2' : CORES[id] ?? SOBRAS[[...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7) % SOBRAS.length]);
/** Cor de cada tipo de investimento. Verde e vermelho ficam para ganho e perda. */
const TIPOS_COR: Record<string, string> = { acao: '#6bb5ff', fii: '#ffa45c', tesouro: '#ffd84d', cdb: '#b990ff', etf: '#ff80b5', lci: '#45d0c8', bdr: '#8f9dff', fundo: '#dcb27c', cri: '#c5e063', renda: '#ee82ee', previdencia: '#c4b0a8', conta: '#9db2bf' };
export const corDoTipo = (t: string) => TIPOS_COR[t] ?? '#9a9aa2';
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
// ---------- investimentos ----------
/** O código da B3. O banco também manda o código interno de títulos e CDBs, que não diz nada a ninguém. */
export const ticker = (c?: string | null) => (/^[A-Z]{4}\d{1,2}$/.test(c ?? '') ? c! : null);
export interface Ganho { v: number; pct: number | null; compra: boolean } // compra = desde a compra; senão, desde que o painel guarda a carteira
/** Quanto um investimento ganhou ou perdeu. null = o banco não diz, e o painel ainda não tem dois dias para comparar. */
export const ganho = (a: Ativo): Ganho | null => a.rendeu !== null ? { v: a.rendeu, pct: a.aplicado ? (a.rendeu / a.aplicado) * 100 : null, compra: true } : a.valorizou !== null ? { v: a.valorizou, pct: a.saldo - a.valorizou > 0 ? (a.valorizou / (a.saldo - a.valorizou)) * 100 : null, compra: false } : null;
export const porcento = (v: number, casas = 1) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: casas })}%`;
/** O que mudou na carteira numa janela da linha: quanto foi preço e quanto foi dinheiro que entrou ou saiu. */
export function crescimento(linha: Investido['linha'], de: string) {
  const ps = linha.filter(p => p.data >= de), base = ps.find(p => p.valorizou !== null), fim = ps.at(-1);
  if (!base || !fim || fim === base || fim.valorizou === null) return null;
  const preco = Math.round((fim.valorizou - base.valorizou!) * 100) / 100;
  return { desde: base.data, preco, novo: Math.round((fim.total - base.total - preco) * 100) / 100, pct: base.total ? (preco / base.total) * 100 : null };
}
