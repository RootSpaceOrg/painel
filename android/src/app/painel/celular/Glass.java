package app.painel.celular;

import android.app.WallpaperColors;
import android.app.WallpaperManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ColorMatrix;
import android.graphics.ColorMatrixColorFilter;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.os.Environment;
import android.util.DisplayMetrics;
import android.view.WindowManager;

/**
 * O vidro dos widgets do painel do computador (app.css, .glass): fundo desfocado, cor um pouco mais viva e um véu escuro a 46%, sem borda.
 * O Android não desfoca o que está atrás de um widget: aqui o papel de parede é desfocado e o widget desenha o pedaço que fica atrás dele.
 * Ler o papel de parede exige fotos e, no Android 13+, também "acesso a todos os arquivos" (uma só não basta: testado no 15). Sem isso, ou com papel de parede animado, valem as cores que o Android informa.
 */
final class Glass {
    private static final int CELL = 6; // cada ponto da miniatura vale 6 dp da tela
    private static final int BLUR = 3; // 18 dp, o desfoque do painel
    private static final float VEIL = 0.46f;
    private static final int INK = 0xFF16181A;
    private static Bitmap cached;
    private static String cachedKey = "";

    static final String PHOTOS = Build.VERSION.SDK_INT >= 33 ? "android.permission.READ_MEDIA_IMAGES" : "android.permission.READ_EXTERNAL_STORAGE";
    static boolean photos(Context c) { return c.checkSelfPermission(PHOTOS) == PackageManager.PERMISSION_GRANTED; }
    static boolean files() { return Build.VERSION.SDK_INT < 33 || Environment.isExternalStorageManager(); }

    /** ligado, pedir (falta permissão) ou cores (papel de parede animado: não há imagem para desfocar). */
    static String state(Context c) {
        if (WallpaperManager.getInstance(c).getWallpaperInfo() != null) return "cores"; // animado
        return photos(c) && files() ? "ligado" : "pedir";
    }

    /** O Android só conta onde o widget está quando ele é tocado: guarda para recortar o pedaço certo. */
    static void place(Context c, Intent i) {
        Rect r = i.getSourceBounds();
        int id = i.getIntExtra("widget", 0);
        if (r == null || id == 0) return;
        int left = r.left;
        if (i.hasExtra("largura")) left = r.right - i.getIntExtra("largura", 0); // tocou no ↻, no canto direito de cima
        prefs(c).edit().putString("lugar" + id, left + "," + r.top).apply();
    }
    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("vidro", Context.MODE_PRIVATE); }

    static void paint(Canvas out, Context c, int id, int w, int h) {
        DisplayMetrics m = new DisplayMetrics();
        ((WindowManager) c.getSystemService(Context.WINDOW_SERVICE)).getDefaultDisplay().getRealMetrics(m);
        Bitmap back = back(c, m);
        float sw = m.widthPixels / m.density, sh = m.heightPixels / m.density, x = (sw - w) / 2, y = sh * 0.12f;
        String at = prefs(c).getString("lugar" + id, null);
        if (at != null) { String[] p = at.split(","); x = Integer.parseInt(p[0]) / m.density; y = Integer.parseInt(p[1]) / m.density; }
        x = Math.max(0, Math.min(x, sw - w)); y = Math.max(0, Math.min(y, sh - h));
        float kx = back.getWidth() / sw, ky = back.getHeight() / sh;
        RectF src = new RectF(x * kx, y * ky, (x + w) * kx, (y + h) * ky);

        Path shape = new Path();
        shape.addRoundRect(0, 0, w, h, 24, 24, Path.Direction.CW);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG | Paint.DITHER_FLAG);
        ColorMatrix vivid = new ColorMatrix();
        vivid.setSaturation(1.25f);
        p.setColorFilter(new ColorMatrixColorFilter(vivid));
        android.graphics.BitmapShader s = new android.graphics.BitmapShader(back, android.graphics.Shader.TileMode.CLAMP, android.graphics.Shader.TileMode.CLAMP);
        android.graphics.Matrix fit = new android.graphics.Matrix();
        fit.setRectToRect(src, new RectF(0, 0, w, h), android.graphics.Matrix.ScaleToFit.FILL);
        s.setLocalMatrix(fit);
        p.setShader(s);
        out.drawPath(shape, p);
        Paint veil = new Paint(Paint.ANTI_ALIAS_FLAG);
        veil.setColor(INK);
        veil.setAlpha(Math.round(255 * veil(back, src)));
        out.drawPath(shape, veil);
    }

    /** 46% como no computador; sobre fundo claro sobe só o bastante para o texto branco continuar legível. */
    private static float veil(Bitmap b, RectF r) {
        double sum = 0, max = 0;
        int n = 0;
        for (int y = Math.max(0, (int) r.top); y < Math.min(b.getHeight(), Math.ceil(r.bottom)); y++)
            for (int x = Math.max(0, (int) r.left); x < Math.min(b.getWidth(), Math.ceil(r.right)); x++) {
                int k = b.getPixel(x, y);
                double l = (0.299 * Color.red(k) + 0.587 * Color.green(k) + 0.114 * Color.blue(k)) / 255;
                sum += l; max = Math.max(max, l); n++;
            }
        double mean = n == 0 ? 0 : sum / n, l = mean + (max - mean) * 0.3;
        return (float) Math.max(VEIL, l > 0.36 ? (l - 0.36) / (l - 0.09) : 0);
    }

    private static synchronized Bitmap back(Context c, DisplayMetrics m) {
        WallpaperManager wm = WallpaperManager.getInstance(c);
        int w = Math.max(8, Math.round(m.widthPixels / m.density / CELL)), h = Math.max(8, Math.round(m.heightPixels / m.density / CELL));
        boolean real = "ligado".equals(state(c));
        WallpaperColors k = wm.getWallpaperColors(WallpaperManager.FLAG_SYSTEM);
        String key = real + "/" + wm.getWallpaperId(WallpaperManager.FLAG_SYSTEM) + "/" + w + "x" + h + "/" + (k == null ? 0 : k.hashCode());
        if (cached != null && key.equals(cachedKey)) return cached;
        Bitmap b = real ? wallpaper(wm, w, h) : null;
        if (b == null) { b = colors(k, w, h); if (real) return b; } // falhou agora: tenta de novo na próxima
        cached = b; cachedKey = key;
        return b;
    }

    /** O papel de parede como a tela mostra (cobre a tela, centralizado), em miniatura e desfocado. */
    private static Bitmap wallpaper(WallpaperManager wm, int w, int h) {
        try {
            Drawable d = wm.getDrawable();
            if (d == null || d.getIntrinsicWidth() <= 0) return null;
            int s = 4; // reduz em duas etapas, para não serrilhar
            Bitmap big = Bitmap.createBitmap(w * s, h * s, Bitmap.Config.ARGB_8888);
            float z = Math.max(w * s / (float) d.getIntrinsicWidth(), h * s / (float) d.getIntrinsicHeight());
            int dw = Math.round(d.getIntrinsicWidth() * z), dh = Math.round(d.getIntrinsicHeight() * z), l = (w * s - dw) / 2, t = (h * s - dh) / 2;
            d.setBounds(l, t, l + dw, t + dh);
            d.draw(new Canvas(big));
            wm.forgetLoadedWallpaper();
            return blur(Bitmap.createScaledBitmap(big, w, h, true), BLUR);
        } catch (Exception e) { android.util.Log.w("Painel", "sem papel de parede: " + e); return null; }
    }

    /** Sem a imagem: as cores principais do papel de parede, bem misturadas. */
    private static Bitmap colors(WallpaperColors k, int w, int h) {
        int a = k == null ? 0xFF4A4C50 : k.getPrimaryColor().toArgb();
        int b = k == null || k.getSecondaryColor() == null ? a : k.getSecondaryColor().toArgb();
        int d = k == null || k.getTertiaryColor() == null ? a : k.getTertiaryColor().toArgb();
        Bitmap out = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(out);
        cv.drawColor(a);
        Paint p = new Paint();
        int step = Math.max(6, w / 3);
        for (int y = 0, r = 0; y < h; y += step, r++) for (int x = 0, q = 0; x < w; x += step, q++) {
            int n = (r * 2 + q) % 4; // metade da área fica com a cor principal
            if (n < 2) continue;
            p.setColor(n == 2 ? b : d);
            cv.drawRect(x, y, x + step, y + step, p);
        }
        return blur(out, step / 2);
    }

    /** Três passadas de média: quase um desfoque gaussiano. */
    private static Bitmap blur(Bitmap b, int r) {
        int w = b.getWidth(), h = b.getHeight();
        int[] a = new int[w * h];
        b.getPixels(a, 0, w, 0, 0, w, h);
        for (int i = 0; i < 3; i++) { a = pass(a, w, h, r); a = pass(a, h, w, r); }
        return Bitmap.createBitmap(a, w, h, Bitmap.Config.ARGB_8888);
    }
    /** Média na horizontal, devolvendo a imagem virada: duas passadas cobrem os dois sentidos. */
    private static int[] pass(int[] a, int w, int h, int r) {
        int[] o = new int[a.length];
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
            int cr = 0, cg = 0, cb = 0;
            for (int k = -r; k <= r; k++) { int v = a[y * w + Math.max(0, Math.min(w - 1, x + k))]; cr += Color.red(v); cg += Color.green(v); cb += Color.blue(v); }
            int n = 2 * r + 1;
            o[x * h + y] = Color.rgb(cr / n, cg / n, cb / n);
        }
        return o;
    }
}
