set -x
P=app.painel.celular
foto() { adb exec-out screencap -p > fotos/emu-$1.png; }
tap() { adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb pull /sdcard/u.xml /tmp/u.xml >/dev/null; python3 - "$1" <<'PY'
import re,sys
for n in re.findall(r'<node[^>]*>',open('/tmp/u.xml',encoding='utf-8').read()):
    if re.search(r'(text|content-desc)="[^"]*'+sys.argv[1],n):
        a,b,c,d=map(int,re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',n).groups()); print((a+c)//2,(b+d)//2); break
PY
}
fixa() { adb shell am start -W -n $P/.MainActivity --es fixar "'$1'" >/dev/null; sleep 5; XY=$(tap "Add to home"); [ -z "$XY" ] && XY=$(tap "Add auto"); echo "$1 -> $XY"; [ -n "$XY" ] && adb shell input tap $XY; sleep 3; }
adb logcat -c
adb shell settings put global auto_time 0; adb shell settings put system screen_off_timeout 1800000; adb shell date 011914052027.00
adb install /tmp/velho/android/build/painel.apk
adb shell am start -W -n $P/.MainActivity; sleep 8
adb forward tcp:9444 localabstract:webview_devtools_remote_$(adb shell pidof $P | tr -d '\r')
node scratch/entra.mjs 9444 velho
fixa 'FinWidgets$Extrato'; fixa 'FinWidgets$Receber'
adb shell input keyevent HOME; sleep 4; foto velho-casa
adb shell dumpsys appwidget | grep -iE 'provider.*painel' | head
adb install -r android/build/painel.apk; sleep 6; foto novo-casa-depois-de-atualizar
adb shell am start -W -n $P/.MainActivity; sleep 8
adb forward tcp:9444 localabstract:webview_devtools_remote_$(adb shell pidof $P | tr -d '\r')
for t in 1 2 3; do node scratch/entra.mjs 9444 novo && break
  adb logcat -d | grep -E 'FATAL|ActivityManager.*painel|lowmemorykiller|chromium|DEBUG' | tail -60; adb shell am start -W -n $P/.MainActivity; sleep 8
  adb forward tcp:9444 localabstract:webview_devtools_remote_$(adb shell pidof $P | tr -d '\r'); done
adb shell input keyevent HOME; sleep 4; foto novo-casa-2
for W in Renda Patrimonio Carteira Caixa; do fixa "FinWidgets\$$W"; done
adb shell input keyevent HOME; sleep 5; foto casa-oculto
adb shell input swipe 900 1200 100 1200 300; sleep 2; foto casa-oculto-2
XY=$(tap "Mostrar valores"); echo "olho $XY"; adb shell input tap $XY; sleep 3; foto casa-visivel
adb shell input swipe 100 1200 900 1200 300; sleep 2; foto casa-visivel-2
adb shell input swipe 100 1200 900 1200 300; sleep 2; foto casa-visivel-3
XY=$(tap "Sua parte\|Fatura de\|Sobrou\|Saiu a mais\|Total investido"); adb shell input tap $XY; sleep 5; foto toque-no-widget
adb shell am start -W -n $P/.MainActivity --ez pintar true; sleep 8
adb logcat -d -s Teste
mkdir -p fotos/w; adb exec-out tar cf - -C /data/data/$P/files/w . | tar xf - -C fotos/w
adb shell settings put system font_scale 1.3; adb shell wm density 480; adb shell am force-stop $P; sleep 3; adb shell am start -W -n $P/.MainActivity; sleep 8
adb forward tcp:9444 localabstract:webview_devtools_remote_$(adb shell pidof $P | tr -d '\r')
node scratch/entra.mjs 9444 grande
adb logcat -d | grep -E "AndroidRuntime: [A-Za-z]*(FATAL|Exception)|FATAL|E AndroidRuntime|Fatal signal" | head -60
