package app.painel.celular;

import android.app.WallpaperColors;
import android.app.WallpaperManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;

/**
 * Cores dos gráficos, escolhidas em Aparência (app/src/mobile/themes.ts): proteína, carbo, gordura, principal e "acima".
 * Fica guardado "papel" ou as cinco cores; vazio é o tema original.
 */
final class Theme {
    private static final int[] ORIGINAL = {0xFFFFD43B, 0xFF4DABF7, 0xFFFF6B6B, 0xFFF4F4F7, 0xFFE8C27C};
    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("painel", Context.MODE_PRIVATE); }

    static void save(Context c, String s) { if (s.isEmpty() || s.equals("papel") || parse(s) != null) prefs(c).edit().putString("cores", s).apply(); }
    static int[] of(Context c) {
        String s = prefs(c).getString("cores", "");
        int[] v = s.equals("papel") ? wallpaper(c) : parse(s);
        return v == null ? ORIGINAL : v;
    }
    static int[] parse(String s) {
        if (!s.matches("#[0-9a-f]{6}(,#[0-9a-f]{6}){4}")) return null;
        String[] p = s.split(",");
        int[] v = new int[5];
        for (int i = 0; i < 5; i++) v[i] = 0xFF000000 | Integer.parseInt(p[i].substring(1), 16);
        return v;
    }
    /** As cores do papel de parede, como a tela as recebe; vazio se o Android não souber dizer (alguns animados). */
    static String describe(Context c) {
        int[] v = wallpaper(c);
        if (v == null) return "";
        StringBuilder s = new StringBuilder();
        for (int k : v) s.append(s.length() > 0 ? "," : "").append(String.format(java.util.Locale.ROOT, "#%06x", k & 0xFFFFFF));
        return s.toString();
    }

    private static int[] wallpaper(Context c) {
        WallpaperColors k = WallpaperManager.getInstance(c).getWallpaperColors(WallpaperManager.FLAG_SYSTEM);
        if (k == null) return null;
        int a = k.getPrimaryColor().toArgb();
        return tones(a, k.getSecondaryColor() == null ? a : k.getSecondaryColor().toArgb(), k.getTertiaryColor() == null ? a : k.getTertiaryColor().toArgb());
    }
    /** Um matiz só, em claridades diferentes. A cor principal manda; se ela for quase cinza, vale a mais viva das outras. */
    static int[] tones(int... from) {
        int pick = from[0];
        if (vivid(pick) < 0.15f) for (int x : from) if (vivid(x) > vivid(pick)) pick = x;
        float[] hsv = new float[3];
        Color.colorToHSV(pick, hsv);
        boolean gray = vivid(pick) < 0.08f; // papel de parede sem cor: fica em preto e branco
        float sat = gray ? 0 : Math.max(0.5f, Math.min(0.9f, hsv[1]));
        int light = tone(hsv[0], sat, gray ? 0.92 : 0.74), mid = tone(hsv[0], sat, 0.38), dark = tone(hsv[0], sat, 0.18);
        return gray ? new int[]{light, mid, dark, light, mid} : new int[]{light, mid, dark, tone(hsv[0], sat, 0.58), tone(hsv[0], sat, 0.28)};
    }
    private static float vivid(int k) { return (Math.max(Color.red(k), Math.max(Color.green(k), Color.blue(k))) - Math.min(Color.red(k), Math.min(Color.green(k), Color.blue(k)))) / 255f; }
    /** HSL com a claridade que dá a luminância pedida: azul e amarelo ficam igualmente legíveis. */
    private static int tone(float hue, float sat, double want) {
        float lo = 0, hi = 1;
        for (int i = 0; i < 20; i++) { float m = (lo + hi) / 2; if (Color.luminance(hsl(hue, sat, m)) < want) lo = m; else hi = m; }
        return hsl(hue, sat, lo);
    }
    private static int hsl(float h, float s, float l) { return Color.rgb(channel(0, h, s, l), channel(8, h, s, l), channel(4, h, s, l)); }
    private static int channel(int n, float h, float s, float l) { float k = (n + h / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(Math.min(k - 3, 9 - k), 1)))); }
}
