package app.painel.celular;

import static app.painel.celular.Widgets.*;

import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Shader;
import java.text.NumberFormat;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Widgets de finanças da tela inicial, um por assunto. Os números vêm prontos do servidor (/api/financas/resumo).
 * A tela inicial é vista por outras pessoas: os valores começam escondidos, e o olho mostra ou esconde em todos de uma vez.
 */
public final class FinWidgets {
    public static class Caixa extends Base { }
    public static class Fatura extends Base { }
    public static class Pagas extends Base { }
    public static class Gastos extends Base { }
    public static class Receber extends Base { }
    public static class Extrato extends Base { }
    public static class Futuros extends Base { }
    public static class Patrimonio extends Base { }
    public static class Renda extends Base { }
    public static class Carteira extends Base { }
    static final Class<?>[] ALL = {Caixa.class, Fatura.class, Pagas.class, Gastos.class, Receber.class, Extrato.class, Futuros.class, Patrimonio.class, Renda.class, Carteira.class};
    static boolean is(Class<?> k) { return k.getEnclosingClass() == FinWidgets.class; }
    static boolean invest(Class<?> k) { return k == Patrimonio.class || k == Renda.class || k == Carteira.class; }

    private static boolean show;
    private static final int IN = 0xFF6FDC8C, OUT = 0xFFFF9189; // dinheiro que entra e que sai: iguais em todo tema
    private static final String[] MONTHS = {"janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"};

    static String paint(Canvas c, int w, int h, Class<?> kind, boolean linked, String json, boolean values) {
        show = values;
        if (!linked) return note(c, w, h, "Abra " + (invest(kind) ? "Investimentos" : "Minha conta") + (narrow(w) ? "" : " no Painel e digite a frase"));
        String again = narrow(w) ? "Abra o Painel" : null; // sem ↻ no estreito
        if (json == null) return note(c, w, h, again != null ? again : "Toque em ↻ para buscar");
        try {
            JSONObject r = new JSONObject(json);
            boolean empty = r.isNull("saldo") && r.isNull("fatura") && r.getJSONArray("extrato").length() == 0 && r.getJSONObject("investido").getDouble("total") == 0;
            if (empty) return note(c, w, h, r.getBoolean("ligado") ? (again != null ? "Nada do banco ainda" : "Nada do banco ainda. Toque em ↻") : "Falta conectar o Itaú");
            if (kind == Caixa.class) return caixa(c, w, h, r);
            if (kind == Fatura.class) return fatura(c, w, h, r);
            if (kind == Pagas.class) return pagas(c, w, h, r.getJSONArray("historico"));
            if (kind == Gastos.class) return gastos(c, w, h, r);
            if (kind == Receber.class) return receber(c, w, h, r.getJSONObject("receber"));
            if (kind == Extrato.class) return extrato(c, w, h, r);
            if (kind == Futuros.class) return futuros(c, w, h, r.getJSONObject("previsto"));
            if (kind == Renda.class) return renda(c, w, h, r.getJSONObject("investido").getJSONObject("renda"));
            return kind == Patrimonio.class ? patrimonio(c, w, h, r.getJSONObject("investido")) : carteira(c, w, h, r.getJSONObject("investido"));
        } catch (JSONException e) { return note(c, w, h, again != null ? again : "Toque em ↻ para atualizar"); }
    }

    private static String caixa(Canvas c, int w, int h, JSONObject r) throws JSONException {
        JSONObject x = r.getJSONObject("caixa");
        double in = x.getDouble("entrou"), out = x.getDouble("saiu"), left = x.getDouble("sobra"), max = Math.max(1, Math.max(in, out));
        float y = head(c, w, h, (left < 0 ? "Saiu a mais em " : "Sobrou em ") + month(r.getString("mes"), w), money(Math.abs(left)), "", left < 0 ? OUT : IN);
        boolean saldo = h >= 200 && !r.isNull("saldo");
        float end = h - (saldo ? 34 : 12), room = Math.min(52, (end - y) / 2);
        row(c, w, y, room, "Entrou", money(in), (float) (in / max), IN, IN);
        row(c, w, y + room, room, "Saiu", money(out), (float) (out / max), OUT, OUT);
        if (saldo) text(c, "Saldo na conta: " + money(r.getDouble("saldo")), 16, h - 14, 12, MUTED, false, Paint.Align.LEFT, w - 32);
        return (left < 0 ? "Saiu a mais " : "Sobrou ") + money(Math.abs(left)) + ". Entrou " + money(in) + ", saiu " + money(out);
    }

    private static String fatura(Canvas c, int w, int h, JSONObject r) throws JSONException {
        if (r.isNull("fatura")) return note(c, w, h, "Nenhuma fatura ainda");
        JSONObject f = r.getJSONObject("fatura");
        double total = f.getDouble("total"), mine = f.getDouble("minha"), others = f.getDouble("outros");
        float y = head(c, w, h, narrow(w) && !f.isNull("vence") ? "Fatura " + dm(f.getString("vence")) : "Fatura de " + month(f.getString("ciclo"), w), money(total), narrow(w) || f.isNull("vence") ? "" : "vence " + dm(f.getString("vence")), TEXT), part = total > 0 ? (float) Math.max(0, Math.min(1, others / total)) : 0;
        float x0 = 16, x1 = w - 16, cut = x1 - (x1 - x0) * part, bh = h >= 150 ? 12 : 8;
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(GOOD); c.drawRoundRect(x0, y, Math.max(x0 + bh, cut - (part > 0 ? 1 : 0)), y + bh, bh / 2, bh / 2, p);
        if (part > 0) { p.setColor(AMBER); c.drawRoundRect(Math.min(cut + 1, x1 - bh), y, x1, y + bh, bh / 2, bh / 2, p); }
        float ly = y + bh + 18, half = (x1 - x0) / 2;
        if (ly < h - 4) {
            if (h < 130) { label(c, "Sua parte " + money(mine), x0, ly, GOOD, half); label(c, "De outros " + money(others), x0 + half, ly, AMBER, half); }
            else { label(c, "Sua parte", x0, ly, GOOD, half); label(c, "De outros", x0 + half, ly, AMBER, half);
            if (ly + 20 < h - 4) { text(c, money(mine), x0, ly + 20, 15, TEXT, true, Paint.Align.LEFT, half - 8); text(c, money(others), x0 + half, ly + 20, 15, TEXT, true, Paint.Align.LEFT, half - 8); } }
        }
        return "Fatura de " + month(f.getString("ciclo")) + ": " + money(total) + ". Sua parte " + money(mine) + ", de outros " + money(others);
    }

    private static String pagas(Canvas c, int w, int h, JSONArray ms) throws JSONException {
        int all = ms.length(), n = Math.min(all, Math.max(2, (w - 28) / 38));
        if (all == 0) return note(c, w, h, "Nenhuma fatura paga ainda");
        JSONObject cur = ms.getJSONObject(all - 1);
        float y = head(c, w, h, (narrow(w) ? "Faturas pagas" : "Faturas pagas em " + month(cur.getString("mes"))), money(cur.getDouble("faturas")), "", TEXT) + (show ? 10 : 0), bottom = h - 26, col = (w - 28f) / n, bw = Math.min(col - 8, 46);
        double max = 1;
        for (int i = all - n; i < all; i++) max = Math.max(max, ms.getJSONObject(i).getDouble("faturas"));
        for (int i = 0; i < n && bottom - y > 12; i++) {
            JSONObject m = ms.getJSONObject(all - n + i);
            double v = m.getDouble("faturas");
            boolean now = i == n - 1;
            float cx = 14 + col * (i + 0.5f), top = bottom - (float) (v / max) * (bottom - y);
            Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
            p.setColor(now ? GOOD : fade(GOOD, 0x73));
            c.drawRoundRect(cx - bw / 2, Math.min(top, bottom - 2), cx + bw / 2, bottom, 5, 5, p);
            if (show && v > 0) text(c, curto(v), cx, top - 4, 10, TEXT, now, Paint.Align.CENTER, col - 2);
            text(c, month(m.getString("mes")).substring(0, 3), cx, h - 10, 11, now ? TEXT : MUTED, now, Paint.Align.CENTER, col);
        }
        return "Faturas pagas neste mês: " + money(cur.getDouble("faturas"));
    }

    private static String gastos(Canvas c, int w, int h, JSONObject r) throws JSONException {
        JSONArray gs = r.getJSONArray("gastos");
        String mes = month(r.optString("gastos_mes", r.getString("mes")));
        float y = head(c, w, h, narrow(w) ? "Gastos de " + mes.substring(0, 3) : "Seus gastos em " + mes, money(r.getDouble("gasto_total")), "", TEXT);
        if (gs.length() == 0) { text(c, "Nada ainda", 16, y + 14, 13, MUTED, false, Paint.Align.LEFT, w - 32); return "Nenhum gasto neste mês ainda"; }
        int n = Math.min(gs.length(), Math.max(1, (int) ((h - 10 - y) / 27)));
        float room = Math.min(38, (h - 10 - y) / n);
        double max = gs.getJSONObject(0).getDouble("total");
        StringBuilder say = new StringBuilder("Seus gastos em " + mes + ": ").append(money(r.getDouble("gasto_total")));
        for (int i = 0; i < n; i++) {
            JSONObject g = gs.getJSONObject(i);
            row(c, w, y + room * i, room, g.getString("nome"), money(g.getDouble("total")), (float) (g.getDouble("total") / max), g.has("cor") ? Color.parseColor(g.getString("cor")) : GOOD);
            say.append(". ").append(g.getString("nome")).append(" ").append(money(g.getDouble("total")));
        }
        return say.toString();
    }

    private static String receber(Canvas c, int w, int h, JSONObject x) throws JSONException {
        JSONArray ps = x.getJSONArray("pessoas");
        int ask = x.getInt("palpites");
        String more = ask == 0 || narrow(w) ? "" : ask == 1 ? "1 Pix a confirmar" : ask + " Pix a confirmar";
        float y = head(c, w, h, narrow(w) ? "A receber" : "A receber de outras pessoas", money(x.getDouble("total")), more, TEXT) + 6;
        if (ps.length() == 0) { text(c, "Ninguém te deve nada", 16, y + 10, 13, MUTED, false, Paint.Align.LEFT, w - 32); return "Ninguém te deve nada"; }
        if (!show) { text(c, ps.length() == 1 ? "1 pessoa" : ps.length() + " pessoas", 16, y + 10, 13, MUTED, false, Paint.Align.LEFT, w - 32); return "A receber, valores escondidos"; }
        int n = Math.min(ps.length(), Math.max(1, (int) ((h - 8 - y) / 22)));
        float room = Math.min(30, (h - 8 - y) / n);
        StringBuilder say = new StringBuilder("A receber ").append(money(x.getDouble("total")));
        for (int i = 0; i < n; i++) {
            JSONObject p = ps.getJSONObject(i);
            line(c, w, y + room * i + 13, p.getString("quem"), money(p.getDouble("falta")), IN);
            say.append(". ").append(p.getString("quem")).append(" ").append(money(p.getDouble("falta")));
        }
        return say.toString();
    }

    /** Tudo: o total do mês com a parte das outras pessoas, para bater com o banco, e os últimos movimentos. */
    private static String extrato(Canvas c, int w, int h, JSONObject r) throws JSONException {
        JSONArray ms = r.getJSONArray("extrato");
        JSONObject t = r.getJSONObject("tudo");
        String mes = month(t.getString("mes")), total = money(t.getDouble("total"));
        float y = head(c, w, h, narrow(w) ? "Tudo em " + mes.substring(0, 3) : "Todos os gastos em " + mes, total, "", TEXT) + 6;
        if (ms.length() == 0) { text(c, "Nenhum movimento ainda", 16, y + 10, 13, MUTED, false, Paint.Align.LEFT, w - 32); return "Nenhum movimento ainda"; }
        if (!show) { text(c, "Toque no olho para mostrar", 16, y + 10, 13, MUTED, false, Paint.Align.LEFT, w - 32); return "Tudo em " + mes + ", valores escondidos"; }
        int n = Math.min(ms.length(), Math.max(1, (int) ((h - 8 - y) / 23)));
        float room = Math.min(34, (h - 8 - y) / n);
        for (int i = 0; i < n; i++) {
            JSONObject m = ms.getJSONObject(i);
            double v = m.getDouble("valor");
            float b = y + room * i + 13;
            if (!narrow(w)) text(c, dm(m.getString("data")), 16, b, 11, MUTED, false, Paint.Align.LEFT, 36);
            float used = measure((v > 0 ? "+" : "") + money(Math.abs(v)), 13, true), x = narrow(w) ? 16 : 54;
            text(c, cut(m.getString("nome"), 13, w - x - 12 - used - 16), x, b, 13, TEXT, false, Paint.Align.LEFT, w);
            text(c, (v > 0 ? "+" : "") + money(Math.abs(v)), w - 16, b, 13, m.optBoolean("neutro") ? TEXT : v > 0 ? IN : OUT, true, Paint.Align.RIGHT, w * 0.5f);
        }
        return "Gastos de todos em " + mes + ": " + total + ". Último movimento: " + ms.getJSONObject(0).getString("nome") + " " + money(Math.abs(ms.getJSONObject(0).getDouble("valor")));
    }

    /** Futuros: o que já se sabe que vai entrar (o que os outros devem) e sair (faturas e Pix agendado), mês a mês. */
    private static String futuros(Canvas c, int w, int h, JSONObject x) throws JSONException {
        JSONArray ms = x.getJSONArray("meses");
        double in = x.getDouble("entra"), out = x.getDouble("sai"), others = x.optDouble("sai_outros", 0), later = x.getDouble("sem_data"), max = 1;
        boolean thin = narrow(w), tall = h >= 150;
        String say = "Vai entrar " + money(in) + " e sair " + money(out) + (others > 0 ? ", sendo " + money(out - others) + " seus e " + money(others) + " de outras pessoas" : "");
        text(c, thin ? "Futuros" : "Futuros: entra e sai", 16, tall ? 26 : 22, 12, MUTED, false, Paint.Align.LEFT, titleRoom(w));
        float half = (w - 32) / 2f, y = tall ? 52 : 44;
        if (thin) { text(c, "+ " + money(in), 16, y, 16, IN, true, Paint.Align.LEFT, w - 32); text(c, "− " + money(out), 16, y + 21, 16, OUT, true, Paint.Align.LEFT, w - 32); y += 21; }
        else { text(c, "+ " + money(in), 16, y, tall ? 21 : 18, IN, true, Paint.Align.LEFT, half - 6); text(c, "− " + money(out), w - 16, y, tall ? 21 : 18, OUT, true, Paint.Align.RIGHT, half - 6); }
        if (others > 0 && h >= 150 && !thin) { label(c, "Sua parte " + money(out - others), 16, y + 20, OUT, half); label(c, "De outros " + money(others), 16 + half, y + 20, fade(OUT, 0x73), half); y += 20; }
        if (later > 0 && h >= (others > 0 ? 200 : 170) && !thin) { text(c, "Sem data combinada: " + money(later), 16, y + 19, 12, MUTED, false, Paint.Align.LEFT, w - 32); y += 19; }
        int n = Math.min(ms.length(), Math.max(2, (w - 28) / (thin ? 34 : 48)));
        if (n == 0) { text(c, thin ? "Nada marcado" : "Nada marcado para entrar ou sair", 16, y + 24, 13, MUTED, false, Paint.Align.LEFT, w - 32); return "Nada marcado para entrar ou sair"; }
        for (int i = 0; i < n; i++) max = Math.max(max, Math.max(ms.getJSONObject(i).getDouble("entra"), ms.getJSONObject(i).getDouble("sai")));
        boolean nums = show && !thin && h >= 190;
        float top = y + (nums ? 24 : 12), bottom = h - 26, col = (w - 28f) / n, bw = Math.min((col - 8) / 2, 22);
        for (int i = 0; i < n; i++) {
            JSONObject m = ms.getJSONObject(i);
            float cx = 14 + col * (i + 0.5f);
            if (bottom - top > 10) {
                column(c, cx - bw - 1, bw, top, bottom, m.getDouble("entra"), max, IN, nums);
                double all = m.getDouble("sai"), part = m.optDouble("sai_outros", 0);
                column(c, cx + 1, bw, top, bottom, all, max, part > 0 ? fade(OUT, 0x73) : OUT, nums); // a parte dos outros em cima, mais apagada
                if (part > 0) column(c, cx + 1, bw, top, bottom, all - part, max, OUT, false);
                text(c, month(m.getString("mes")).substring(0, 3), cx, h - 10, 11, i == 0 ? TEXT : MUTED, i == 0, Paint.Align.CENTER, col);
            }
            say += ". " + month(m.getString("mes")) + ": entra " + money(m.getDouble("entra")) + ", sai " + money(m.getDouble("sai"));
        }
        return say;
    }
    private static void column(Canvas c, float x, float bw, float top, float bottom, double v, double max, int color, boolean num) {
        if (v <= 0) return;
        float t = Math.min(bottom - 2, bottom - (float) (v / max) * (bottom - top));
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(color); c.drawRoundRect(x, t, x + bw, bottom, 4, 4, p);
        if (num) text(c, v >= 1000 ? String.format(BR, "%.1fk", v / 1000) : String.valueOf(Math.round(v)), x + bw / 2, t - 4, 9.5f, TEXT, false, Paint.Align.CENTER, bw + 2);
    }

    private static String patrimonio(Canvas c, int w, int h, JSONObject x) throws JSONException {
        JSONArray ps = x.getJSONArray("linha");
        int n = ps.length();
        if (n == 0) return note(c, w, h, "Nenhum investimento ainda");
        double[] v = new double[n];
        double lo = 1e18, hi = -1e18;
        for (int i = 0; i < n; i++) { v[i] = ps.getJSONObject(i).getDouble("total"); lo = Math.min(lo, v[i]); hi = Math.max(hi, v[i]); }
        double ch = v[n - 1] - v[0];
        // com dois dias da carteira guardados, mostra só a valorização; antes disso, a mudança do total, sem cor porque inclui aplicações
        JSONObject g = x.optJSONObject("ganho");
        if (g != null) ch = g.getDouble("preco");
        String change = n < 2 ? "" : (ch > 0 ? "+ " : ch < 0 ? "− " : "") + money(Math.abs(ch), Math.abs(ch) < 10_000);
        float top = head(c, w, h, "Total investido", money(v[n - 1]), narrow(w) ? "" : change, TEXT, g == null || ch == 0 ? MUTED : ch > 0 ? IN : OUT), bottom = h - 26, x0 = 16, x1 = w - 16;
        if (bottom - top < 10) return "Total investido: " + money(v[n - 1]);
        double span = Math.max(hi - lo, hi * 0.02); lo -= span * 0.35; hi += span * 0.1;
        String from = ps.getJSONObject(0).getString("data"), to = ps.getJSONObject(n - 1).getString("data");
        long first = day(from), days = day(to) - first;
        float[] px = new float[n], py = new float[n];
        for (int i = 0; i < n; i++) { px[i] = days == 0 ? (x0 + x1) / 2 : x0 + 4 + (x1 - x0 - 8) * (day(ps.getJSONObject(i).getString("data")) - first) / days; py[i] = (float) (top + (hi - v[i]) / (hi - lo) * (bottom - top)); }
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setShader(new LinearGradient(0, top, 0, bottom, fade(GOOD, 0x73), fade(GOOD, 0x0F), Shader.TileMode.CLAMP));
        if (n == 1) c.drawRoundRect(px[0] - 14, py[0], px[0] + 14, bottom, 12, 12, p);
        else {
            Path ln = new Path(), area = new Path();
            ln.moveTo(px[0], py[0]); area.moveTo(px[0], bottom); area.lineTo(px[0], py[0]);
            for (int i = 1; i < n; i++) { ln.lineTo(px[i], py[i]); area.lineTo(px[i], py[i]); }
            area.lineTo(px[n - 1], bottom); area.close();
            c.drawPath(area, p);
            p = new Paint(Paint.ANTI_ALIAS_FLAG);
            p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(2); p.setStrokeJoin(Paint.Join.ROUND); p.setStrokeCap(Paint.Cap.ROUND); p.setColor(GOOD);
            c.drawPath(ln, p);
        }
        p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(GOOD); c.drawCircle(px[n - 1], py[n - 1], 4, p);
        p.setColor(fade(GOOD, 0x40)); c.drawCircle(px[n - 1], py[n - 1], 7.5f, p);
        if (n == 1) text(c, dm(to), px[0], h - 10, 10.5f, MUTED, false, Paint.Align.CENTER, 60);
        else { text(c, dm(from), x0, h - 10, 10.5f, MUTED, false, Paint.Align.LEFT, 60); text(c, dm(to), x1, h - 10, 10.5f, MUTED, false, Paint.Align.RIGHT, 60); }
        return "Total investido: " + money(v[n - 1]) + (g == null ? "" : (ch < 0 ? ". Perdeu " : ". Valorizou ") + money(Math.abs(ch)) + " desde " + dm(g.getString("desde")));
    }

    /** Renda: o que os investimentos pagaram na conta, mês a mês. O número grande é a média dos meses completos. */
    private static String renda(Canvas c, int w, int h, JSONObject x) throws JSONException {
        JSONArray ms = x.getJSONArray("meses");
        int all = ms.length(), n = Math.min(all, Math.max(3, (w - 28) / (narrow(w) ? 26 : 27)));
        if (x.getDouble("total") <= 0 || n == 0) return note(c, w, h, "Nenhum rendimento ainda");
        boolean avg = !x.isNull("media");
        String big = money(avg ? x.getDouble("media") : x.getDouble("total"));
        float y = head(c, w, h, narrow(w) ? "Renda por mês" : avg ? "Renda por mês, em média" : "Renda em 12 meses", big, narrow(w) ? "" : money(x.getDouble("total"), false) + "/ano", IN), bottom = h - 26, col = (w - 28f) / n, bw = Math.min(col - 6, 30);
        boolean nums = show && col >= 30 && h >= 190;
        if (nums) y += 8;
        double max = 1;
        for (int i = all - n; i < all; i++) max = Math.max(max, ms.getJSONObject(i).getDouble("total"));
        StringBuilder say = new StringBuilder(avg ? "Renda por mês, em média " : "Renda em 12 meses ").append(big);
        for (int i = 0; i < n && bottom - y > 12; i++) {
            JSONObject m = ms.getJSONObject(all - n + i);
            double v = m.getDouble("total");
            boolean now = i == n - 1;
            float cx = 14 + col * (i + 0.5f);
            column(c, cx - bw / 2, bw, y, bottom, v, max, now ? IN : fade(IN, 0x8C), nums);
            text(c, month(m.getString("mes")).substring(0, col < 24 ? 1 : 3), cx, h - 10, 11, now ? TEXT : MUTED, now, Paint.Align.CENTER, col);
            if (i >= n - 3) say.append(". ").append(month(m.getString("mes"))).append(" ").append(money(v));
        }
        return say.toString();
    }

    private static String carteira(Canvas c, int w, int h, JSONObject x) throws JSONException {
        JSONArray ts = x.getJSONArray("tipos");
        double total = x.getDouble("total");
        if (ts.length() == 0) return note(c, w, h, "Nenhum investimento ainda");
        text(c, narrow(w) ? "Categorias" : "Investimentos por categoria", 16, 26, 12, MUTED, false, Paint.Align.LEFT, titleRoom(w));
        float y = 42;
        int n = Math.min(ts.length(), Math.max(1, (int) ((h - 10 - y) / 27)));
        float room = Math.min(40, (h - 10 - y) / n);
        double max = ts.getJSONObject(0).getDouble("total");
        StringBuilder say = new StringBuilder("Investimentos por categoria");
        for (int i = 0; i < n; i++) {
            JSONObject t = ts.getJSONObject(i);
            double v = t.getDouble("total");
            String pct = Math.round(v / total * 100) + "%";
            row(c, w, y + room * i, room, t.getString("nome"), show && w >= 200 ? money(v) + "  " + pct : pct, (float) (v / max), t.has("cor") ? Color.parseColor(t.getString("cor")) : GOOD);
            say.append(". ").append(t.getString("nome")).append(" ").append(pct);
        }
        return say.toString();
    }

    // ---------- peças ----------
    /** Título, valor grande e um complemento à direita. Devolve onde o resto começa. Os dois botões moram no canto de cima. */
    private static float head(Canvas c, int w, int h, String title, String big, String side, int color) { return head(c, w, h, title, big, side, color, MUTED); }
    private static float head(Canvas c, int w, int h, String title, String big, String side, int color, int ink) {
        boolean tall = h >= 150;
        text(c, title, 16, tall ? 26 : 22, 12, MUTED, false, Paint.Align.LEFT, titleRoom(w));
        float bw = Math.min(w - 32 - (side.isEmpty() ? 0 : Math.min(w * 0.38f, measure(side, 13, false) + 12)), 400);
        text(c, big, 16, tall ? 60 : 47, tall ? 28 : 20, color, true, Paint.Align.LEFT, bw);
        text(c, side, w - 16, tall ? 58 : 46, 13, ink, false, Paint.Align.RIGHT, w * 0.36f);
        return tall ? 78 : 58;
    }
    private static void row(Canvas c, int w, float y, float room, String name, String value, float part, int color) { row(c, w, y, room, name, value, part, color, TEXT); }
    private static void row(Canvas c, int w, float y, float room, String name, String value, float part, int color, int ink) {
        float fs = Math.min(13, room * 0.44f), used = measure(value, fs, true);
        text(c, cut(name, fs, w - 44 - used), 16, y + fs, fs, TEXT, false, Paint.Align.LEFT, w);
        text(c, value, w - 16, y + fs, fs, ink, true, Paint.Align.RIGHT, w * 0.62f);
        bar(c, 16, y + fs + 5, w - 16, Math.min(6, room * 0.18f), part, color);
    }
    private static void line(Canvas c, int w, float b, String name, String value, int color) {
        text(c, cut(name, 13, w - 44 - measure(value, 13, true)), 16, b, 13, TEXT, false, Paint.Align.LEFT, w);
        text(c, value, w - 16, b, 13, color, true, Paint.Align.RIGHT, w * 0.5f);
    }
    private static void label(Canvas c, String s, float x, float y, int color, float max) {
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(color); c.drawRoundRect(x, y - 8, x + 8, y, 2.5f, 2.5f, p);
        text(c, s, x + 13, y, 12, MUTED, false, Paint.Align.LEFT, max - 18);
    }
    private static float measure(String s, float size, boolean bold) { return font(size, bold).measureText(s); }
    /** Nome comprido termina em reticências, em vez de encolher a letra. */
    private static String cut(String s, float size, float max) {
        Paint p = font(size, false);
        if (p.measureText(s) <= max) return s;
        int n = p.breakText(s, true, Math.max(0, max - p.measureText("…")), null);
        return s.substring(0, n).trim() + "…";
    }
    private static String money(double v) { return money(v, Math.abs(v) < 10_000); }
    private static String money(double v, boolean cents) {
        if (!show) return "R$ •••";
        NumberFormat f = NumberFormat.getNumberInstance(BR);
        f.setMinimumFractionDigits(cents ? 2 : 0); f.setMaximumFractionDigits(cents ? 2 : 0);
        return "R$ " + f.format(v);
    }
    private static String curto(double v) { return v >= 1000 ? String.format(BR, v >= 10_000 ? "%.0f mil" : "%.1f mil", v / 1000) : String.valueOf(Math.round(v)); }
    /** Estreito como dois ícones: some o ↻ (o olho toma o lugar dele) e os títulos encurtam. */
    static boolean narrow(int w) { return w < 200; }
    private static float titleRoom(int w) { return narrow(w) ? w - 64 : w - 112; }
    private static String month(String m, int w) { return narrow(w) ? month(m).substring(0, 3) : month(m); }
    private static String month(String m) { return MONTHS[Integer.parseInt(m.substring(5, 7)) - 1]; }
}
