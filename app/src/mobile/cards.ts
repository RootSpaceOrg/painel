import type { Component } from 'svelte';
import FitToday from '../widgets/FitToday.svelte';
import FitBalance from '../widgets/FitBalance.svelte';
import FitWeightDay from '../widgets/FitWeightDay.svelte';
import FitWeightWeek from '../widgets/FitWeightWeek.svelte';
import FitEaten from '../widgets/FitEaten.svelte';
import FitPlan from '../widgets/FitPlan.svelte';
import CashMonth from '../widgets/CashMonth.svelte';
import CashBill from '../widgets/CashBill.svelte';
import CashNext from '../widgets/CashNext.svelte';
import CashPaid from '../widgets/CashPaid.svelte';
import CashSpend from '../widgets/CashSpend.svelte';
import CashTx from '../widgets/CashTx.svelte';
import InvLine from '../widgets/InvLine.svelte';
import InvIncome from '../widgets/InvIncome.svelte';
import InvSources from '../widgets/InvSources.svelte';
import InvTypes from '../widgets/InvTypes.svelte';
import InvList from '../widgets/InvList.svelte';
import InvMoves from '../widgets/InvMoves.svelte';
import InvDue from '../widgets/InvDue.svelte';

// alturas em em: crescem junto com o tamanho de letra do Android
export interface Card { id: string; label: string; comp: Component<any>; height: string; props?: object; modos?: boolean; linha?: boolean } // linha = gráfico de linha, na cor das linhas; modos = segue o controle Meu, Tudo, Outras pessoas do topo
export const DIETA: Card[] = [
  { id: 'hoje', label: '', comp: FitToday, height: 'auto', props: { compact: true } },
  { id: 'refeicoes', label: 'Refeições', comp: FitEaten, height: 'auto' },
  { id: 'semana', label: 'Semana', comp: FitBalance, height: '24.5em' },
  { id: 'peso-dia', label: 'Peso por dia', comp: FitWeightDay, height: '23.5em', linha: true },
  { id: 'peso-semana', label: 'Peso por semana', comp: FitWeightWeek, height: '23.5em' },
  { id: 'metas', label: 'Metas', comp: FitPlan, height: '21em' },
];
export const CONTA: Card[] = [
  { id: 'gastos', label: 'Gastos', comp: CashSpend, height: 'auto', modos: true },
  { id: 'movimentos', label: 'Movimentos', comp: CashTx, height: 'auto', props: { controle: false }, modos: true },
  { id: 'futuros', label: 'Futuros', comp: CashNext, height: 'auto' },
  { id: 'fatura', label: 'Fatura do cartão', comp: CashBill, height: 'auto', props: { controle: false }, modos: true },
  { id: 'caixa', label: 'Entradas e saídas', comp: CashMonth, height: '27em' },
  { id: 'pagas', label: 'Faturas pagas', comp: CashPaid, height: 'auto' },
];
export const INVESTE: Card[] = [
  { id: 'crescimento', label: 'Crescimento', comp: InvLine, height: 'auto', linha: true },
  { id: 'renda', label: 'Renda por mês', comp: InvIncome, height: 'auto' },
  { id: 'fontes', label: 'De onde vem a renda', comp: InvSources, height: 'auto' },
  { id: 'tipos', label: 'Por categoria', comp: InvTypes, height: 'auto' },
  { id: 'carteira', label: 'Carteira', comp: InvList, height: 'auto' },
  { id: 'aportes', label: 'Aplicações e resgates', comp: InvMoves, height: 'auto' },
  { id: 'vencimentos', label: 'Vencimentos', comp: InvDue, height: 'auto' },
];
