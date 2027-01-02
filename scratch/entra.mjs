import { abre, sleep } from './cdp.mjs';
const qual = process.argv[3], { run, shot, toca, frase } = await abre(process.argv[2], 'emu-' + qual);
if (qual === 'velho') { await frase('frase'); await sleep(4000); await shot('app'); process.exit(0); }
console.log('segue ligado depois de atualizar:', await run(`!document.querySelector('#frase')`));
if (qual === 'grande') { await toca('Minha conta'); await sleep(2500); await shot('conta'); await toca('Investimentos'); await sleep(800); await shot('investe'); process.exit(0); }
await toca('Minha conta'); await sleep(1000); await shot('pede-frase'); await frase('frase-fin'); await sleep(4000); await shot('conta');
await run(`document.querySelector('main').scrollTo(0, 700)`); await shot('conta-2');
await toca('Investimentos'); await sleep(1500); await shot('investe'); await toca('Aparência'); await sleep(1000); await shot('aparencia'); await run(`document.querySelector('main').scrollTo(0, 9999)`); await shot('aparencia-fim'); process.exit(0);
