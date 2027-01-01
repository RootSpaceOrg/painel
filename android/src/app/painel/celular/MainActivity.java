package app.painel.celular;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.IOException;

/** A tela é a mesma da Academia do painel (app/src/mobile), servida de dentro do app. */
public class MainActivity extends Activity {
    private static final String HOST = "app.painel.invalid"; // nunca sai para a internet: atendido em shouldInterceptRequest
    private WebView web;
    private String open; // atalho pedido por um widget antes de a tela ficar pronta
    private boolean ready;
    private java.util.function.Consumer<Boolean> blur;
    private static MainActivity now;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(0); // o papel de parede aparece por trás (styles.xml)
        web.getSettings().setTextZoom(Math.min(130, Math.round(getResources().getConfiguration().fontScale * 100)));
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (!HOST.equals(u.getHost())) return null;
                String path = u.getPath().substring(1), type = path.endsWith(".js") ? "text/javascript" : path.endsWith(".css") ? "text/css" : "text/html";
                try { return new WebResourceResponse(type, "utf-8", getAssets().open(path)); }
                catch (IOException e) { return new WebResourceResponse("text/plain", "utf-8", 404, "Nao existe", null, null); }
            }
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !HOST.equals(r.getUrl().getHost()); }
        });
        web.addJavascriptInterface(new Bridge(), "PainelApp");
        // a partir do Android 15 a janela vai de borda a borda: o conteúdo foge das barras e do teclado
        if (Build.VERSION.SDK_INT >= 30) web.setOnApplyWindowInsetsListener((v, in) -> {
            android.graphics.Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            ((android.view.View) v.getParent()).setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsets.CONSUMED;
        });
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        setContentView(web);
        glass();
        open = getIntent().getStringExtra("abrir");
        Glass.place(this, getIntent());
        web.loadUrl("https://" + HOST + "/mobile.html");
        Sync.schedule(this);
    }

    @Override
    protected void onNewIntent(Intent i) { super.onNewIntent(i); open = i.getStringExtra("abrir"); Glass.place(this, i); runShortcut(); }

    /** Papel de parede desfocado e escurecido por igual. Sem desfoque (Android antigo, economia de bateria), escurece mais. */
    private void glass() {
        android.view.View back = (android.view.View) web.getParent();
        back.setBackgroundColor(0xB3101012);
        if (Build.VERSION.SDK_INT < 31) return;
        getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_BLUR_BEHIND);
        android.view.WindowManager.LayoutParams p = getWindow().getAttributes();
        p.setBlurBehindRadius(70);
        getWindow().setAttributes(p);
        blur = on -> back.setBackgroundColor(on ? 0x8C101012 : 0xB3101012);
        getWindowManager().addCrossWindowBlurEnabledListener(blur);
    }

    // o desfoque dos widgets lê o papel de parede: primeiro fotos (janela do Android), depois arquivos (tela de ajustes)
    private void askFiles() { if (!Glass.files()) settings(android.provider.Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION); }
    private void settings(String screen) { startActivity(new Intent(screen, Uri.parse("package:" + getPackageName()))); }
    @Override
    public void onRequestPermissionsResult(int code, String[] what, int[] got) {
        if (Glass.photos(this)) askFiles();
        else if (got.length > 0 && !shouldShowRequestPermissionRationale(Glass.PHOTOS)) settings(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS); // o Android não pergunta mais
    }

    /** Conta à tela o que mudou. */
    static void tell(String fn, String... args) {
        MainActivity a = now;
        if (a == null) return;
        StringBuilder js = new StringBuilder("window." + fn + "&&window." + fn + "(");
        for (int i = 0; i < args.length; i++) js.append(i > 0 ? "," : "").append(org.json.JSONObject.quote(args[i]));
        a.runOnUiThread(() -> a.web.evaluateJavascript(js.append(")").toString(), null));
    }

    private void runShortcut() {
        if (!ready || open == null) return;
        if (java.util.Arrays.asList("peso", "refeicao", "conta", "investe").contains(open)) web.evaluateJavascript("window.painelAbrir('" + open + "')", null);
        open = null;
    }

    @Override protected void onResume() { super.onResume(); web.onResume(); now = this; Update.look(this); tell("painelVidro", Glass.state(this)); tell("painelCores"); }
    @Override protected void onDestroy() { if (now == this) now = null; if (blur != null) getWindowManager().removeCrossWindowBlurEnabledListener(blur); super.onDestroy(); }
    @Override protected void onPause() { super.onPause(); web.onPause(); Sync.now(this); } // saiu do app: os widgets acompanham

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() { web.evaluateJavascript("!!(window.painelVoltar&&window.painelVoltar())", r -> { if (!"true".equals(r)) moveTaskToBack(true); }); }

    static Intent claude(Context c) {
        Intent i = c.getPackageManager().getLaunchIntentForPackage("com.anthropic.claude");
        return i != null ? i : new Intent(Intent.ACTION_VIEW, Uri.parse("https://claude.ai/new")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    }

    private class Bridge {
        @JavascriptInterface
        public void chave(String api, String token) {
            getSharedPreferences("painel", MODE_PRIVATE).edit().putString("api", api).putString("token", token).remove("resumo").apply();
            Widgets.drawAll(MainActivity.this);
            Sync.now(MainActivity.this);
        }
        /** Chave das finanças, separada da dieta. Vazia: esquece também os números guardados para os widgets. */
        @JavascriptInterface
        public void chaveFinancas(String token) {
            getSharedPreferences("painel", MODE_PRIVATE).edit().putString("chaveFin", token).remove("resumoFin").commit();
            Widgets.drawAll(MainActivity.this);
            Sync.now(MainActivity.this);
        }
        @JavascriptInterface
        public String valores() { return Widgets.values(MainActivity.this) ? "1" : ""; }
        @JavascriptInterface
        public void mostrarValores(boolean sim) { Widgets.showValues(MainActivity.this, sim); }
        @JavascriptInterface
        public void pronto() { runOnUiThread(() -> { ready = true; runShortcut(); Update.look(MainActivity.this); }); }
        /** Cores dos gráficos (Theme): "papel", as cinco cores ou vazio. */
        @JavascriptInterface
        public void tema(String cores) { Theme.save(MainActivity.this, cores); Widgets.drawAll(MainActivity.this); }
        @JavascriptInterface
        public String papel() { return Theme.describe(MainActivity.this); }
        @JavascriptInterface
        public String vidro() { return Glass.state(MainActivity.this); }
        @JavascriptInterface
        public void ligarVidro() { runOnUiThread(() -> { if (Glass.photos(MainActivity.this)) askFiles(); else requestPermissions(new String[]{Glass.PHOTOS}, 1); }); }
        @JavascriptInterface
        public String versao() { return Update.name(MainActivity.this); }
        @JavascriptInterface
        public void atualizar() { Update.install(MainActivity.this); }
        @JavascriptInterface
        public void abrirClaude() { runOnUiThread(() -> { try { startActivity(claude(MainActivity.this)); } catch (ActivityNotFoundException ignored) { } }); }
    }
}
