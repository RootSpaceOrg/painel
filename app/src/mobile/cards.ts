import FitToday from '../widgets/FitToday.svelte';
import FitBalance from '../widgets/FitBalance.svelte';
import FitWeek from '../widgets/FitWeek.svelte';
import FitEaten from '../widgets/FitEaten.svelte';
import FitPlan from '../widgets/FitPlan.svelte';

export const WIDGETS = [
  { id: 'hoje', label: '', comp: FitToday, height: 'auto' },
  { id: 'refeicoes', label: 'Refeições', comp: FitEaten, height: 'auto' },
  { id: 'semana', label: 'Semana', comp: FitBalance, height: '320px' },
  { id: 'peso', label: 'Peso', comp: FitWeek, height: '310px' },
  { id: 'metas', label: 'Metas', comp: FitPlan, height: '270px' },
];
