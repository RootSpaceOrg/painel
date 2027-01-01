// node scripts/fit.check.ts — contas da Academia (painel, app e conector usam as mesmas)
import assert from 'node:assert';
import { baseTargets, configFor, dayTargets, daysOf, dayWeights, defaultConfig, deltas, fromLegacy, itemFor, monday, realMaintenance, refWeight, shiftDay, weekPlan, weekRow, weekSummary, weekWeights, weekday, weightScale, type Db } from '../src/lib/fit.ts';

const N = null;
// semana de segunda a domingo (2027-01-01 é sexta)
assert.equal(monday('2027-01-01'), '2026-12-28');
assert.equal(monday('2026-12-28'), '2026-12-28');
assert.equal(monday('2027-01-03'), '2026-12-28');
assert.equal(weekday('2027-01-01'), 4);

// metas: manual vence; o que ficar em branco sai do resto das calorias
const cfg = { ...defaultConfig(), kcal: 2000, protein: 150, fat: 60 };
assert.deepEqual([baseTargets(cfg, 80).c, baseTargets(cfg, 80).kcal], [215, 2000]);
assert.equal(baseTargets({ ...defaultConfig(), deficit: 20 }, 80).kcal, 2110);
assert.equal(baseTargets({ ...cfg, fat: N, carbs: 200 }, 80).f, 67);
assert.equal(baseTargets({ ...cfg, kcal: N, carbs: 200 }, 80).kcal, 150 * 4 + 200 * 4 + 60 * 9);

// distribuição: +600 na sexta sai dos outros seis, e a soma é sempre zero
assert.deepEqual(deltas([N, N, N, N, 600, N, N]), [-100, -100, -100, -100, 600, -100, -100]);
for (const e of [[N, N, N, N, 500, N, N], [N, 100, N, N, 433, 250, N], [100, 0, 0, 0, 500, 0, 0], [N, N, N, N, N, N, N]])
  assert.equal(deltas(e).reduce((a, b) => a + b, 0), 0);
assert.equal(deltas([N, N, N, N, 500, N, N])[4], 500); // o dia pedido fica exato

const meal = (kcal: number) => ({ name: 'x', at: 1, items: [{ name: 'x', grams: 1, kcal, p: 100, c: 0, f: 0 }] });
const db: Db = { 'config#2026-12-21': { ...cfg, extras: [N, N, N, N, 600, N, N] } };
let plan = weekPlan(db, {}, '2026-12-28');
assert.equal(plan.kcal, 14000);
assert.deepEqual([plan.days[4].kcal, plan.days[0].kcal, plan.days[4].p, plan.days[0].p], [2600, 1900, 150, 150]);
assert.ok(plan.days[4].f > 60 && plan.days[4].c > 215);
assert.ok(Math.abs(plan.days[4].p * 4 + plan.days[4].c * 4 + plan.days[4].f * 9 - 2600) < 15);
// exceção de uma semana não muda as outras
db['semana#2026-12-28'] = { extras: [N, N, N, N, N, 900, N] };
assert.deepEqual([dayTargets(db, {}, '2027-01-01').kcal, dayTargets(db, {}, '2027-01-02').kcal, dayTargets(db, {}, '2027-01-08').kcal], [1850, 2900, 2600]);
delete db['semana#2026-12-28'];
// mudar a meta não reescreve as semanas passadas
db['config#2027-01-04'] = { ...cfg, kcal: 1800 };
assert.deepEqual([configFor(db, '2026-12-28').kcal, configFor(db, '2027-02-01').kcal, configFor(db, '2026-01-05').kcal], [2000, 1800, 2000]);

// saldo: segunda +300, terça sem registro (fora da conta), quarta −100; hoje é quinta
db['refeicao#2026-12-28#a'] = meal(2200); db['refeicao#2026-12-30#b'] = meal(1800); db['refeicao#2026-12-31#c'] = meal(500);
let s = weekSummary(db, daysOf(db), '2026-12-28', '2026-12-31');
assert.deepEqual([s.balance, s.ahead, s.adjust, s.missing, s.eaten], [200, 4, -50, 1, 4500]);

// peso: média por semana e evolução; semana sem pesagem não quebra a comparação
for (const [d, kg] of Object.entries({ '2026-12-07': 90, '2026-12-13': 89, '2026-12-14': 89, '2026-12-28': 88.2, '2026-12-29': 88 })) db[`peso#${d}`] = { kg };
const days = daysOf(db);
assert.deepEqual(weekWeights(days).map(w => [w.mon, w.avg, w.n, w.delta]), [['2026-12-07', 89.5, 2, N], ['2026-12-14', 89, 1, -0.5], ['2026-12-28', 88.1, 2, -0.9]]);
// peso dia a dia: só dia com pesagem, no período até a última, e a diferença vale mesmo contra uma pesagem de fora dele
assert.deepEqual(dayWeights(days, '2026-12-31', 30).map(w => [w.date, w.kg, w.delta]), [['2026-12-07', 90, N], ['2026-12-13', 89, -1], ['2026-12-14', 89, 0], ['2026-12-28', 88.2, -0.8], ['2026-12-29', 88, -0.2]]);
assert.deepEqual(dayWeights(days, '2026-12-31', 2).map(w => [w.date, w.delta]), [['2026-12-28', -0.8], ['2026-12-29', -0.2]]);
assert.equal(dayWeights(days, '2026-12-13', 30).length, 2);
assert.deepEqual(dayWeights(days, '2026-12-28', 7).map(w => w.date), ['2026-12-14', '2026-12-28']); // pesagens espaçadas: ao menos duas, para ter linha
assert.deepEqual(dayWeights({}, '2026-12-31', 30), []);
// semanas em barras: seguidas, e a que ficou sem pesagem vem vazia
assert.deepEqual(weekRow(days, 7).map(k => [k.mon, k.w?.avg ?? N]), [['2026-12-07', 89.5], ['2026-12-14', 89], ['2026-12-21', N], ['2026-12-28', 88.1]]);
assert.deepEqual([weekRow(days, 2).length, weekRow({}, 7).length], [2, 0]);
// escala: tudo cabe, 100 g aparecem, e um valor só não quebra
for (const kgs of [[80], [80, 80.1], [80, 86, 92.5]]) {
  const s = weightScale(kgs);
  for (const v of kgs) assert.ok(s.y(v) > 0 && s.y(v) < 100);
  assert.ok(s.ticks.length >= 2 && s.ticks.length <= 7 && s.ticks.every(t => t.y >= -1e-6 && t.y <= 100 + 1e-6));
}
assert.ok(weightScale([80, 80.1]).y(80) - weightScale([80, 80.1]).y(80.1) > 7);
// a referência é a semana fechada: pesar hoje não mexe na meta desta semana
assert.equal(refWeight(days, '2026-12-28', cfg), 89);
assert.equal(refWeight({}, '2026-12-28', { ...cfg, startWeight: 91 }), 91);

// gasto real: comendo 2000 e perdendo 0,5 kg por semana → 2550
const m: Db = {};
for (let i = 0; i < 21; i++) { const d = shiftDay('2026-12-07', i); m[`refeicao#${d}#a`] = meal(2000); m[`peso#${d}`] = { kg: 90 - 0.5 * Math.floor(i / 7) }; }
assert.deepEqual(realMaintenance(daysOf(m), '2026-12-30'), { kcal: 2550, weeks: 3 });
assert.equal(realMaintenance(days, '2026-12-30'), N);

// modelo antigo entra inteiro
const ovo = { id: 'taco-Ovo cozido', name: 'Ovo cozido', kcal: 146, p: 13.3, c: 0.6, f: 9.5, source: '', portion: { name: 'ovo', grams: 50 } };
const old = fromLegacy({ profile: { goal: 'cut', adjust: 7, weight: 80 }, foods: [ovo], templates: [{ id: 't1', name: 'Café', items: [{ foodId: ovo.id, grams: 100 }] }],
  days: { '2026-12-01': { weight: 80.5, meals: [{ id: 'q', name: 'Café', items: [itemFor(ovo, 100)] }] } } }, '2026-12-28');
assert.deepEqual(Object.keys(old).sort(), ['alimento#taco-ovo-cozido', 'config#2026-12-28', 'peso#2026-12-01', 'pronta#t1', 'refeicao#2026-12-01#q']);
assert.equal(old['config#2026-12-28'].deficit, 7);
assert.equal(old['pronta#t1'].items[0].kcal, 146);
console.log('fit ok');
