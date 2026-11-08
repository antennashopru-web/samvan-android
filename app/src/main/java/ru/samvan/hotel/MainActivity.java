package ru.samvan.hotel;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

// Приложение SAMVAN: сайт samvan.online в полноэкранном WebView.
// Ссылки на сайт и оплату ЮKassa открываются внутри, остальное — во внешних приложениях.
public class MainActivity extends Activity {
    private static final String HOME = "https://samvan.online/";
    private static final int DARK = 0xFF23372E;
    private static final int BACKGROUND = 0xFFF6F1E9;

    private WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        Window window = getWindow();
        window.setStatusBarColor(DARK);
        window.setNavigationBarColor(DARK);

        web = new WebView(this);
        web.setBackgroundColor(BACKGROUND);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setUserAgentString(s.getUserAgentString() + " SamvanApp/" + BuildConfig.VERSION_NAME);

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(web, true);

        // Мост для сайта: window.SamvanApp.checkUpdate() — кнопка «Проверить обновления», version() — номер версии.
        web.addJavascriptInterface(new Bridge(), "SamvanApp");

        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new Client());
        web.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String ua, String disposition, String mime, long length) {
                openExternal(Uri.parse(url));
            }
        });

        Uri link = getIntent().getData();
        if (state != null) {
            web.restoreState(state);
        } else if (link != null && isInternal(link)) {
            web.loadUrl(link.toString());
        } else {
            web.loadUrl(HOME);
        }

        // Автообновление из GitHub Releases: не чаще раза в 6 часов, через пару секунд после запуска.
        web.postDelayed(() -> Updater.check(this, false), 3000);
    }

    @Override
    protected void onResume() {
        super.onResume();
        // Пользователь вернулся из настроек с разрешением «Установка неизвестных приложений».
        Updater.resume(this);
    }

    private class Bridge {
        @JavascriptInterface
        public void checkUpdate() {
            runOnUiThread(() -> Updater.check(MainActivity.this, true));
        }

        @JavascriptInterface
        public String version() {
            return BuildConfig.VERSION_NAME;
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        Uri link = intent.getData();
        if (link != null && isInternal(link)) web.loadUrl(link.toString());
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK && web.canGoBack()) {
            web.goBack();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    private static boolean isInternal(Uri uri) {
        String scheme = uri.getScheme();
        String host = uri.getHost();
        if (host == null || !("https".equals(scheme) || "http".equals(scheme))) return false;
        return host.equals("samvan.online") || host.endsWith(".samvan.online")
                || host.endsWith("yookassa.ru") || host.endsWith("yoomoney.ru");
    }

    private void openExternal(Uri uri) {
        try {
            Intent intent = "intent".equals(uri.getScheme())
                    ? Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME)
                    : new Intent(Intent.ACTION_VIEW, uri);
            intent.addCategory(Intent.CATEGORY_BROWSABLE);
            startActivity(intent);
        } catch (ActivityNotFoundException | java.net.URISyntaxException e) {
            // Нет приложения для такой ссылки — остаёмся на месте.
        }
    }

    private class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (isInternal(uri)) return false;
            openExternal(uri);
            return true;
        }

        @Override
        public void onPageStarted(WebView view, String url, Bitmap favicon) {
            view.setVisibility(View.VISIBLE);
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (!request.isForMainFrame()) return;
            String retry = request.getUrl().toString().replace("'", "%27");
            view.loadDataWithBaseURL(null, OFFLINE.replace("{url}", retry), "text/html", "utf-8", null);
        }
    }

    private static final String OFFLINE = "<!doctype html><html lang=ru><meta name=viewport content='width=device-width,initial-scale=1'>"
            + "<body style=\"margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#23372e;color:#f6f1e9;"
            + "font-family:Georgia,serif;text-align:center\"><div style='padding:32px'>"
            + "<p style='letter-spacing:.3em;font:600 12px sans-serif;color:#d9b779'>SAMVAN</p>"
            + "<h1 style='font-weight:400;font-size:34px;margin:12px 0'>Нет соединения</h1>"
            + "<p style='font:15px/1.5 sans-serif;opacity:.8'>Проверьте интернет и попробуйте ещё раз.</p>"
            + "<button onclick=\"location.href='{url}'\" style='margin-top:20px;border:0;border-radius:999px;padding:14px 28px;"
            + "background:#b8673f;color:#fff;font:600 15px sans-serif'>Обновить</button></div></body></html>";
}
