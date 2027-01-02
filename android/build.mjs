// node android/build.mjs — monta o APK com as ferramentas do SDK, sem Gradle (não há nenhuma biblioteca de fora).
// Precisa de: JDK em %LOCALAPPDATA%/Android/jdk e SDK em %LOCALAPPDATA%/Android/Sdk (platforms;android-36, build-tools;36.0.0). Na esteira: JAVA_HOME e ANDROID_HOME.
// A chave de assinatura fica em segredos/ (fora do git). Perdeu a chave: o celular precisa desinstalar para instalar de novo.
import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), root = dirname(here), out = join(here, 'build'), win = process.platform === 'win32', home = win ? join(process.env.LOCALAPPDATA, 'Android') : '', exe = win ? '.exe' : '';
const sdk = win ? join(home, 'Sdk') : process.env.ANDROID_HOME, bt = join(sdk, 'build-tools/36.0.0'), jar = join(sdk, 'platforms/android-36/android.jar'), jdk = win ? join(home, 'jdk') : process.env.JAVA_HOME, java = join(jdk, 'bin/java' + exe);
const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit', env: { ...process.env, JAVA_HOME: jdk } });
const files = (dir, end) => readdirSync(dir, { recursive: true }).map(f => join(dir, f)).filter(f => f.endsWith(end));
const version = process.env.VERSAO || JSON.parse(readFileSync(join(root, 'app/package.json'), 'utf8')).version, // VERSAO: só para testar a atualização
  [a, b, c] = version.split('.').map(Number);

for (const d of ['gen', 'cls', 'dex', 'assets']) { rmSync(join(out, d), { recursive: true, force: true }); mkdirSync(join(out, d), { recursive: true }); }
if (!existsSync(join(out, 'www/mobile.html'))) throw new Error('Rode antes: npm run build:celular, em app/');
cpSync(join(out, 'www'), join(out, 'assets'), { recursive: true });
cpSync(join(here, 'fontes'), join(out, 'assets/fontes'), { recursive: true }); // a letra dos widgets da tela inicial

run(join(bt, 'aapt2' + exe), ['compile', '--dir', join(here, 'res'), '-o', join(out, 'res.zip')]);
run(join(bt, 'aapt2' + exe), ['link', '-o', join(out, 'base.apk'), '-I', jar, '--manifest', join(here, 'AndroidManifest.xml'), '--java', join(out, 'gen'), '-A', join(out, 'assets'),
  '--min-sdk-version', '28', '--target-sdk-version', '36', '--version-code', String(a * 10000 + b * 100 + c), '--version-name', version, join(out, 'res.zip')]);
run(join(jdk, 'bin/javac' + exe), ['-nowarn', '-Xlint:-options', '--release', '11', '-encoding', 'UTF-8', '-classpath', jar, '-d', join(out, 'cls'), ...files(join(here, 'src'), '.java'), ...files(join(out, 'gen'), '.java')]);
run(java, ['-cp', join(bt, 'lib/d8.jar'), 'com.android.tools.r8.D8', '--release', '--min-api', '28', '--lib', jar, '--output', join(out, 'dex'), ...files(join(out, 'cls'), '.class')]);
run(join(jdk, 'bin/jar' + exe), ['--update', '--file', join(out, 'base.apk'), '-C', join(out, 'dex'), 'classes.dex']);
run(join(bt, 'zipalign' + exe), ['-f', '4', join(out, 'base.apk'), join(out, 'aligned.apk')]);

const ks = join(root, 'segredos/painel.keystore'), pw = join(root, 'segredos/painel.keystore.senha');
if (!existsSync(ks)) {
  if (process.env.CI) throw new Error('Sem a assinatura do app: com outra, o celular recusa a atualização.');
  mkdirSync(join(root, 'segredos'), { recursive: true });
  writeFileSync(pw, randomBytes(24).toString('hex'));
  run(join(jdk, 'bin/keytool' + exe), ['-genkeypair', '-keystore', ks, '-storepass:file', pw, '-alias', 'painel', '-keyalg', 'RSA', '-keysize', '3072', '-validity', '18250', '-dname', 'CN=Painel']);
}
const apk = join(out, 'painel.apk');
run(java, ['-jar', join(bt, 'lib/apksigner.jar'), 'sign', '--ks', ks, '--ks-pass', `file:${pw}`, '--out', apk, join(out, 'aligned.apk')]);
run(java, ['-jar', join(bt, 'lib/apksigner.jar'), 'verify', '--min-sdk-version', '28', apk]);
mkdirSync(join(root, 'server/dist'), { recursive: true });
copyFileSync(apk, join(root, 'server/dist/painel.apk')); // o servidor entrega em /app, com a frase
writeFileSync(join(root, 'server/dist/painel.json'), JSON.stringify({ versao: version, codigo: a * 10000 + b * 100 + c, sha256: createHash('sha256').update(readFileSync(apk)).digest('hex') }));
console.log(`${apk} (${Math.round(statSync(apk).size / 1024)} KB)`);
