package br.tanapraca.dono;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** Janela do painel do dono. O painel em si vem da internet, então atualiza sozinho. */
public class MainActivity extends Activity {
    private static final String PAINEL = "https://lucaspaipal225-dotcom.github.io/tanapraca/painel.html";
    private WebView web;

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        web = new WebView(this);
        web.setFitsSystemWindows(true);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        web.setWebChromeClient(new WebChromeClient()); // permite as perguntas de confirmação
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest pedido) {
                Uri u = pedido.getUrl();
                if (u.toString().startsWith(PAINEL)) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignorado) { }
                return true; // WhatsApp e a Praça abrem fora do painel
            }
        });
        setContentView(web);
        web.loadUrl(PAINEL);
    }
}
