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
        String api = s.getString("api", ""), token = s.getString("token", "");
        if (api.isEmpty() || token.isEmpty()) return;
        try {
            HttpURLConnection h = (HttpURLConnection) new URL(api + "/api/resumo").openConnection();
            h.setConnectTimeout(10_000); h.setReadTimeout(15_000);
            h.setRequestProperty("Authorization", "Bearer " + token);
            if (h.getResponseCode() == 200) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                try (InputStream in = h.getInputStream()) { byte[] b = new byte[8192]; for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n); }
                s.edit().putString("resumo", out.toString("UTF-8")).commit();
            }
            h.disconnect();
        } catch (Exception e) { android.util.Log.w("Painel", "sem resumo: " + e); } // fica o último desenho
    }
}
