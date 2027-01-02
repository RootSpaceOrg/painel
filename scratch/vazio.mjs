import { abre, sleep } from './cdp.mjs';
const { cdp, run, shot, toca, frase } = await abre(process.argv[2], 'chrome-vazio');
await cdp('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 1.5, mobile: true });
await cdp('Page.navigate', { url: 'http://localhost:8099/mobile.html' }); await sleep(1500); await frase('frase'); await sleep(2500); await toca('Minha conta'); await sleep(2500); await frase('frase-fin'); await sleep(2500); await shot('conta'); await toca('Investimentos'); await shot('investe'); process.exit(0);
