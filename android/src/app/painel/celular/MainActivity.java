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

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(0xFF07161A);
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
        ((android.view.View) web.getParent()).setBackgroundColor(0xFF0C2A30);
        open = getIntent().getStringExtra("abrir");
        web.loadUrl("https://" + HOST + "/mobile.html");
        Sync.schedule(this);
    }

    @Override
    protected void onNewIntent(Intent i) { super.onNewIntent(i); open = i.getStringExtra("abrir"); runShortcut(); }

    private void runShortcut() {
        if (!ready || open == null) return;
        web.evaluateJavascript("window.painelAbrir('" + ("peso".equals(open) ? "peso" : "refeicao") + "')", null);
        open = null;
    }

    @Override protected void onResume() { super.onResume(); web.onResume(); }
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
        @JavascriptInterface
        public void pronto() { runOnUiThread(() -> { ready = true; runShortcut(); }); }
        @JavascriptInterface
        public void abrirClaude() { runOnUiThread(() -> { try { startActivity(claude(MainActivity.this)); } catch (ActivityNotFoundException ignored) { } }); }
    }
}
