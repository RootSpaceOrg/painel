import type { Component } from 'svelte';
import type { WidgetType } from '../lib/state.svelte';
import Clock from './Clock.svelte';
import Media from './Media.svelte';
import Todo from './Todo.svelte';
import Habits from './Habits.svelte';
import Agenda from './Agenda.svelte';
import Hardware from './Hardware.svelte';
import Mixer from './Mixer.svelte';
import Bluetooth from './Bluetooth.svelte';
import FitToday from './FitToday.svelte';
import FitBalance from './FitBalance.svelte';
import FitWeek from './FitWeek.svelte';
import FitWeightDay from './FitWeightDay.svelte';
import FitWeightWeek from './FitWeightWeek.svelte';
import FitPlan from './FitPlan.svelte';
import FitEaten from './FitEaten.svelte';
import FinBill from './FinBill.svelte';
import FinCats from './FinCats.svelte';
import FinTx from './FinTx.svelte';
import FinAsk from './FinAsk.svelte';
import FinChat from './FinChat.svelte';
import CashMonth from './CashMonth.svelte';
import CashBill from './CashBill.svelte';
import CashPaid from './CashPaid.svelte';
import CashCats from './CashCats.svelte';
import CashNext from './CashNext.svelte';
import CashOwed from './CashOwed.svelte';
import CashTx from './CashTx.svelte';
import InvLine from './InvLine.svelte';
import InvIncome from './InvIncome.svelte';
import InvSources from './InvSources.svelte';
import InvTypes from './InvTypes.svelte';
import InvList from './InvList.svelte';
import InvMoves from './InvMoves.svelte';
import InvDue from './InvDue.svelte';

// Novo widget = um componente com prop `expanded` + uma linha aqui. `velho`: saiu da lista de + widget, mas quem já tem continua com ele.
export interface WidgetDef { label: string; comp: Component<any>; props?: object; velho?: boolean; size: [number, number]; min: [number, number]; bare?: boolean; immersive?: boolean }
export const WIDGETS: Record<WidgetType, WidgetDef> = {
  clock: { label: 'Relógio', comp: Clock, size: [4, 3], min: [2, 2], bare: true },
  media: { label: 'Tocando agora', comp: Media, size: [5, 3], min: [3, 2], bare: true, immersive: true },
  todo: { label: 'Tarefas', comp: Todo, size: [4, 5], min: [2, 3] },
  habits: { label: 'Metas do dia', comp: Habits, size: [4, 4], min: [2, 2] },
  agenda: { label: 'Agenda', comp: Agenda, size: [4, 5], min: [2, 2] },
  hardware: { label: 'Sistema', comp: Hardware, size: [6, 3], min: [3, 2] },
  mixer: { label: 'Volume', comp: Mixer, size: [3, 3], min: [2, 2] },
  bluetooth: { label: 'Bluetooth', comp: Bluetooth, size: [3, 2], min: [2, 2] },
  fitToday: { label: 'Hoje', comp: FitToday, size: [4, 8], min: [4, 6] },
  fitBalance: { label: 'Semana', comp: FitBalance, size: [4, 4], min: [3, 3] },
  fitWeek: { label: 'Peso', comp: FitWeek, size: [4, 4], min: [3, 3] },
  fitWeightDay: { label: 'Peso por dia', comp: FitWeightDay, size: [4, 4], min: [3, 3] },
  fitWeightWeek: { label: 'Peso por semana', comp: FitWeightWeek, size: [4, 4], min: [3, 3] },
  fitEaten: { label: 'Refeições', comp: FitEaten, size: [5, 4], min: [3, 3] },
  fitPlan: { label: 'Metas', comp: FitPlan, size: [3, 4], min: [3, 3] },
  // finanças do servidor: as mesmas do celular e do Claude
  cashCats: { label: 'Gastos: meu', comp: CashCats, props: { modo: 'meu' }, size: [4, 5], min: [3, 3] },
  cashAll: { label: 'Gastos: tudo', comp: CashCats, props: { modo: 'tudo' }, size: [4, 5], min: [3, 3] },
  cashOwed: { label: 'Gastos: outras pessoas', comp: CashOwed, size: [4, 5], min: [3, 3] },
  cashNext: { label: 'Futuros', comp: CashNext, size: [4, 5], min: [3, 3] },
  cashBill: { label: 'Fatura do cartão', comp: CashBill, size: [4, 4], min: [3, 3] },
  cashPaid: { label: 'Faturas pagas', comp: CashPaid, size: [4, 4], min: [3, 3] },
  cashMonth: { label: 'Entradas e saídas', comp: CashMonth, size: [4, 5], min: [3, 4] },
  cashTx: { label: 'Movimentos', comp: CashTx, size: [4, 8], min: [3, 4] },
  invLine: { label: 'Investimentos: crescimento', comp: InvLine, size: [5, 5], min: [3, 4] },
  invIncome: { label: 'Investimentos: renda por mês', comp: InvIncome, size: [4, 5], min: [3, 3] },
  invSources: { label: 'Investimentos: de onde vem a renda', comp: InvSources, size: [3, 5], min: [3, 3] },
  invTypes: { label: 'Investimentos: por categoria', comp: InvTypes, size: [3, 4], min: [3, 3] },
  invList: { label: 'Investimentos: carteira', comp: InvList, size: [4, 5], min: [3, 3] },
  invMoves: { label: 'Investimentos: aplicações e resgates', comp: InvMoves, size: [3, 3], min: [3, 3] },
  invDue: { label: 'Investimentos: vencimentos', comp: InvDue, size: [3, 3], min: [3, 2] },
  // projeto "financeiro", só nesta máquina
  finBill: { label: 'Fatura (financeiro local)', comp: FinBill, velho: true, size: [4, 4], min: [3, 3] },
  finCats: { label: 'Gastos por categoria (local)', comp: FinCats, velho: true, size: [4, 5], min: [3, 3] },
  finTx: { label: 'Transações (local)', comp: FinTx, velho: true, size: [5, 8], min: [3, 3] },
  finAsk: { label: 'Dúvidas do Claude (local)', comp: FinAsk, size: [3, 3], min: [2, 2] },
  finChat: { label: 'Chat (local)', comp: FinChat, size: [3, 5], min: [3, 3] },
};
