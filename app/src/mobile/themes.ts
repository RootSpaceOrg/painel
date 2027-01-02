// Cores dos gráficos do celular: no app e nos widgets da tela inicial (Theme.java guarda a escolha).
// main é a linha, as barras de peso e "na meta"; warn é "acima". Em todo tema os dois têm claridades diferentes, e o texto diz o mesmo.
export interface Theme { id: string; name: string; prot: string; carb: string; fat: string; main: string; warn: string }
const t = (id: string, name: string, prot: string, carb: string, fat: string, main = prot, warn = carb): Theme => ({ id, name, prot, carb, fat, main, warn });
const native = () => (window as any).PainelApp;

export const THEMES: Theme[] = [
  t('', 'Original', '#ffd43b', '#4dabf7', '#ff6b6b', '#f4f4f7', '#e8c27c'),
  t('pb', 'Preto e branco', '#f6f6f6', '#a6a6a6', '#767676'),
  t('azul', 'Azul', '#cbe2fc', '#65a9f7', '#0c72e7', '#a4ccfa', '#3b92f5'),
  t('verde', 'Verde', '#b3eccf', '#2fbc76', '#218654', '#75dca9', '#29a467'),
  t('sol', 'Pôr do sol', '#ffd98a', '#ff8f6b', '#a86be0'),
  t('mar', 'Mar', '#9af2e2', '#5cb8ff', '#7b62ee', '#9af2e2', '#ffb86b'),
  t('mata', 'Mata', '#dcec8f', '#62cc82', '#b0653c', '#c9e88f', '#e8935a'),
  t('sorvete', 'Sorvete', '#fff0b8', '#74dcd6', '#e0609a', '#a5ece4', '#f780b2'),
];

/** Tons tirados do papel de parede, calculados no Android. Sem cor para ler (ou fora do app), a opção não aparece. */
export function wallpaper(): Theme | null {
  const c = String(native()?.papel?.() ?? '').split(',');
  return c.length === 5 ? t('papel', 'Papel de parede', c[0], c[1], c[2], c[3], c[4]) : null;
}
/** Cor das linhas: no Original, o verde do dinheiro que cresce; nos outros, a do tema. */
export const linha = (c: Theme) => (c.id ? c.main : '#3ddb8c');
export const savedTheme = () => localStorage.getItem('tema') ?? '';
/** Aplica na tela. O tema do papel de parede que ficou sem cor volta ao original até ela aparecer de novo. */
export function paintTheme(id: string) {
  const c = (id === 'papel' ? wallpaper() : THEMES.find(x => x.id === id)) ?? THEMES[0], s = document.documentElement.style;
  const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(' ');
  for (const [k, v] of Object.entries({ '--prot': c.prot, '--carb': c.carb, '--fat': c.fat, '--chart': c.main, '--chart-rgb': rgb(c.main), '--linha': linha(c), '--linha-rgb': rgb(linha(c)), '--warn': c.warn })) s.setProperty(k, v);
}
export function pickTheme(id: string) {
  localStorage.setItem('tema', id);
  paintTheme(id);
  const c = THEMES.find(x => x.id === id);
  native()?.tema?.(id === 'papel' ? 'papel' : c && id ? [c.prot, c.carb, c.fat, c.main, c.warn].join() : '');
}
