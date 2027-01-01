import FitToday from '../widgets/FitToday.svelte';
import FitBalance from '../widgets/FitBalance.svelte';
import FitWeek from '../widgets/FitWeek.svelte';
import FitWeightDay from '../widgets/FitWeightDay.svelte';
import FitWeightWeek from '../widgets/FitWeightWeek.svelte';
import FitEaten from '../widgets/FitEaten.svelte';
import FitPlan from '../widgets/FitPlan.svelte';

// alturas em em: crescem junto com o tamanho de letra do Android
export const WIDGETS = [
  { id: 'hoje', label: '', comp: FitToday, height: 'auto', props: { compact: true } },
  { id: 'refeicoes', label: 'Refeições', comp: FitEaten, height: 'auto', props: {} },
  { id: 'semana', label: 'Semana', comp: FitBalance, height: '23em', props: {} },
  { id: 'peso', label: 'Peso', comp: FitWeek, height: '22.5em', props: {} },
  { id: 'peso-dia', label: 'Peso por dia', comp: FitWeightDay, height: '22em', props: {} },
  { id: 'peso-semana', label: 'Peso por semana', comp: FitWeightWeek, height: '22em', props: {} },
  { id: 'metas', label: 'Metas', comp: FitPlan, height: '19.5em', props: {} },
];
