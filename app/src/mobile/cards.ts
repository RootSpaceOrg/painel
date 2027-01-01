import type { Component } from 'svelte';
import FitToday from '../widgets/FitToday.svelte';
import FitBalance from '../widgets/FitBalance.svelte';
import FitWeightDay from '../widgets/FitWeightDay.svelte';
import FitWeightWeek from '../widgets/FitWeightWeek.svelte';
import FitEaten from '../widgets/FitEaten.svelte';
import FitPlan from '../widgets/FitPlan.svelte';
import CashMonth from '../widgets/CashMonth.svelte';
import CashBill from '../widgets/CashBill.svelte';
import CashPaid from '../widgets/CashPaid.svelte';
import CashCats from '../widgets/CashCats.svelte';
import CashOwed from '../widgets/CashOwed.svelte';
import CashTx from '../widgets/CashTx.svelte';
import InvLine from '../widgets/InvLine.svelte';
import InvTypes from '../widgets/InvTypes.svelte';
import InvList from '../widgets/InvList.svelte';

// alturas em em: crescem junto com o tamanho de letra do Android
export interface Card { id: string; label: string; comp: Component<any>; height: string; props?: object }
export const DIETA: Card[] = [
  { id: 'hoje', label: '', comp: FitToday, height: 'auto', props: { compact: true } },
  { id: 'refeicoes', label: 'Refeições', comp: FitEaten, height: 'auto' },
  { id: 'semana', label: 'Semana', comp: FitBalance, height: '23.5em' },
  { id: 'peso-dia', label: 'Peso por dia', comp: FitWeightDay, height: '22.5em' },
  { id: 'peso-semana', label: 'Peso por semana', comp: FitWeightWeek, height: '22.5em' },
  { id: 'metas', label: 'Metas', comp: FitPlan, height: '20em' },
];
export const CONTA: Card[] = [
  { id: 'caixa', label: 'Entradas e saídas', comp: CashMonth, height: '25.5em' },
  { id: 'fatura', label: 'Fatura do cartão', comp: CashBill, height: 'auto' },
  { id: 'receber', label: 'A receber', comp: CashOwed, height: 'auto' },
  { id: 'gastos', label: 'Gastos por categoria', comp: CashCats, height: 'auto' },
  { id: 'pagas', label: 'Faturas pagas', comp: CashPaid, height: 'auto' },
  { id: 'movimentos', label: 'Movimentos', comp: CashTx, height: 'auto' },
];
export const INVESTE: Card[] = [
  { id: 'evolucao', label: 'Evolução', comp: InvLine, height: '22em' },
  { id: 'tipos', label: 'Por tipo', comp: InvTypes, height: 'auto' },
  { id: 'carteira', label: 'Carteira', comp: InvList, height: 'auto' },
];
