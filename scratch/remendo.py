# Só para o teste: libera http para o servidor local e põe um atalho que fixa widgets e desenha todos em PNG.
import sys
raiz, qual = sys.argv[1:]
p = f'{raiz}/android/AndroidManifest.xml'; s = open(p).read()
open(p, 'w').write(s.replace('usesCleartextTraffic="false"', 'usesCleartextTraffic="true"'))
b = f'{raiz}/android/src/app/painel/celular/'
p = b + 'MainActivity.java'; s = open(p).read()
s = s.replace('super.onNewIntent(i); ', 'super.onNewIntent(i); Teste.faz(this, i); ').replace('        open = getIntent().getStringExtra("abrir");', '        Teste.faz(this, getIntent()); android.webkit.WebView.setWebContentsDebuggingEnabled(true);\n        open = getIntent().getStringExtra("abrir");')
open(p, 'w').write(s)
pinta = '''
        if (!i.hasExtra("pintar")) return;
        try {
            java.io.File dir = new java.io.File(c.getFilesDir(), "w"); dir.mkdirs();
            android.content.SharedPreferences s = c.getSharedPreferences("painel", 0);
            int[][] tam = {{320, 206, 1}, {320, 206, 0}, {320, 110, 1}, {160, 190, 1}, {250, 300, 1}, {380, 420, 1}};
            String[] temas = {"", "#f6f6f6,#a6a6a6,#767676,#f6f6f6,#a6a6a6"};
            Widgets.letra(c);
            Class<?>[] todos = {Widgets.Hoje.class, Widgets.Semana.class, Widgets.PesoDia.class, Widgets.PesoSemana.class};
            java.util.List<Class<?>> lista = new java.util.ArrayList<>(java.util.Arrays.asList(todos)); lista.addAll(java.util.Arrays.asList(FinWidgets.ALL));
            for (int t = 0; t < 2; t++) for (Class<?> k : lista) for (int[] z : tam) {
                boolean din = FinWidgets.is(k); if ((t == 1 || !din && z[2] == 0) && z[1] != 206 || !din && z[2] == 0) continue;
                android.graphics.Bitmap b = android.graphics.Bitmap.createBitmap(z[0] * 2, z[1] * 2, android.graphics.Bitmap.Config.ARGB_8888);
                android.graphics.Canvas cv = new android.graphics.Canvas(b); cv.scale(2, 2);
                android.graphics.Paint f = new android.graphics.Paint(1); f.setColor(0xFF2C2C2E); cv.drawRoundRect(0, 0, z[0], z[1], 24, 24, f);
                int[] v = Theme.parse(temas[t]); Widgets.colors(v == null ? new int[]{0xFFFFD43B, 0xFF4DABF7, 0xFFFF6B6B, 0xFFF4F4F7, 0xFFE8C27C} : v);
                String diz = !din ? Widgets.paint(cv, z[0], z[1], k, s.getString("resumo", null)) : FinWidgets.paint(cv, z[0], z[1], k, true, s.getString("resumoFin", null), z[2] == 1);
                f.setColor(0xB3FFFFFF); f.setTextSize(17); if (z[0] >= 200) cv.drawText("\\u21bb", z[0] - 30, 27, f);
                if (din) { android.graphics.drawable.Drawable o = c.getDrawable(z[2] == 1 ? R.drawable.olho : R.drawable.olho_fechado); int ox = z[0] >= 200 ? z[0] - 75 : z[0] - 33; o.setBounds(ox, 13, ox + 18, 31); o.draw(cv); }
                String n = k.getSimpleName().toLowerCase() + "-" + z[0] + "x" + z[1] + (z[2] == 1 ? "" : "-oculto") + (t == 1 ? "-pb" : "");
                b.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, new java.io.FileOutputStream(new java.io.File(dir, n + ".png")));
                if (t == 0) android.util.Log.i("Teste", n + ": " + diz);
            }
            android.util.Log.i("Teste", "PRONTO");
        } catch (Exception e) { android.util.Log.e("Teste", "pintar", e); }
''' if qual == 'novo' else ''
open(b + 'Teste.java', 'w').write('''package app.painel.celular;
import android.content.*;
final class Teste {
    static void faz(Context c, Intent i) {
        String w = i.getStringExtra("fixar");
        if (w != null) new android.os.Handler(c.getMainLooper()).postDelayed(() -> android.appwidget.AppWidgetManager.getInstance(c).requestPinAppWidget(new ComponentName("app.painel.celular", "app.painel.celular." + w), null, null), 1500);
''' + pinta + '''    }
}
''')
