// Categoria sem depender da Pluggy (a dela é paga): a marca da pessoa vence, depois a regra da loja, e por fim um palpite pelo nome ou pelo ramo da loja (MCC).
import { cleanId } from '../../../app/src/lib/fit.ts';
import type { Categoria } from '../../../app/src/lib/financas.ts';
import type { FinDb } from './banco.ts';

export const PADRAO: Record<string, string> = {
  mercado: 'Mercado', restaurante: 'Restaurantes', delivery: 'Delivery', transporte: 'Transporte', combustivel: 'Carro e combustível', moradia: 'Moradia',
  contas: 'Contas da casa', saude: 'Saúde e farmácia', academia: 'Academia e esporte', educacao: 'Educação', assinaturas: 'Assinaturas', ferramentas: 'Ferramentas de trabalho',
  lazer: 'Lazer', viagem: 'Viagem', roupas: 'Roupas', compras: 'Compras online', eletronicos: 'Eletrônicos', casa: 'Casa e decoração', pets: 'Pets', presentes: 'Presentes e doações',
  seguros: 'Seguros', impostos: 'Impostos', tarifas: 'Tarifas e juros', pessoas: 'Pix para pessoas', 'outro-cartao': 'Cartão não conectado', outros: 'Outros',
};
export function categorias(db: FinDb): Categoria[] {
  const nomes = new Map<string, { nome: string; propria: boolean }>(Object.entries(PADRAO).map(([id, nome]) => [id, { nome, propria: false }]));
  for (const k in db) if (k.startsWith('cat#')) { if (db[k].apagada) nomes.delete(k.slice(4)); else nomes.set(k.slice(4), { nome: db[k].nome, propria: true }); }
  return [...nomes].map(([id, c]) => ({ id, ...c })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** Nome da loja como chave: sem parcela, número solto nem acento. "UBER *TRIP 1234 02/03" -> "uber-trip".
 *  O cartão corta nomes longos e cola a parcela neles: "ESCOLA MODELOTEST02/06" -> "escola-modelotest". */
export const loja = (desc: string) => lojaCrua(desc.replace(/(?<=\p{L})\d{1,2}\/\d{1,2}\s*$/u, ' '));
/** Como a chave era antes de tratar a parcela colada. As marcas já gravadas usam esta. */
export function lojaCrua(desc: string): string {
  const s = desc.replace(/\b\d{1,2}\s*\/\s*\d{1,2}\b/g, ' ').replace(/\b(parc(ela)?|compra|cartao|pgto)\b\.?/gi, ' ').replace(/\b[\d.\-]*\d{3,}[\d.\-]*\b/g, ' ');
  return cleanId(s) === 'x' ? cleanId(desc) : cleanId(s);
}
/** Mesmas palavras, na mesma ordem: a regra "uber" vale para "uber-trip", não para "tubererias". */
export const contem = (chave: string, regra: string) => `-${chave}-`.includes(`-${regra}-`);

const PALAVRAS: [string, RegExp][] = [
  ['delivery', /ifood|ifd|rappi|ze-delivery|aiqfome|99food|keeta|delivery/],
  ['transporte', /uber|99app|99-?pop|99-tec|cabify|metro|cptm|sptrans|bilhete-unico|estacionamento|zona-azul|indrive/],
  ['combustivel', /posto|auto-posto|ipiranga|shell|petrobras|combust|sem-parar|veloe|conectcar|pedagio|detran|ipva|oficina|auto-center/],
  ['mercado', /mercado(?!-?(livre|pago|bitcoin))|supermerc|carrefour|assai|atacad|hortifruti|sacolao|pao-de-acucar|sams-club|acougue|padaria|panificadora|quitanda/],
  ['saude', /drog|farma|droga-raia|pague-menos|clinica|hospital|laborat|odonto|dentista|psico|unimed|medic/],
  ['academia', /smart-?fit|totalpass|gympass|wellhub|academia|crossfit|decathlon|suplement|growth/],
  ['ferramentas', /claude|anthropic|openai|chatgpt|github|aws|amazon-web|google-cloud|digitalocean|vercel|cloudflare|figma|jetbrains|cursor|hostinger|registro-br|supabase|sentry|canva/],
  ['assinaturas', /netflix|spotify|disney|hbo|max-com|prime-video|amazon-prime|globoplay|youtube|deezer|apple-com|itunes|google-one|crunchyroll|playstation|xbox|steam|assinatura/],
  ['contas', /enel|cpfl|cemig|light|copel|sabesp|sanepar|comgas|energia|saneamento|vivo|claro|tim-|oi-|internet|telecom|telefon/],
  ['moradia', /aluguel|condominio|imobiliaria|quinto-?andar|iptu/],
  ['viagem', /latam|gol-linhas|azul-linhas|decolar|booking|airbnb|hotel|pousada|cvc|buser|clickbus|123milhas/],
  ['compras', /mercado-?livre|mercadolivre|amazon|amzn|shopee|aliexpress|shein|temu|magalu|magazine|americanas/],
  ['eletronicos', /kabum|pichau|terabyte|samsung|apple-store|fast-shop/],
  ['roupas', /renner|riachuelo|c-a-modas|zara|hering|nike|adidas|centauro|reserva|calcados/],
  ['casa', /leroy|telhanorte|tok-stok|madeiramadeira|camicado|ikea|ferragens/],
  ['pets', /petz|cobasi|petlove|petshop|pet-shop|veterin/],
  ['educacao', /udemy|alura|coursera|faculdade|universidade|escola|curso|livraria|kindle/],
  ['lazer', /cinema|cinemark|ingresso|sympla|eventim|teatro|show|boliche/],
  ['seguros', /seguro|porto-seguro|azul-seg/],
  ['impostos', /darf|receita-federal|gps|das-simples|iof|imposto|tributo/],
  ['tarifas', /tarifa|custodia|corretagem|emolument|anuidade|juros|multa|encargo|mora/],
  ['restaurante', /restaurante|rest-|lanchonete|burger|mcdonald|mc-donald|bk-|subway|pizza|sushi|bar-|cafe|cafeteria|churrasc|starbucks|outback|acai|sorvet|doceria/],
];
const ramo = (m: number): string | null =>
  [5411, 5422, 5451, 5462, 5499].includes(m) ? 'mercado' : [5812, 5813, 5814].includes(m) ? 'restaurante' : [4111, 4112, 4121, 4131, 7523].includes(m) ? 'transporte'
  : [5541, 5542, 5533, 7538, 4784].includes(m) ? 'combustivel' : [5912, 8011, 8021, 8042, 8062, 8071, 8099].includes(m) ? 'saude' : [7997, 5941].includes(m) ? 'academia'
  : [5815, 5816, 5817, 5818, 4899].includes(m) ? 'assinaturas' : [7372, 7379, 5734, 4816].includes(m) ? 'ferramentas' : [4814, 4900].includes(m) ? 'contas'
  : [8211, 8220, 8241, 8244, 8249, 8299, 5942].includes(m) ? 'educacao' : (m >= 3000 && m < 4000) || [4511, 4722, 7011].includes(m) ? 'viagem'
  : [5611, 5621, 5631, 5651, 5655, 5661, 5691, 5699].includes(m) ? 'roupas' : [5045, 5732, 5946].includes(m) ? 'eletronicos' : [5200, 5211, 5251, 5712, 5719, 5722].includes(m) ? 'casa'
  : [5995, 742].includes(m) ? 'pets' : [7832, 7922, 7929, 7991, 7996, 7999].includes(m) ? 'lazer' : [5960, 6300].includes(m) ? 'seguros' : m === 9311 ? 'impostos' : null;
/** Palpite pelo nome da loja ou pelo ramo. null = ninguém sabe ainda. */
export const palpite = (chave: string, mcc?: number | null): string | null => PALAVRAS.find(([, r]) => r.test(chave))?.[0] ?? (mcc ? ramo(mcc) : null);
