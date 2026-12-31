// node infra/segredos.mjs — cria a frase de acesso e a chave de assinatura (uma vez). Nada disso vai para o git.
// A frase fica em segredos/frase-de-acesso.txt; o servidor só recebe o embaralhado dela.
import { randomBytes, randomInt } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { hashPhrase } from '../server/src/auth.ts';

const root = new URL('../', import.meta.url), vars = new URL('infra/segredos.auto.tfvars.json', root), file = new URL('segredos/frase-de-acesso.txt', root);
if (existsSync(vars) && !process.argv.includes('--trocar')) { console.log('Já existe. Para trocar (desconecta todos os aparelhos): --trocar'); process.exit(0); }
const W = 'abelha abrigo açude alecrim algodão amora areia aroeira asa aurora azeite balaio bambu banco barco barro bica bigode bolacha bonde brasa brejo brisa buriti cabana cacau café caju calçada caminho canela canoa capim caqui caracol carvão casca castelo cedro cerca chaleira chuva cigarra cipó clareira cobre coco colher colina concha coral corda coruja cuia curral dado degrau dourado duna eco enxada ervilha escada espiga estrada estrela farol fazenda feira ferro figo fita flauta floresta fogueira folha fonte forno fumaça garoa garça gaveta girassol goiaba grama gruta harpa horta ilha ipê jabuti jangada janela jardim jarra lago lagoa laranja lenha limão linho lobo lua madeira mala manga mapa maré martelo mata mel menta milho moinho montanha morro musgo ninho nuvem oliva onda orvalho ouro paçoca palha palmeira panela papel pedra peixe pera pilão pinhão pipa pitanga poço ponte porto praia prata quintal raio raiz rede relva remo riacho rio roça rosa sabiá sal sapo semente serra sino sítio sol sombra tambor tapete telha terra tigela tijolo torre trevo trigo trilha tucano uva vagalume vale varanda vela vento verde vila violão'.split(' ');
const phrase = Array.from({ length: 4 }, () => W[randomInt(W.length)]).join(' ') + ' ' + randomInt(10, 100);
mkdirSync(new URL('segredos/', root), { recursive: true });
writeFileSync(file, phrase + '\n');
writeFileSync(vars, JSON.stringify({ segredo: randomBytes(48).toString('base64url'), frase: hashPhrase(phrase) }));
console.log('Frase criada em segredos/frase-de-acesso.txt');
