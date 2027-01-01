// Finanças inventadas, para ver as telas e testar sem dado de ninguém. Os nomes, lojas e valores não são reais.
import { shiftDay } from '../../../app/src/lib/fit.ts';
import type { FinDb } from './banco.ts';

export function exemplo(hoje: string): FinDb {
  const db: FinDb = {
    'conta#cc': { tipo: 'conta', nome: 'Conta corrente', saldo: 4280.55 },
    'conta#visa': { tipo: 'cartao', nome: 'Visa Platinum', final: '1111', limite: 9000, livre: 5200 },
    'conta#master': { tipo: 'cartao', nome: 'Mastercard Gold', final: '2222', limite: 6000, livre: 4900 },
    'marca#t:jantar': { quem: 'João Exemplo', parte: 92.5, por: { quem: 'pessoa', parte: 'pessoa' } },
    estado: { ultima: `${hoje}T09:10:00.000Z`, tentou: `${hoje}T09:10:00.000Z`, aviso: null, consentimento: null },
  };
  const mes = (n: number) => { let d = `${hoje.slice(0, 7)}-15`; for (let i = 0; i < n; i++) d = `${shiftDay(`${d.slice(0, 7)}-01`, -1).slice(0, 7)}-15`; return d.slice(0, 7); };
  const mov = (id: string, conta: string, data: string, desc: string, valor: number, x: object = {}) => { if (data <= shiftDay(hoje, 40)) db[`mov#${id}`] = { conta, data, desc, valor, ...x }; };
  const lojas: [string, number, string][] = [['SUPERMERCADO MODELO', 312.4, '04'], ['IFOOD *RESTAURANTE TESTE', 58.9, '06'], ['UBER *TRIP', 24.7, '09'], ['POSTO EXEMPLO', 180, '11'], ['NETFLIX.COM', 44.9, '12'], ['DROGARIA FICTICIA', 67.35, '14'], ['SUPERMERCADO MODELO', 198.2, '18'], ['LOJA SEM RAMO LTDA', 129.9, '21']];
  for (let n = 6; n >= 0; n--) {
    const m = mes(n), k = 1 + ((n * 7) % 5) / 20, vence = `${m}-10`;
    mov(`sal${n}`, 'cc', `${m}-05`, 'SALARIO EMPRESA EXEMPLO', 6200, { op: 'FOLHA_PAGAMENTO' });
    mov(`alu${n}`, 'cc', `${m}-06`, 'PIX TRANSF IMOBILIARIA', -1650, { op: 'PIX' });
    mov(`luz${n}`, 'cc', `${m}-08`, 'ENEL ENERGIA', -Math.round(13140 * k) / 100, { op: 'BOLETO' });
    mov(`ren${n}`, 'cc', `${m}-02`, 'REND PAGO APLIC AUT', 11.2 + n);
    lojas.forEach(([d, v, dia], i) => mov(`c${n}-${i}`, i % 3 === 2 ? 'master' : 'visa', `${m}-${dia}`, d, -Math.round(v * k * 100) / 100, { fatura: undefined }));
    mov(`som${n}`, 'visa', `${m}-16`, `LOJA DO SOM 0${7 - n}/10`, -149.9, { parc: 7 - n, total: 10, compra: `${mes(6)}-16` });
    for (const c of ['visa', 'master']) if (n < 6) {
      const ini = shiftDay(`${mes(n + 1)}-03`, 0), fim = `${m}-03`, xs = Object.entries(db).filter(([key, v]) => key.startsWith('mov#') && v.conta === c && v.valor < 0 && v.data > ini && v.data <= fim);
      const total = Math.round(-xs.reduce((a, [, v]) => a + v.valor, 0) * 100) / 100;
      if (fim <= hoje) { db[`fatura#${c}${n}`] = { conta: c, vence, fecha: fim, total, pagos: [] }; xs.forEach(([, v]) => (v.fatura = `${c}${n}`)); }
      if (vence <= hoje) { mov(`pg${c}${n}`, 'cc', vence, 'PAGTO FATURA CARTAO', -total); mov(`rc${c}${n}`, c, vence, 'PAGAMENTO RECEBIDO', total, { op: 'PAGAMENTO_FATURA' }); }
    }
  }
  const d = (n: number) => shiftDay(hoje, -n);
  mov('jantar', 'visa', d(9), 'RESTAURANTE DO PORTO', -185, { mcc: 5812 });
  mov('curso', 'master', d(20), 'PLATAFORMA DE CURSOS', -349, { mcc: 8299 });
  mov('ingresso', 'visa', d(6), 'INGRESSO SHOW TESTE', -240);
  mov('pix-joao', 'cc', d(2), 'PIX RECEBIDO JOAO', 92.5, { op: 'PIX', quem: 'JOAO EXEMPLO', fisica: true });
  mov('pix-ana', 'cc', d(1), 'PIX RECEBIDO ANA', 120, { op: 'PIX', quem: 'ANA INVENTADA', fisica: true });
  db['marca#t:curso'] = { quem: 'Empresa', por: { quem: 'pessoa' } };
  const depois = (n: number) => { let m = hoje.slice(0, 7); for (let i = 0; i < n; i++) m = shiftDay(`${m}-28`, 5).slice(0, 7); return m; };
  db['marca#t:ingresso'] = { quem: 'Ana Inventada', parte: 160, combinado: { 'ana-inventada': [{ mes: depois(1), valor: 80 }, { mes: depois(2), valor: 80 }] }, por: { quem: 'pessoa', parte: 'pessoa', combinado: 'pessoa' } };
  mov('presente', 'visa', d(4), 'PRESENTE DE CASAMENTO TESTE', -450);
  db['marca#t:presente'] = { cat: 'presentes', partes: [{ quem: 'Ana Inventada', f: 1 / 3 }, { quem: 'João Exemplo', f: 1 / 3 }], por: { cat: 'pessoa', partes: 'pessoa' } };
  // ainda vai acontecer: as parcelas que faltam e um Pix agendado
  for (let n = 1, m = hoje.slice(0, 7); n <= 3; n++) {
    m = shiftDay(`${m}-28`, 5).slice(0, 7);
    db[`mov#som+${n}`] = { conta: 'visa', data: `${m}-16`, desc: `LOJA DO SOM ${String(7 + n).padStart(2, '0')}/10`, valor: -149.9, parc: 7 + n, total: 10, compra: `${mes(6)}-16`, pend: true };
    if (n < 3) db[`mov#mala+${n}`] = { conta: 'master', data: `${m}-07`, desc: `MALAS MODELO 0${n + 1}/03`, valor: -210, parc: n + 1, total: 3, compra: d(10), pend: true };
  }
  mov('mala', 'master', d(10), 'MALAS MODELO 01/03', -210.02, { parc: 1, total: 3, compra: d(10) });
  db[`marca#c:master-malas-modelo-3-${d(10)}`] = { partes: [{ quem: 'João Exemplo', f: 0.5 }], por: { partes: 'pessoa' } };
  db['mov#agenda'] = { conta: 'cc', data: shiftDay(hoje, 6), desc: 'PIX AGENDADO CONDOMINIO', valor: -380, op: 'PIX', pend: true };
  const inv: [string, string, string, number, number, object?][] = [['f1', 'FII EXEMPLO LOGISTICA', 'fii', 5230.4, 5600, { codigo: 'EXEM11', qtd: 52 }], ['f2', 'FII EXEMPLO PAPEL', 'fii', 2980, 2900, { codigo: 'PAPL11', qtd: 30 }], ['a1', 'Companhia Modelo ON', 'acao', 3410.75, 2700, { codigo: 'MODL3', qtd: 150 }],
    ['t1', 'Tesouro IPCA+ 2035', 'tesouro', 7820.1, 7000, { vence: '2035-05-15', taxa: '6,2% ao ano IPCA', emissao: '2024-03-10' }], ['l1', 'LCA Banco Fictício', 'lci', 4100, 4000, { vence: '2027-09-20', emissao: '2026-09-20', taxa: '92% CDI', emissor: 'Banco Fictício' }]];
  for (const [id, nome, tipo, saldo, aplicado, x] of inv) db[`inv#${id}`] = { nome, tipo, saldo, aplicado, ...x };
  const total = inv.reduce((a, i) => a + i[3], 0);
  for (let i = 90; i > 0; i -= 2) db[`patr#${d(i)}`] = { total: Math.round(total * (1 - i * 0.0011 + Math.sin(i / 7) * 0.008) * 100) / 100, tipos: {} };
  return JSON.parse(JSON.stringify(db));
}
