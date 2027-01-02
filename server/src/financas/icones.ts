// O ícone pequeno ao lado de cada transação. Nenhuma marca é desenhada aqui: o servidor baixa uma vez o ícone que a própria loja publica no site dela e guarda.
// Nenhum serviço de ícones fica sabendo onde a pessoa compra. O endereço vem só desta lista ou de quem usa o painel, nunca do texto do extrato.
import { createHash } from 'node:crypto';
import { request } from 'node:https';
import { lookup } from 'node:dns';
import { BlockList, isIP } from 'node:net';
import { cleanId } from '../../../app/src/lib/fit.ts';
import { str, Invalid } from '../validate.ts';
import type { FinDb, FinStore } from './banco.ts';
import { contem, loja } from './categorias.ts';
import { mudar, type Por } from './mudar.ts';

/** Lojas e serviços comuns no Brasil: nome, site oficial e como costumam aparecer na fatura (texto já limpo por cleanId, muitas vezes cortado). */
const MARCAS: [string, string, RegExp][] = [
  ['99', '99app.com', /^99-?(app|pop|tec|food|taxi)|\b99app/], ['airbnb', 'airbnb.com.br', /airbnb/], ['aliexpress', 'aliexpress.com', /aliexpress/], ['alura', 'alura.com.br', /\balura/],
  ['amazon-prime', 'primevideo.com', /prime-?video|amazon-?prime/], ['amazon', 'amazon.com.br', /amazon|amzn/], ['americanas', 'americanas.com.br', /americanas/], ['apple', 'apple.com', /apple-?com|itunes/],
  ['azul', 'voeazul.com.br', /azul-linhas/], ['booking', 'booking.com', /booking/], ['burger-king', 'burgerking.com.br', /burger-?king/], ['canva', 'canva.com', /\bcanva\b/], ['carrefour', 'carrefour.com.br', /carrefour/],
  ['casas-bahia', 'casasbahia.com.br', /casas-?bahia/], ['cinemark', 'cinemark.com.br', /cinemark/], ['claro', 'claro.com.br', /^claro$|\bclaro-(sa|movel|flex|net|celular)\b/], ['cobasi', 'cobasi.com.br', /cobasi/], ['crunchyroll', 'crunchyroll.com', /crunchyr/],
  ['decathlon', 'decathlon.com.br', /decathlon/], ['decolar', 'decolar.com', /decolar/], ['deezer', 'deezer.com', /deezer/], ['discord', 'discord.com', /\bdiscord\b/], ['disney', 'disneyplus.com', /disney-?plus|disneyp/],
  ['drogasil', 'drogasil.com.br', /drogasil/], ['droga-raia', 'drogaraia.com.br', /droga-?raia/], ['epic-games', 'epicgames.com', /epic-?games|\bepc-epic/], ['figma', 'figma.com', /\bfigma\b/], ['github', 'github.com', /\bgithub\b/],
  ['globoplay', 'globoplay.globo.com', /globoplay/], ['gol', 'voegol.com.br', /gol-linhas|voegol/], ['google', 'google.com', /\bgoogle\b/], ['hotmart', 'hotmart.com', /hotmart/], ['ifood', 'ifood.com.br', /ifood|\bifd\b/],
  ['ingresso', 'ingresso.com', /\bingresso-?com\b/], ['kabum', 'kabum.com.br', /kabum/], ['latam', 'latamairlines.com', /\blatam\b/], ['leroy-merlin', 'leroymerlin.com.br', /leroy/], ['magalu', 'magazineluiza.com.br', /magalu|magazine-?luiza/],
  ['mcdonalds', 'mcdonalds.com.br', /mc-?donald|arcos-dourados/], ['mercado-pago', 'mercadopago.com.br', /mercado-?pago/], ['mercado-livre', 'mercadolivre.com.br', /mercado-?l(iv|\b)|mercadoliv|mercadol\b/], ['microsoft', 'microsoft.com', /\bmicrosoft\b/],
  ['netflix', 'netflix.com', /netflix/], ['nintendo', 'nintendo.com', /nintendo/], ['notion', 'notion.com', /\bnotion\b/], ['openai', 'openai.com', /openai|chatgpt/], ['outback', 'outback.com.br', /outback/], ['pague-menos', 'paguemenos.com.br', /pague-?menos/],
  ['petz', 'petz.com.br', /\bpetz\b/], ['playstation', 'playstation.com', /playstation/], ['rappi', 'rappi.com.br', /\brappi/], ['renner', 'lojasrenner.com.br', /\brenner\b/], ['riachuelo', 'riachuelo.com.br', /riachuelo/],
  ['sem-parar', 'semparar.com.br', /sem-?parar/], ['shein', 'shein.com', /\bshein\b/], ['shopee', 'shopee.com.br', /shopee/], ['smart-fit', 'smartfit.com.br', /smart-?fit/], ['spotify', 'spotify.com', /spotify/], ['steam', 'steampowered.com', /\bsteam/],
  ['sympla', 'sympla.com.br', /sympla/], ['temu', 'temu.com', /\btemu\b/], ['tim', 'tim.com.br', /^tim-(sa|celular|brasil)|\btim-sa\b/], ['twitch', 'twitch.tv', /twitch/], ['uber', 'uber.com', /^uber|\buber-?(trip|eats|br)/], ['udemy', 'udemy.com', /udemy/],
  ['vivo', 'vivo.com.br', /^vivo$|\bvivo-(sp|movel|fibra|easy|celular|controle)\b|telefonica-brasil/], ['wellhub', 'wellhub.com', /wellhub|gympass/], ['xbox', 'xbox.com', /\bxbox\b/], ['youtube', 'youtube.com', /youtube/], ['zara', 'zara.com', /\bzara\b/],
];
/** Empresas e fundos mais negociados na B3: as quatro letras do código e o site oficial da empresa ou da gestora. Serve para qualquer carteira. */
const PAPEIS: Record<string, string> = {
  ABEV: 'ri.ambev.com.br', ALOS: 'allos.co', ALUP: 'alupar.com.br', ASAI: 'assai.com.br', AURE: 'aurenenergia.com.br', AZZA: 'azzas2154.com.br', B3SA: 'b3.com.br', BBAS: 'bb.com.br', BBDC: 'bradescori.com.br', BBSE: 'bb.com.br', BEEF: 'minervafoods.com', BPAC: 'btgpactual.com', BRSR: 'ri.banrisul.com.br',
  CMIG: 'cemig.com.br', CPFE: 'cpfl.com.br', CPLE: 'copel.com', CSAN: 'cosan.com.br', CSMG: 'ri.copasa.com.br', CSNA: 'csn.com.br', CXSE: 'ri.caixaseguridade.com.br', CYRE: 'cyrela.com.br', DIRR: 'direcional.com.br', EGIE: 'engie.com', EMBR: 'embraer.com', EMBJ: 'embraer.com', ENEV: 'eneva.com.br', ENGI: 'energisa.com.br', EQTL: 'ri.equatorialenergia.com.br', EZTC: 'eztec.com.br',
  FLRY: 'fleury.com.br', GGBR: 'ri.gerdau.com', GMAT: 'grupomateus.com.br', GOAU: 'ri.gerdau.com', HAPV: 'hapvida.com.br', HYPE: 'ri.hypera.com.br', IGTI: 'ri.iguatemi.com.br', ISAE: 'isaenergiabrasil.com.br', ITSA: 'itausa.com.br', ITUB: 'itau.com.br', KLBN: 'klabin.com.br', LREN: 'lojasrenner.com.br', MDIA: 'mdiasbranco.com.br', MGLU: 'magazineluiza.com.br', MRVE: 'mrv.com.br', MULT: 'multiplan.com.br',
  NATU: 'natura.com.br', NTCO: 'natura.com.br', ODPV: 'ri.odontoprev.com.br', PETR: 'petrobras.com.br', PRIO: 'ri.prio3.com.br', PSSA: 'portoseguro.com.br', RADL: 'rdsaude.com.br', RAIL: 'rumolog.com', RAIZ: 'raizen.com.br', RDOR: 'rededorsaoluiz.com.br', RENT: 'ri.localiza.com', SANB: 'santander.com.br', SAPR: 'sanepar.com.br', SBSP: 'sabesp.com.br', SLCE: 'slcagricola.com.br', SUZB: 'suzano.com.br',
  TAEE: 'ri.taesa.com.br', TIMS: 'tim.com.br', TOTS: 'totvs.com', TUPY: 'tupy.com.br', UGPA: 'ultra.com.br', USIM: 'usiminas.com', VALE: 'vale.com', VBBR: 'vibraenergia.com.br', WEGE: 'weg.net', YDUQ: 'yduqs.com.br',
  // fundos e ETFs: a gestora
  BTLG: 'btgpactual.com', BTHF: 'btgpactual.com', CPTS: 'capitaniainvestimentos.com.br', GARE: 'guardian-asset.com', GGRC: 'zagroscapital.com.br', HGBS: 'hedgeinvest.com.br', HGLG: 'patria.com', HGRU: 'patria.com', HGRE: 'patria.com', HGCR: 'patria.com', KNCR: 'kinea.com.br', KNIP: 'kinea.com.br', KNRI: 'kinea.com.br', LVBI: 'patria.com', MXRF: 'xpasset.com.br', PVBI: 'patria.com', RBRR: 'rbrasset.com.br',
  TRXF: 'trx.com.br', VILG: 'vincipartners.com', VISC: 'vincipartners.com', XPLG: 'xpasset.com.br', XPML: 'xpasset.com.br', BOVA: 'blackrock.com', IVVB: 'blackrock.com', SMAL: 'blackrock.com', HASH: 'hashdex.com', NASD: 'xpasset.com.br', BOVV: 'itauassetmanagement.com.br', DIVO: 'itauassetmanagement.com.br',
};
/** Quem emitiu o CDB, a LCI ou a LCA, pelo nome que o banco escreve. */
const EMISSORES: [string, string, RegExp][] = [
  ['itau', 'itau.com.br', /\bitau\b/], ['bradesco', 'bradescori.com.br', /bradesco/], ['santander', 'santander.com.br', /santander/], ['bb', 'bb.com.br', /banco-do-brasil/], ['btg', 'btgpactual.com', /\bbtg\b/], ['nubank', 'nubank.com.br', /\bnu-(financeira|pagamentos)|nubank/],
  ['inter', 'inter.co', /banco-inter\b/], ['c6', 'c6bank.com.br', /\bc6\b/], ['safra', 'safra.com.br', /\bsafra\b/], ['daycoval', 'daycoval.com.br', /daycoval/], ['abc', 'ri.abcbrasil.com.br', /\babc-brasil/], ['sofisa', 'sofisadireto.com.br', /sofisa/],
];
const SITE = new Map([...MARCAS.map(([id, site]) => [id, site] as const), ...Object.entries(PAPEIS).map(([p, site]) => [`b3-${p.toLowerCase()}`, site] as const), ...EMISSORES.map(([id, site]) => [`b3-banco-${id}`, site] as const), ['b3-tesouro', 'tesourodireto.com.br'] as const]);
const PAPEL = /^([a-z]{4})\d{1,2}$/;
/** Ícone de um investimento: o da empresa, da gestora ou de quem emitiu. Sem um conhecido, a tela mostra o do tipo. */
export function iconeDoAtivo(a: { codigo?: string | null; tipo?: string; nome?: string; emissor?: string | null }, meus: string[]): string | null {
  const p = PAPEL.exec((a.codigo ?? '').toLowerCase())?.[1], id = p && `b3-${p}`;
  if (id) return SITE.has(id) || meus.includes(id) ? id : null;
  if (a.tipo === 'tesouro') return 'b3-tesouro';
  const quem = cleanId(`${a.emissor ?? ''} ${a.nome ?? ''}`), banco = a.tipo === 'cdb' || a.tipo === 'lci' ? EMISSORES.find(([, , r]) => r.test(quem))?.[0] : undefined;
  return banco ? `b3-banco-${banco}` : null;
}
/** O código da B3 dentro de um provento do extrato. */
const pagou = (desc: string) => /^(?:(?:entrada|saida) )?cor \w+.* ([a-z]{4}\d{1,2})$/.exec(desc.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim())?.[1];

/** Lojas que alguém cadastrou: valem antes da lista, e a mais específica primeiro. */
export const proprios = (db: FinDb): string[] => Object.keys(db).filter(k => k.startsWith('icone#') && db[k].loja).map(k => k.slice(6)).sort((a, b) => b.length - a.length);
/** Ícone que este texto do banco pede, já baixado ou não. */
export function iconeDe(texto: string, meus: string[]): string | null {
  const chave = loja(texto), limpo = cleanId(texto);
  return meus.find(id => contem(chave, id)) ?? MARCAS.find(([, , r]) => r.test(limpo))?.[0] ?? null;
}
export const prontos = (db: FinDb): Record<string, string> => Object.fromEntries(Object.keys(db).filter(k => k.startsWith('icone#') && db[k].v).map(k => [k.slice(6), db[k].v]));

// ---------- baixar ----------
const fechado = new BlockList(); // endereços que não são da internet pública
for (const [ip, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]] as const) fechado.addSubnet(ip, n, 'ipv4');
export const publico = (ip: string) => { // IPv6: só a faixa pública, e fora os que embrulham um IPv4 (6to4, Teredo)
  if (isIP(ip) === 4) return !fechado.check(ip, 'ipv4');
  return /^[23][0-9a-f]{3}:/i.test(ip) && !/^(2002:|2001:0{0,3}:)/i.test(ip);
};
export const dominio = (v: unknown): string => {
  const s = str(v, 'site', 100).toLowerCase().replace(/^https:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
  if (!/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(s)) throw new Invalid('site: mande só o endereço oficial, como loja.com.br.');
  return s;
};
const MAX = 49_152, HTML = 400_000;
interface Resposta { url: URL; corpo: Buffer }
/** Um pedido https, sem cookie nem identificação, para um endereço público. O endereço é conferido na hora da conexão. */
function pede(url: URL, max: number, corta: boolean, sinal: AbortSignal): Promise<{ status: number; para?: string; corpo: Buffer }> {
  return new Promise((ok, erro) => {
    const req = request(url, {
      signal: sinal, headers: { 'user-agent': 'Mozilla/5.0 (compatible; icone)', accept: '*/*', 'accept-encoding': 'identity' },
      lookup: (host, opts, cb) => lookup(host, { ...opts, all: true }, (e, todos) => {
        if (e) return cb(e, '', 4);
        const bons = todos.filter(a => publico(a.address));
        if (!bons.length || bons.length < todos.length) return cb(new Error('endereço fora da internet pública'), '', 4);
        return opts.all ? (cb as any)(null, bons) : cb(null, bons[0].address, bons[0].family);
      }),
    }, res => {
      const partes: Buffer[] = []; let n = 0;
      const fim = () => ok({ status: res.statusCode ?? 0, para: res.headers.location, corpo: Buffer.concat(partes) });
      res.on('data', (b: Buffer) => { n += b.length; if (n > max) { if (corta) fim(); else erro(new Error('grande demais')); res.destroy(); } else partes.push(b); });
      res.on('end', fim); res.on('error', erro);
    });
    req.on('error', erro); req.end();
  });
}
const daqui = (u: URL) => u.protocol === 'https:' && !u.port && !u.username && !isIP(u.hostname.replace(/[[\]]/g, '')) && u.hostname.includes('.');
async function segue(url: URL, max: number, corta: boolean, pode: (u: URL) => boolean, sinal: AbortSignal, um = pede): Promise<Resposta> {
  for (let i = 0; i < 4; i++) {
    if (!daqui(url) || !pode(url)) throw new Error('endereço não permitido');
    const r = await um(url, max, corta, sinal);
    if (r.status >= 300 && r.status < 400 && r.para) { url = new URL(r.para, url); continue; }
    if (r.status !== 200) throw new Error(`resposta ${r.status}`);
    return { url, corpo: r.corpo };
  }
  throw new Error('voltas demais');
}
/** O tipo sai dos primeiros bytes, não do que o site diz. SVG fica de fora: é texto com poder demais. */
export function tipoDeImagem(b: Buffer): string | null {
  const h = b.subarray(0, 12).toString('latin1');
  return b.length < 60 ? null : h.startsWith('\x89PNG\r\n') ? 'image/png' : h.startsWith('\xff\xd8\xff') ? 'image/jpeg' : h.startsWith('GIF8') ? 'image/gif' : h.startsWith('RIFF') && h.endsWith('WEBP') ? 'image/webp' : h.startsWith('\0\0\x01\0') ? 'image/x-icon' : null;
}
const attr = (t: string, n: string) => { const m = new RegExp(`\\b${n}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(t); return (m?.[2] ?? m?.[3] ?? m?.[4] ?? '').replace(/&amp;/g, '&'); };
const nota = (lado: number) => (lado >= 40 && lado <= 100 ? 0 : lado > 100 && lado <= 200 ? 1 : lado >= 32 ? 2 : lado ? (lado > 200 ? 4 : 5) : 3);
/** Os ícones que a página anuncia, do tamanho mais útil para o menos. */
export function candidatos(html: string, base: URL): URL[] {
  const xs: { u: URL; nota: number }[] = [];
  for (const [t] of html.matchAll(/<link\b[^>]{0,2000}>/gi)) {
    const rel = attr(t, 'rel').toLowerCase(), href = attr(t, 'href');
    if (!/(^|\s)(shortcut|icon|apple-touch-icon(-precomposed)?)(\s|$)/.test(rel) || !href || /^data:|\.svg(\?|$)/i.test(href) || /svg/i.test(attr(t, 'type'))) continue;
    const lado = parseInt(attr(t, 'sizes'), 10) || (rel.includes('apple') ? 180 : 0);
    try { xs.push({ u: new URL(href, base), nota: nota(lado) }); } catch { /* endereço torto na página */ }
  }
  return [...new Map([...xs.sort((a, b) => a.nota - b.nota).map(x => x.u), new URL('/favicon.ico', base)].map(u => [u.href, u])).values()].slice(0, 5);
}
/** Há site que só anuncia o ícone no arquivo de instalação do app (manifest). */
export function doManifesto(texto: string, base: URL): URL[] {
  try {
    const xs = JSON.parse(texto).icons as { src?: unknown; sizes?: unknown }[];
    return xs.filter(x => typeof x.src === 'string' && !/^data:|\.svg(\?|$)/i.test(x.src)).map(x => ({ u: new URL(x.src as string, base), nota: nota(parseInt(String(x.sizes ?? ''), 10) || 0) })).sort((a, b) => a.nota - b.nota).slice(0, 3).map(x => x.u);
  } catch { return []; }
}
export interface Icone { tipo: string; b64: string }
export async function baixar(site: string, um = pede): Promise<Icone> {
  const sinal = AbortSignal.timeout(7000), casa = (u: URL) => u.hostname === site || u.hostname.endsWith(`.${site}`);
  const pagina = await segue(new URL(`https://${site}/`), HTML, true, casa, sinal, um).catch(() => segue(new URL(`https://www.${site}/`), HTML, true, casa, sinal, um)).catch(() => null);
  const tenta = async (us: URL[]) => { for (const u of us) {
    const r = await segue(u, MAX, false, () => true, sinal, um).catch(() => null), tipo = r && tipoDeImagem(r.corpo);
    if (r && tipo) return { tipo, b64: r.corpo.toString('base64') };
  } };
  const html = pagina?.corpo.toString('utf8') ?? '', achei = await tenta(pagina ? candidatos(html, pagina.url) : [new URL(`https://${site}/favicon.ico`), new URL(`https://www.${site}/favicon.ico`)]);
  if (achei) return achei;
  const href = pagina && attr(html.match(/<link\b[^>]{0,500}\brel\s*=\s*["']?manifest\b[^>]{0,500}>/i)?.[0] ?? '', 'href');
  const man = href ? await (async () => segue(new URL(href, pagina.url), 100_000, false, casa, sinal, um))().catch(() => null) : null;
  const dele = man && await tenta(doManifesto(man.corpo.toString('utf8'), man.url));
  if (dele) return dele;
  throw new Error('sem ícone');
}

// ---------- guardar ----------
const MES = 30 * 864e5, LIMITE = 80; // todos juntos cabem em uma resposta
const versao = (i: Icone) => createHash('sha256').update(i.b64).digest('hex').slice(0, 10);
/** As lojas da lista que já apareceram no extrato e ainda não têm ícone. Poucas por vez; a que falhou espera um mês. */
export async function completar(store: FinStore, agora = Date.now(), baixa: (site: string) => Promise<Icone> = baixar): Promise<number> {
  const db = await store.all(), meus = proprios(db), vistas = new Map<string, number>();
  if (Object.keys(prontos(db)).length >= LIMITE) return 0;
  for (const k in db) if (k.startsWith('mov#') && !db[k].fisica) { const id = iconeDe(`${db[k].desc} ${db[k].nome ?? ''}`, meus); if (id) vistas.set(id, (vistas.get(id) ?? 0) + 1); }
  for (const k in db) if (k.startsWith('inv#') && !db[`marca#i:${k.slice(4)}`]?.oculta) { const a = { ...db[k], ...db[`marca#i:${k.slice(4)}`] }, id = iconeDoAtivo(a, meus); if (id && a.saldo > 0) vistas.set(id, 1000 + (vistas.get(id) ?? 0)); } // a carteira inteira aparece de uma vez: vem antes
  for (const k in db) if (k.startsWith('mov#') && db[k].valor > 0) { const p = pagou(db[k].desc ?? ''), id = p ? iconeDoAtivo({ codigo: p }, meus) : null; if (id) vistas.set(id, (vistas.get(id) ?? 0) + 1); }
  const faltam = [...vistas].filter(([id]) => { const r = db[`icone#${id}`]; return !r?.v && !(r?.tentou && agora - Date.parse(r.tentou) < MES); }).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const feitos = await Promise.all(faltam.map(async ([id]) => {
    const r = db[`icone#${id}`] ?? {}, site = r.site ?? SITE.get(id), i = site ? await baixa(site).catch(() => null) : null;
    if (i) await store.poeIcone(id, i);
    return { sk: `icone#${id}`, data: { ...r, site, tentou: new Date(agora).toISOString(), ...(i ? { v: versao(i) } : {}) } };
  }));
  if (feitos.length) await store.write(feitos);
  return feitos.filter(f => (f.data as any).v).length;
}
/** Alguém disse qual é o site oficial de uma loja. null tira o ícone. */
export async function salvarIcone(store: FinStore, por: Por, a: any, baixa: (site: string) => Promise<Icone> = baixar) {
  const nome = str(a.loja, 'loja', 60), texto = cleanId(nome), papel = PAPEL.exec(texto)?.[1], marca = papel ? [`b3-${papel}`].find(id => SITE.has(id)) : MARCAS.find(([id, , r]) => id === texto || r.test(texto))?.[0], id = marca ?? (papel ? `b3-${papel}` : texto);
  if (texto.length < 3) throw new Invalid('loja: use pelo menos 3 letras.');
  if (a.site === null) return mudar(store, por, 'tirou um ícone', o => { const r = o.v(`icone#${id}`); if (!r) throw new Invalid('Essa loja não tem ícone.'); o.poe(`icone#${id}`, marca ? { tentou: '9999-01-01T00:00:00.000Z' } : null); return { id }; });
  const site = dominio(a.site), i = await baixa(site).catch(() => { throw new Invalid('Não consegui um ícone nesse site. Fica o da categoria.'); });
  if (!(await store.all())[`icone#${id}`]?.v && Object.keys(prontos(await store.all())).length >= LIMITE) throw new Invalid(`Já há ${LIMITE} ícones. Tire um antes.`);
  await store.poeIcone(id, i);
  return mudar(store, por, 'guardou um ícone', o => { o.poe(`icone#${id}`, { site, v: versao(i), tentou: new Date().toISOString(), ...(marca ? {} : { loja: nome }) }); return { id }; });
}
/** Lojas que se repetem e ainda mostram só o ícone da categoria. */
export function semIcone(db: FinDb) {
  const meus = proprios(db), ok = prontos(db), t = new Map<string, number>();
  for (const k in db) if (k.startsWith('mov#') && db[k].valor < 0 && !db[k].quem && !(db[k].parc > 1)) { const c = loja(db[k].desc), id = iconeDe(`${db[k].desc} ${db[k].nome ?? ''}`, meus); if (!id || !ok[id]) t.set(c, (t.get(c) ?? 0) + 1); }
  return [...t].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([loja, vezes]) => ({ loja, vezes }));
}
