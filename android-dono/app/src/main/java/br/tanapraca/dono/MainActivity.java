package br.tanapraca.dono;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.os.Build;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import java.io.OutputStream;
import android.net.Uri;
import android.webkit.ValueCallback;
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
    private ValueCallback<Uri[]> escolha;

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        web = new WebView(this);
        web.setFitsSystemWindows(true);
        // faixa do relógio e da bateria em azul, para os ícones brancos aparecerem
        getWindow().getDecorView().setBackgroundColor(0xFF0057E0);
        getWindow().setStatusBarColor(0xFF0057E0);
        web.setBackgroundColor(0xFFFFFFFF);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE); // sempre a versão mais nova do painel
        web.addJavascriptInterface(new Arquivos(), "Praca"); // baixar e compartilhar banner
        web.setWebChromeClient(new WebChromeClient() { // permite as perguntas de confirmação e a escolha de fotos
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> retorno, FileChooserParams params) {
                if (escolha != null) escolha.onReceiveValue(null);
                escolha = retorno;
                try {
                    Intent i = params.createIntent();
                    if (params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                    startActivityForResult(i, 1);
                }
                catch (Exception e) { escolha = null; return false; }
                return true;
            }
        });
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

    /** Salva na pasta Downloads e, se pedido, abre a tela de compartilhar. Devolve "" ou o motivo do erro. */
    private class Arquivos {
        @JavascriptInterface
        public String salvar(String base64, String nome, String tipo, boolean compartilhar) {
            return guardar(base64, nome, tipo, compartilhar, null);
        }

        /** Compartilha o arquivo com um texto de legenda. */
        @JavascriptInterface
        public String mandar(String base64, String nome, String tipo, String texto) {
            return guardar(base64, nome, tipo, true, texto);
        }

        private String guardar(String base64, String nome, String tipo, boolean compartilhar, String texto) {
            if (Build.VERSION.SDK_INT < 29) return "Neste celular, abra o painel pelo Chrome para baixar.";
            if (!"image/jpeg".equals(tipo) && !"application/pdf".equals(tipo)) return "Tipo de arquivo não aceito.";
            try {
                ContentValues v = new ContentValues();
                v.put(MediaStore.Downloads.DISPLAY_NAME, nome.replaceAll("[^A-Za-z0-9._-]", "-"));
                v.put(MediaStore.Downloads.MIME_TYPE, tipo);
                Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                try (OutputStream s = getContentResolver().openOutputStream(u)) {
                    s.write(Base64.decode(base64, Base64.DEFAULT));
                }
                if (compartilhar) {
                    Intent i = new Intent(Intent.ACTION_SEND).setType(tipo).putExtra(Intent.EXTRA_STREAM, u)
                            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    if (texto != null) i.putExtra(Intent.EXTRA_TEXT, texto);
                    i.setClipData(android.content.ClipData.newRawUri("", u));
                    startActivity(Intent.createChooser(i, "Compartilhar").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
                }
                return "";
            } catch (Exception e) { return "Não deu para salvar o arquivo."; }
        }
    }

    @Override
    protected void onActivityResult(int pedido, int resultado, Intent dados) {
        if (pedido == 1 && escolha != null) {
            Uri[] fotos = WebChromeClient.FileChooserParams.parseResult(resultado, dados);
            // algumas galerias devolvem as fotos só na lista (ClipData)
            if (resultado == RESULT_OK && dados != null && dados.getClipData() != null) {
                fotos = new Uri[dados.getClipData().getItemCount()];
                for (int n = 0; n < fotos.length; n++) fotos[n] = dados.getClipData().getItemAt(n).getUri();
            }
            escolha.onReceiveValue(fotos);
            escolha = null;
        }
    }
}
