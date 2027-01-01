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

// Novo widget = um componente com prop `expanded` + uma linha aqui.
export interface WidgetDef { label: string; comp: Component<{ expanded?: boolean }>; size: [number, number]; min: [number, number]; bare?: boolean; immersive?: boolean }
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
  finBill: { label: 'Fatura', comp: FinBill, size: [4, 4], min: [3, 3] },
  finCats: { label: 'Gastos por categoria', comp: FinCats, size: [4, 5], min: [3, 3] },
  finTx: { label: 'Transações', comp: FinTx, size: [5, 8], min: [3, 3] },
  finAsk: { label: 'Dúvidas do Claude', comp: FinAsk, size: [3, 3], min: [2, 2] },
  finChat: { label: 'Chat', comp: FinChat, size: [3, 5], min: [3, 3] },
};
