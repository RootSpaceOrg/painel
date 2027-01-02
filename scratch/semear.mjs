// dieta inventada no servidor local
const A = 'http://localhost:8787', j = async (p, b, t) => (await fetch(A + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(t && { authorization: `Bearer ${t}` }) }, body: JSON.stringify(b) })).json();
const { token } = await j('/api/entrar', { frase: 'teste' }), day = n => new Date(Date.now() - n * 864e5).toLocaleDateString('sv-SE'), ops = [];
for (let i = 0; i < 40; i++) if (i % 6 !== 4) ops.push({ sk: 'peso#' + day(i), data: { kg: Math.round((80.6 + i * 0.06 + Math.sin(i * 2.3) * 0.3) * 10) / 10 } });
[1650, 2500, 2310, 1980, 2700, 2400, 2100, 2250].forEach((k, i) => ops.push({ sk: `refeicao#${day(i)}#a${i}`, data: { name: 'Almoço', at: 1, items: [{ name: 'Inventado', grams: 100, kcal: k, p: k * .27 / 4, c: k * .43 / 4, f: k * .3 / 9 }] } }));
console.log('semeado', (await j('/api/mudancas', { ops, desde: 0 }, token)).rev);
