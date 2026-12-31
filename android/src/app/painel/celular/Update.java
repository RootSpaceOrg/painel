package app.painel.celular;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Scanner;
import org.json.JSONObject;

/** Atualização de dentro do app: pergunta ao servidor qual é a versão, baixa com a chave do aparelho e instala. O Android só aceita se a assinatura for a mesma. */
public class Update extends BroadcastReceiver {
    private static volatile boolean busy;

    private static PackageInfo info(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0); } catch (PackageManager.NameNotFoundException e) { throw new IllegalStateException(e); }
    }
    static String name(Context c) { return info(c).versionName; }

    private static HttpURLConnection get(Context c, String path) throws IOException {
        SharedPreferences s = c.getSharedPreferences("painel", Context.MODE_PRIVATE);
        String api = s.getString("api", ""), token = s.getString("token", "");
        if (api.isEmpty() || token.isEmpty()) throw new IOException("sem chave");
        HttpURLConnection h = (HttpURLConnection) new URL(api + path).openConnection();
        h.setConnectTimeout(10_000); h.setReadTimeout(30_000);
        h.setRequestProperty("Authorization", "Bearer " + token);
        if (h.getResponseCode() != 200) { h.disconnect(); throw new IOException("resposta " + h.getResponseCode()); }
        return h;
    }
    private static JSONObject latest(Context c) throws Exception {
        try (InputStream in = get(c, "/api/app").getInputStream(); Scanner s = new Scanner(in, "UTF-8").useDelimiter("\\A")) { return new JSONObject(s.next()); }
    }

    /** Ao abrir o app: se houver versão nova, a tela mostra o aviso. */
    static void look(Context c) {
        if (busy) return;
        new Thread(() -> {
            try { JSONObject v = latest(c); if (v.getLong("codigo") > info(c).getLongVersionCode()) MainActivity.tell("painelVersao", v.getString("versao")); }
            catch (Exception e) { android.util.Log.w("Painel", "sem versao: " + e); }
        }).start();
    }

    static void install(Activity a) {
        if (!a.getPackageManager().canRequestPackageInstalls()) { // só na primeira vez
            MainActivity.tell("painelPasso", "", "Ligue \"Permitir desta fonte\", volte e toque em Atualizar de novo.");
            a.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + a.getPackageName())));
            return;
        }
        if (busy) return;
        busy = true;
        MainActivity.tell("painelPasso", "Baixando…");
        Context c = a.getApplicationContext();
        new Thread(() -> {
            try { download(c); }
            catch (Exception e) { android.util.Log.w("Painel", "atualizacao: " + e); fail("Não deu para baixar. Confira a internet e tente de novo."); }
        }).start();
    }
    private static void fail(String why) { busy = false; MainActivity.tell("painelPasso", "", why); }

    private static void download(Context c) throws Exception {
        JSONObject v = latest(c);
        PackageInstaller pi = c.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        p.setAppPackageName(c.getPackageName());
        if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        int id = pi.createSession(p);
        try (PackageInstaller.Session s = pi.openSession(id)) {
            MessageDigest sha = MessageDigest.getInstance("SHA-256");
            try (InputStream in = get(c, "/api/app/apk").getInputStream(); OutputStream out = s.openWrite("painel.apk", 0, -1)) {
                byte[] b = new byte[65536];
                for (int n; (n = in.read(b)) > 0; ) { out.write(b, 0, n); sha.update(b, 0, n); }
                s.fsync(out);
            }
            StringBuilder hex = new StringBuilder();
            for (byte x : sha.digest()) hex.append(String.format("%02x", x));
            if (!hex.toString().equals(v.getString("sha256"))) { s.abandon(); throw new IOException("arquivo incompleto"); }
            MainActivity.tell("painelPasso", "Instalando…");
            int f = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0); // o Android preenche o resultado
            s.commit(PendingIntent.getBroadcast(c, id, new Intent(c, Update.class), f).getIntentSender());
        }
    }

    /** Resultado da instalação, ou o aviso de que a versão nova já entrou (redesenha os widgets). */
    @SuppressWarnings("deprecation")
    @Override
    public void onReceive(Context c, Intent i) {
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(i.getAction())) { Widgets.drawAll(c); Sync.schedule(c); Sync.now(c); return; }
        int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            busy = false;
            MainActivity.tell("painelPasso", "", "Confirme a instalação na janela do Android.");
            Intent ask = i.getParcelableExtra(Intent.EXTRA_INTENT);
            if (ask != null) c.startActivity(ask.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } else if (st != PackageInstaller.STATUS_SUCCESS) {
            android.util.Log.w("Painel", "instalacao: " + st + " " + i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
            fail(st == PackageInstaller.STATUS_FAILURE_ABORTED ? "Instalação cancelada." : "O Android não aceitou a instalação. Tente de novo.");
        }
    }
}
