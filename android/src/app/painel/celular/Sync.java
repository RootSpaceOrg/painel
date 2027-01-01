package app.painel.celular;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** Busca o resumo da semana no servidor e redesenha os widgets: a cada 15 minutos (o mínimo do Android) e quando pedido. */
public class Sync extends JobService {
    private static final int EVERY = 1, NOW = 2;

    static void schedule(Context c) {
        JobScheduler js = c.getSystemService(JobScheduler.class);
        if (js.getPendingJob(EVERY) == null)
            js.schedule(new JobInfo.Builder(EVERY, new ComponentName(c, Sync.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPeriodic(15 * 60_000L).setPersisted(true).build());
    }
    static void now(Context c) {
        c.getSystemService(JobScheduler.class).schedule(new JobInfo.Builder(NOW, new ComponentName(c, Sync.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setMinimumLatency(300).setOverrideDeadline(3000).build());
    }

    @Override
    public boolean onStartJob(JobParameters p) {
        new Thread(() -> { fetch(this); Widgets.drawAll(this); jobFinished(p, false); }).start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters p) { return true; }

    private static void fetch(Context c) {
        SharedPreferences s = c.getSharedPreferences("painel", MODE_PRIVATE);
        String api = s.getString("api", ""), token = s.getString("token", ""), fin = s.getString("chaveFin", "");
        if (api.isEmpty()) return;
        try {
            if (!token.isEmpty()) { Answer a = ask(api + "/api/resumo", token, null); if (a.code == 200) s.edit().putString("resumo", a.body).commit(); }
        } catch (Exception e) { android.util.Log.w("Painel", "sem resumo: " + e); } // fica o último desenho
        if (fin.isEmpty()) return;
        try {
            Answer a = ask(api + "/api/financas/resumo", fin, null);
            // passou de 6 h da última leitura: pede ao servidor para ler o banco. É isto que mantém o extrato em dia sem ninguém abrir o app
            if (a.code == 200 && new org.json.JSONObject(a.body).optBoolean("atualizar") && ask(api + "/api/financas", fin, "{\"acao\":\"atualizar\"}").code == 200) a = ask(api + "/api/financas/resumo", fin, null);
            if (a.code == 200) s.edit().putString("resumoFin", a.body).commit();
            else if (a.code == 401) s.edit().remove("resumoFin").remove("chaveFin").commit(); // tiraram o acesso deste celular: os números somem
        } catch (Exception e) { android.util.Log.w("Painel", "sem finanças: " + e.getClass().getSimpleName()); }
    }

    private static final class Answer { int code; String body = ""; }
    private static Answer ask(String url, String token, String post) throws java.io.IOException {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        try {
            h.setConnectTimeout(10_000); h.setReadTimeout(post == null ? 15_000 : 32_000);
            h.setRequestProperty("Authorization", "Bearer " + token);
            if (post != null) {
                h.setDoOutput(true); h.setRequestProperty("Content-Type", "application/json");
                try (java.io.OutputStream o = h.getOutputStream()) { o.write(post.getBytes("UTF-8")); }
            }
            Answer a = new Answer();
            a.code = h.getResponseCode();
            if (a.code == 200) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                try (InputStream in = h.getInputStream()) { byte[] b = new byte[8192]; for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n); }
                a.body = out.toString("UTF-8");
            }
            return a;
        } finally { h.disconnect(); }
    }
}
