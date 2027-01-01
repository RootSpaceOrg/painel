package app.painel.celular;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import java.text.NumberFormat;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Widgets da tela inicial, desenhados num bitmap (o Android não dá anel nem barra colorida pronta). Os números vêm calculados do servidor. */
public final class Widgets {
    static final int TEXT = 0xFFFAFAFA, MUTED = 0xC7FFFFFF, TRACK = 0x2BFFFFFF;
    private static int PROT, CARB, FAT, GOOD, AMBER; // do tema escolhido (Theme)
    static void colors(int[] v) { PROT = v[0]; CARB = v[1]; FAT = v[2]; GOOD = v[3]; AMBER = v[4]; }
    private static int fade(int color, int alpha) { return color & 0xFFFFFF | alpha << 24; }
    static final String REFRESH = "app.painel.celular.ATUALIZAR";
    static final String[] DAYS = {"seg", "ter", "qua", "qui", "sex", "sáb", "dom"};
    private static final Class<?>[] ALL = {Hoje.class, Semana.class, Peso.class, PesoDia.class, PesoSemana.class};

    public static class Hoje extends Base { }
    public static class Semana extends Base { }
    public static class Peso extends Base { }
    public static class PesoDia extends Base { }
    public static class PesoSemana extends Base { }

    static class Base extends AppWidgetProvider {
        @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { Sync.schedule(c); Sync.now(c); for (int id : ids) draw(c, m, id, getClass()); }
        @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { draw(c, m, id, getClass()); }
        @Override public void onReceive(Context c, Intent i) { if (REFRESH.equals(i.getAction())) { Glass.place(c, i); Sync.now(c); } else super.onReceive(c, i); }
    }

    static void drawAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (Class<?> k : ALL) for (int id : m.getAppWidgetIds(new ComponentName(c, k))) draw(c, m, id, k);
    }

    private static synchronized void draw(Context c, AppWidgetManager m, int id, Class<?> kind) {
        Bundle o = m.getAppWidgetOptions(id);
        int w = Math.max(110, o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250)), h = Math.max(80, o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 130));
        float d = Math.min(c.getResources().getDisplayMetrics().density, (float) Math.sqrt(1_500_000f / (w * h))); // cabe no limite de memória dos widgets
        Bitmap b = Bitmap.createBitmap(Math.round(w * d), Math.round(h * d), Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(b);
        cv.scale(d, d);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        Glass.paint(cv, c, id, w, h);
        colors(Theme.of(c));
        String say = paint(cv, w, h, kind, c.getSharedPreferences("painel", Context.MODE_PRIVATE).getString("resumo", null));
        v.setImageViewBitmap(R.id.img, b);
        v.setContentDescription(R.id.img, say);
        // mutável: ao toque, o Android acrescenta onde o widget está na tela (Glass.place). O destino é sempre uma tela deste app
        int f = PendingIntent.FLAG_UPDATE_CURRENT | (android.os.Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0), code = id * 4;
        Intent app = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("widget", id);
        if (kind == Peso.class || kind == PesoDia.class || kind == PesoSemana.class) app.putExtra("abrir", "peso");
        v.setOnClickPendingIntent(R.id.img, PendingIntent.getActivity(c, code, app, f));
        v.setOnClickPendingIntent(R.id.refresh, PendingIntent.getBroadcast(c, code + 1, new Intent(c, kind).setAction(REFRESH).putExtra("widget", id).putExtra("largura", Math.round(w * c.getResources().getDisplayMetrics().density)), f));
        boolean talk = kind == Hoje.class && w >= 220 && h >= 150;
        v.setViewVisibility(R.id.talk, talk ? View.VISIBLE : View.GONE);
        if (talk) v.setOnClickPendingIntent(R.id.talk, PendingIntent.getActivity(c, code + 2, MainActivity.claude(c), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        m.updateAppWidget(id, v);
    }

    /** Desenha e devolve a descrição em texto (leitor de tela). */
    static String paint(Canvas c, int w, int h, Class<?> kind, String json) {
        try {
            if (json == null) return note(c, w, h, "Abra o Painel e ligue com a frase");
            JSONObject r = new JSONObject(json);
            JSONArray days = r.getJSONArray("dias");
            String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
            int i = 0;
            while (i < 7 && !days.getJSONObject(i).getString("data").equals(today)) i++;
            if (kind == Peso.class) return weight(c, w, h, r.getJSONArray("pesos"));
            if (kind == PesoDia.class) return daily(c, w, h, r.getJSONArray("pesagens"), today);
            if (kind == PesoSemana.class) return weekly(c, w, h, r.getJSONArray("semanas"));
            if (i == 7) return note(c, w, h, "Semana nova. Toque em ↻");
            return kind == Hoje.class ? today(c, w, h, days.getJSONObject(i)) : week(c, w, h, days, i, r);
        } catch (JSONException e) { return note(c, w, h, "Toque em ↻ para atualizar"); }
    }
    private static String note(Canvas c, int w, int h, String t) { text(c, t, w / 2f, h / 2f + 5, 14, MUTED, false, Paint.Align.CENTER, w - 28); return t; }

    private static String today(Canvas c, int w, int h, JSONObject day) throws JSONException {
        JSONObject goal = day.getJSONObject("meta"), ate = day.getJSONObject("comido");
        double left = goal.getDouble("kcal") - ate.getDouble("kcal");
        boolean narrow = w < 220;
        float size = narrow ? Math.min(w, h) - 28 : Math.min(h - 28, w * 0.42f), x = narrow ? (w - size) / 2 : 14, y = (h - size) / 2, st = size * 0.1f;
        RectF box = new RectF(x + st / 2, y + st / 2, x + size - st / 2, y + size - st / 2);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(st); p.setColor(TRACK);
        c.drawArc(box, 0, 360, false, p);
        double[] parts = split(ate);
        int[] colors = {CARB, PROT, FAT};
        double total = Math.max(goal.getDouble("kcal"), ate.getDouble("kcal")), at = -90;
        for (int i = 0; i < 3; i++) { double deg = total > 0 ? 360 * parts[i] / total : 0; p.setColor(colors[i]); c.drawArc(box, (float) at, (float) deg, false, p); at += deg; }
        float cx = x + size / 2, cy = y + size / 2;
        text(c, left >= 0 ? "faltam" : "passou", cx, cy - size * 0.17f, Math.max(10, size * 0.095f), MUTED, false, Paint.Align.CENTER, size);
        text(c, n(Math.abs(left)), cx, cy + size * 0.1f, size * 0.25f, left < 0 ? AMBER : TEXT, true, Paint.Align.CENTER, size - st * 3);
        text(c, "kcal", cx, cy + size * 0.24f, Math.max(10, size * 0.095f), MUTED, false, Paint.Align.CENTER, size);
        String say = (left >= 0 ? "Faltam " : "Passou ") + n(Math.abs(left)) + " calorias";
        String[] names = {"Proteína", "Carbo", "Gordura"}, keys = {"p", "c", "f"};
        int[] cs = {PROT, CARB, FAT};
        boolean talk = h >= 150; // embaixo fica o botão Falar
        float x0 = x + size + 16, x1 = w - 16, top = narrow ? 0 : 22, room = (h - top - (talk ? 56 : 12)) / 3;
        for (int i = 0; i < 3; i++) {
            double g = goal.getDouble(keys[i]), v = ate.getDouble(keys[i]);
            say += ", " + names[i] + " " + n(v) + " de " + n(g) + " gramas";
            if (narrow) continue;
            float yy = top + room * i, fs = Math.min(13, room * 0.42f), end = i == 0 ? x1 - 26 : x1;
            text(c, names[i], x0, yy + fs, fs, cs[i], true, Paint.Align.LEFT, (x1 - x0) * 0.6f);
            text(c, n(v) + "/" + n(g), end, yy + fs, fs, TEXT, false, Paint.Align.RIGHT, (x1 - x0) * 0.5f);
            bar(c, x0, yy + fs + 5, x1, 7, g > 0 ? (float) (v / g) : 0, cs[i]);
        }
        return say;
    }

    private static String week(Canvas c, int w, int h, JSONArray days, int today, JSONObject r) throws JSONException {
        double max = 1, saldo = r.getDouble("saldo"), adjust = r.getDouble("ajuste");
        for (int i = 0; i < 7; i++) { JSONObject d = days.getJSONObject(i); max = Math.max(max, Math.max(d.getJSONObject("meta").getDouble("kcal"), d.getJSONObject("comido").getDouble("kcal"))); }
        String head = Math.abs(saldo) < 30 ? "Na meta até aqui" : n(Math.abs(saldo)) + " kcal " + (saldo > 0 ? "acima" : "abaixo");
        text(c, head, 16, 27, 15, saldo > 30 ? AMBER : GOOD, true, Paint.Align.LEFT, w - 70);
        String tip = Math.abs(adjust) >= 20 ? "Para fechar: " + n(Math.abs(adjust)) + (adjust < 0 ? " a menos" : " a mais") + " por dia" : "";
        boolean showTip = h >= 130 && !tip.isEmpty();
        if (showTip) text(c, tip, 16, 44, 12, MUTED, false, Paint.Align.LEFT, w - 32);
        float top = showTip ? 54 : 38, bottom = h - 26, col = (w - 24f) / 7, bw = Math.min(col - 6, 30);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        for (int i = 0; i < 7; i++) {
            JSONObject d = days.getJSONObject(i), ate = d.getJSONObject("comido");
            float cx = 12 + col * (i + 0.5f), l = cx - bw / 2, rr = cx + bw / 2, gy = bottom - (float) (d.getJSONObject("meta").getDouble("kcal") / max) * (bottom - top);
            p.setColor(TRACK); c.drawRoundRect(l, gy, rr, bottom, 6, 6, p);
            double kcal = ate.getDouble("kcal");
            if (kcal > 0) {
                float ey = bottom - (float) (kcal / max) * (bottom - top), yy = bottom;
                Path clip = new Path(); clip.addRoundRect(l, ey, rr, bottom, 6, 6, Path.Direction.CW);
                c.save(); c.clipPath(clip);
                double[] parts = split(ate); int[] cs = {CARB, PROT, FAT};
                for (int k = 0; k < 3; k++) { float hh = (float) (parts[k] / kcal) * (bottom - ey); p.setColor(cs[k]); c.drawRect(l, yy - hh, rr, yy, p); yy -= hh; }
                c.restore();
            }
            p.setColor(0xA6FFFFFF); c.drawRect(l, gy - 1, rr, gy + 1, p);
            text(c, DAYS[i], cx, h - 10, 11.5f, i == today ? GOOD : MUTED, i == today, Paint.Align.CENTER, col);
        }
        return "Semana: " + head + ". " + tip;
    }

    private static String weight(Canvas c, int w, int h, JSONArray ws) throws JSONException {
        if (ws.length() == 0) return note(c, w, h, "Toque para registrar o peso");
        JSONObject cur = ws.getJSONObject(ws.length() - 1);
        String avg = kg(cur.getDouble("avg"), 1), delta = cur.isNull("delta") ? "" : (cur.getDouble("delta") > 0 ? "+" : cur.getDouble("delta") < 0 ? "−" : "") + kg(Math.abs(cur.getDouble("delta")), 2) + " kg";
        text(c, "Média da semana", 16, 26, 12, MUTED, false, Paint.Align.LEFT, w - 64);
        text(c, avg, 16, 60, 32, TEXT, true, Paint.Align.LEFT, w * 0.5f);
        text(c, delta, w - 16, 58, 16, cur.optDouble("delta", 0) > 0 ? AMBER : GOOD, true, Paint.Align.RIGHT, w * 0.45f);
        float top = 82, bottom = h - 26;
        if (bottom - top > 14) {
            double lo = 1e9, hi = -1e9;
            for (int i = 0; i < ws.length(); i++) { double a = ws.getJSONObject(i).getDouble("avg"); lo = Math.min(lo, a); hi = Math.max(hi, a); }
            double span = Math.max(hi - lo, 0.5);
            float col = (w - 24f) / Math.max(4, ws.length());
            Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
            for (int i = 0; i < ws.length(); i++) {
                JSONObject x = ws.getJSONObject(i);
                float y = top + (float) ((hi - x.getDouble("avg")) / span) * (bottom - top - 8), l = 12 + col * i;
                p.setColor(x.optDouble("delta", 0) > 0 ? AMBER : GOOD);
                c.drawRoundRect(l + 4, y, l + col - 4, y + 5, 2.5f, 2.5f, p);
                String m = x.getString("mon");
                text(c, m.substring(8) + "/" + m.substring(5, 7), l + col / 2, h - 10, 10.5f, MUTED, false, Paint.Align.CENTER, col);
            }
        }
        return "Peso médio da semana: " + avg + " quilos. " + delta;
    }

    // ---------- gráficos de peso (os mesmos do painel: FitWeightDay e FitWeightWeek) ----------
    /** Peso por dia: linha preenchida embaixo. O eixo é o calendário: dia sem pesagem vira um trecho mais longo. */
    private static String daily(Canvas c, int w, int h, JSONArray ps, String today) throws JSONException {
        int n = ps.length();
        if (n == 0) return note(c, w, h, "Toque para registrar o peso");
        JSONObject last = ps.getJSONObject(n - 1);
        String from = ps.getJSONObject(0).getString("date"), to = last.getString("date");
        String say = header(c, w, h, to.equals(today) ? "Peso de hoje" : "Peso em " + dm(to), last.getDouble("kg"), last.isNull("delta") ? null : last.getDouble("delta"), 1);
        double[] v = new double[n];
        for (int i = 0; i < n; i++) v[i] = ps.getJSONObject(i).getDouble("kg");
        Plot g = new Plot(c, w, h, v, 0.4);
        long first = day(from), span = day(to) - first;
        float[] x = new float[n], y = new float[n];
        for (int i = 0; i < n; i++) { x[i] = span == 0 ? (g.x0 + g.x1) / 2 : g.x0 + 5 + (g.x1 - g.x0 - 10) * (day(ps.getJSONObject(i).getString("date")) - first) / span; y[i] = g.y(v[i]); }
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setShader(new LinearGradient(0, g.top, 0, g.bottom, fade(GOOD, 0x73), fade(GOOD, 0x0F), Shader.TileMode.CLAMP));
        if (n == 1) { float s = Math.min(14, (g.bottom - y[0]) / 2); c.drawRoundRect(x[0] - s, y[0], x[0] + s, g.bottom, s, s, p); }
        else {
            Path line = new Path(), area = new Path();
            line.moveTo(x[0], y[0]); area.moveTo(x[0], g.bottom); area.lineTo(x[0], y[0]);
            for (int i = 1; i < n; i++) { line.lineTo(x[i], y[i]); area.lineTo(x[i], y[i]); }
            area.lineTo(x[n - 1], g.bottom); area.close();
            c.drawPath(area, p);
            p = new Paint(Paint.ANTI_ALIAS_FLAG);
            p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(2); p.setStrokeJoin(Paint.Join.ROUND); p.setStrokeCap(Paint.Cap.ROUND); p.setColor(GOOD);
            c.drawPath(line, p);
        }
        p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(GOOD);
        if (span > 0 && (g.x1 - g.x0) / span >= 7) for (int i = 0; i < n; i++) c.drawCircle(x[i], y[i], 2.2f, p);
        c.drawCircle(x[n - 1], y[n - 1], 4, p);
        p.setColor(fade(GOOD, 0x40)); c.drawCircle(x[n - 1], y[n - 1], 7.5f, p);
        if (n == 1) text(c, dm(to), x[0], h - 10, 10.5f, MUTED, false, Paint.Align.CENTER, 60);
        else { text(c, dm(from), g.x0, h - 10, 10.5f, MUTED, false, Paint.Align.LEFT, 60); text(c, dm(to), g.x1, h - 10, 10.5f, MUTED, false, Paint.Align.RIGHT, 60); }
        return say;
    }

    /** Peso por semana: uma barra com a média de cada semana. Semana sem pesagem fica vazia. */
    private static String weekly(Canvas c, int w, int h, JSONArray ws) throws JSONException {
        int all = ws.length();
        if (all == 0) return note(c, w, h, "Toque para registrar o peso");
        JSONObject cur = ws.getJSONObject(all - 1);
        String say = header(c, w, h, "Média da semana", cur.getDouble("avg"), cur.isNull("delta") ? null : cur.getDouble("delta"), 2);
        int n = Math.min(all, Math.max(2, (int) ((w - (Plot.wide(w, h) ? 60 : 28)) / 32f))), m = 0; // em widget estreito, só as mais novas
        double[] v = new double[n];
        for (int i = 0; i < n; i++) { JSONObject k = ws.getJSONObject(all - n + i); if (!k.isNull("avg")) v[m++] = k.getDouble("avg"); }
        Plot g = new Plot(c, w, h, java.util.Arrays.copyOf(v, m), 0.8);
        float col = Math.min((g.x1 - g.x0) / n, 64), left = (g.x0 + g.x1 - col * n) / 2, bw = col - 6;
        for (int i = 0; i < n; i++) {
            JSONObject k = ws.getJSONObject(all - n + i);
            float l = left + col * i + 3, cx = l + bw / 2;
            boolean now = i == n - 1;
            text(c, dm(k.getString("mon")), cx, h - 10, 10.5f, now ? GOOD : MUTED, now, Paint.Align.CENTER, col - 2);
            if (k.isNull("avg")) { text(c, "–", cx, g.bottom - 4, 11, MUTED, false, Paint.Align.CENTER, col); continue; }
            float y = g.y(k.getDouble("avg"));
            Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
            p.setShader(new LinearGradient(0, y, 0, g.bottom, now ? fade(GOOD, 0xE6) : fade(GOOD, 0x80), now ? fade(GOOD, 0x59) : fade(GOOD, 0x29), Shader.TileMode.CLAMP));
            c.drawRoundRect(l, y, l + bw, g.bottom, 6, 6, p);
            text(c, kg(k.getDouble("avg"), 1), cx, y - 5, 10.5f, TEXT, now, Paint.Align.CENTER, col - 1);
        }
        return say;
    }

    /** Título, peso e mudança. Em widget baixo cabe só uma linha, e o gráfico fica com o resto. */
    private static String header(Canvas c, int w, int h, String title, double v, Double delta, int digits) {
        String num = kg(v, 1), change = delta == null ? "" : (delta > 0 ? "+" : delta < 0 ? "−" : "") + kg(Math.abs(delta), digits) + " kg";
        int color = delta != null && delta > 0 ? AMBER : GOOD;
        if (Plot.tall(h)) {
            text(c, title, 16, 26, 12, MUTED, false, Paint.Align.LEFT, w - 64);
            text(c, num, 16, 60, 32, TEXT, true, Paint.Align.LEFT, w * 0.5f);
            text(c, change, w - 16, 58, 16, color, true, Paint.Align.RIGHT, w * 0.4f);
        } else {
            text(c, num + " kg", 14, 26, 17, TEXT, true, Paint.Align.LEFT, w - 62);
            if (w >= 200) text(c, change, w - 46, 26, 13, color, true, Paint.Align.RIGHT, w - 140);
        }
        return title + ": " + num + " quilos. " + change;
    }

    /** Área do gráfico e a escala: não começa no zero, para 100 g aparecerem, e as marcas dizem onde está (weightScale, em fit.ts). */
    private static final class Plot {
        final float x0, x1, top, bottom;
        private final double lo, hi;
        static boolean tall(int h) { return h >= 150; }
        static boolean wide(int w, int h) { return tall(h) && w >= 200; }
        Plot(Canvas c, int w, int h, double[] v, double below) {
            double min = 1e9, max = -1e9;
            for (double a : v) { min = Math.min(min, a); max = Math.max(max, a); }
            double range = Math.max(max - min, 0.8);
            lo = min - range * below; hi = max + range * 0.2;
            top = tall(h) ? 78 : 44; bottom = h - 26; x0 = wide(w, h) ? 44 : 14; x1 = w - 14;
            if (!wide(w, h)) return;
            double step = 20;
            int most = Math.max(2, Math.min(6, (int) ((bottom - top) / 16))); // sem uma marca em cima da outra
            for (double s : new double[]{0.2, 0.5, 1, 2, 5, 10}) if ((hi - lo) / s <= most) { step = s; break; }
            Paint p = new Paint();
            p.setColor(0x1FFFFFFF);
            for (long i = (long) Math.ceil(lo / step); i * step <= hi; i++) {
                float y = y(i * step);
                c.drawRect(x0, y - 0.5f, x1, y + 0.5f, p);
                text(c, kg(i * step, 1), x0 - 6, y + 3.5f, 10, MUTED, false, Paint.Align.RIGHT, 34);
            }
        }
        float y(double v) { return (float) (top + (hi - v) / (hi - lo) * (bottom - top)); }
    }
    private static String dm(String d) { return d.substring(8) + "/" + d.substring(5, 7); }
    private static long day(String d) { return java.time.LocalDate.parse(d).toEpochDay(); }

    // ---------- desenho ----------
    /** Calorias comidas divididas por macro (carbo, proteína, gordura), somando o total. */
    private static double[] split(JSONObject e) throws JSONException {
        double c = e.getDouble("c") * 4, p = e.getDouble("p") * 4, f = e.getDouble("f") * 9, s = c + p + f, k = e.getDouble("kcal");
        return s > 0 ? new double[]{k * c / s, k * p / s, k * f / s} : new double[]{k, 0, 0};
    }
    private static void bar(Canvas c, float x0, float y, float x1, float h, float v, int color) {
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(TRACK); c.drawRoundRect(x0, y, x1, y + h, h / 2, h / 2, p);
        p.setColor(color); if (v > 0) c.drawRoundRect(x0, y, x0 + Math.max(h, (x1 - x0) * Math.min(1, v)), y + h, h / 2, h / 2, p);
    }
    private static void text(Canvas c, String s, float x, float y, float size, int color, boolean bold, Paint.Align a, float max) {
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setTextSize(size); p.setColor(color); p.setTextAlign(a);
        p.setTypeface(Typeface.create("sans-serif-medium", bold ? Typeface.BOLD : Typeface.NORMAL));
        float w = p.measureText(s);
        if (w > max) p.setTextSize(size * max / w);
        c.drawText(s, x, y, p);
    }
    private static final Locale BR = new Locale("pt", "BR");
    private static String n(double v) { return NumberFormat.getIntegerInstance(BR).format(Math.round(v)); }
    private static String kg(double v, int d) { return String.format(BR, "%." + d + "f", v); }
}
