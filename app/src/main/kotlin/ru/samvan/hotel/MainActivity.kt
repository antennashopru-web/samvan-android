package ru.samvan.hotel

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.os.Bundle
import android.view.KeyEvent
import android.view.View
import android.view.Window
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import java.net.URISyntaxException

/**
 * Приложение SAMVAN: сайт samvan.online в полноэкранном WebView.
 * Ссылки на сайт и оплату ЮKassa открываются внутри, остальное — во внешних приложениях.
 */
class MainActivity : Activity() {
    private lateinit var web: WebView

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        requestWindowFeature(Window.FEATURE_NO_TITLE)
        window.statusBarColor = DARK
        window.navigationBarColor = DARK

        web = WebView(this)
        web.setBackgroundColor(BACKGROUND)
        setContentView(web)

        with(web.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            @Suppress("DEPRECATION")
            databaseEnabled = true
            loadWithOverviewMode = true
            useWideViewPort = true
            mediaPlaybackRequiresUserGesture = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            userAgentString = "$userAgentString SamvanApp/${BuildConfig.VERSION_NAME}"
        }

        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(web, true)
        }

        // Мост для сайта: window.SamvanApp.checkUpdate() — кнопка «Проверить обновления», version() — номер версии.
        web.addJavascriptInterface(Bridge(), "SamvanApp")
        web.webChromeClient = WebChromeClient()
        web.webViewClient = Client()
        web.setDownloadListener { url, _, _, _, _ -> openExternal(Uri.parse(url)) }

        val link = intent.data
        when {
            state != null -> web.restoreState(state)
            link != null && isInternal(link) -> web.loadUrl(link.toString())
            else -> web.loadUrl(HOME)
        }

        // Автообновление из GitHub Releases: не чаще раза в 6 часов, через пару секунд после запуска.
        web.postDelayed({ Updater.check(this, false) }, 3000)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val link = intent.data
        if (link != null && isInternal(link)) web.loadUrl(link.toString())
    }

    override fun onSaveInstanceState(out: Bundle) {
        super.onSaveInstanceState(out)
        web.saveState(out)
    }

    override fun onResume() {
        super.onResume()
        // Пользователь вернулся из настроек с разрешением «Установка неизвестных приложений».
        Updater.resume(this)
    }

    override fun onPause() {
        super.onPause()
        CookieManager.getInstance().flush()
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent): Boolean {
        if (keyCode == KeyEvent.KEYCODE_BACK && web.canGoBack()) {
            web.goBack()
            return true
        }
        return super.onKeyDown(keyCode, event)
    }

    private fun openExternal(uri: Uri) {
        try {
            val intent = if (uri.scheme == "intent") Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME)
            else Intent(Intent.ACTION_VIEW, uri)
            intent.addCategory(Intent.CATEGORY_BROWSABLE)
            startActivity(intent)
        } catch (e: ActivityNotFoundException) {
            // Нет приложения для такой ссылки — остаёмся на месте.
        } catch (e: URISyntaxException) {
        }
    }

    private inner class Bridge {
        @JavascriptInterface
        fun checkUpdate() = runOnUiThread { Updater.check(this@MainActivity, true) }

        @JavascriptInterface
        fun version(): String = BuildConfig.VERSION_NAME
    }

    private inner class Client : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val uri = request.url
            if (isInternal(uri)) return false
            openExternal(uri)
            return true
        }

        override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
            view.visibility = View.VISIBLE
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (!request.isForMainFrame) return
            val retry = request.url.toString().replace("'", "%27")
            view.loadDataWithBaseURL(null, OFFLINE.replace("{url}", retry), "text/html", "utf-8", null)
        }
    }

    private companion object {
        const val HOME = "https://samvan.online/"
        const val DARK = 0xFF23372E.toInt()
        const val BACKGROUND = 0xFFF6F1E9.toInt()

        fun isInternal(uri: Uri): Boolean {
            val scheme = uri.scheme
            val host = uri.host ?: return false
            if (scheme != "https" && scheme != "http") return false
            return host == "samvan.online" || host.endsWith(".samvan.online") ||
                host.endsWith("yookassa.ru") || host.endsWith("yoomoney.ru")
        }

        const val OFFLINE = "<!doctype html><html lang=ru><meta name=viewport content='width=device-width,initial-scale=1'>" +
            "<body style=\"margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#23372e;color:#f6f1e9;" +
            "font-family:Georgia,serif;text-align:center\"><div style='padding:32px'>" +
            "<p style='letter-spacing:.3em;font:600 12px sans-serif;color:#d9b779'>SAMVAN</p>" +
            "<h1 style='font-weight:400;font-size:34px;margin:12px 0'>Нет соединения</h1>" +
            "<p style='font:15px/1.5 sans-serif;opacity:.8'>Проверьте интернет и попробуйте ещё раз.</p>" +
            "<button onclick=\"location.href='{url}'\" style='margin-top:20px;border:0;border-radius:999px;padding:14px 28px;" +
            "background:#b8673f;color:#fff;font:600 15px sans-serif'>Обновить</button></div></body></html>"
    }
}
