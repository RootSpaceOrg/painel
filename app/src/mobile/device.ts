// No celular não há Tauri: os poucos comandos que a Academia usa são atendidos aqui.
const num = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const r1 = (x: number) => Math.round(x * 10) / 10;

const commands: Record<string, (a: any) => unknown> = {
  kv_get: ({ key }) => localStorage.getItem(key),
  kv_set: ({ key, value }) => localStorage.setItem(key, value),
  kv_prefix: ({ prefix }) => Object.keys(localStorage).filter(k => k.startsWith(prefix)).sort().map(k => [k, localStorage.getItem(k)]),
  // Open Food Facts, igual ao src-tauri/src/food.rs
  food_search: async ({ query }) => {
    const q = new URLSearchParams({ search_terms: query, search_simple: '1', action: 'process', json: '1', page_size: '25', fields: 'product_name,product_name_pt,brands,nutriments' });
    const res = await (await fetch(`https://br.openfoodfacts.org/cgi/search.pl?${q}`)).json();
    return (res.products ?? []).flatMap((p: any) => {
      const n = p.nutriments ?? {}, name = (p.product_name_pt || p.product_name || '').trim();
      const kcal = n['energy-kcal_100g'] ?? (n['energy_100g'] !== undefined ? num(n['energy_100g']) / 4.184 : undefined);
      if (kcal === undefined || !name) return [];
      return [{ name, brand: (p.brands ?? '').split(',')[0].trim(), kcal: Math.round(num(kcal)), p: r1(num(n.proteins_100g)), c: r1(num(n.carbohydrates_100g)), f: r1(num(n.fat_100g)) }];
    });
  },
};
export async function invoke<T>(cmd: string, args: unknown = {}): Promise<T> {
  if (!commands[cmd]) throw new Error(`sem ${cmd} no celular`);
  return (await commands[cmd](args)) as T;
}
