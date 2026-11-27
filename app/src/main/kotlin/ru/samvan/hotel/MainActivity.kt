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
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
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
    /** Адрес открытой страницы: мост SamvanApp отвечает только страницам самого сайта. */
    @Volatile private var pageUrl: String? = null
    /** Ждёт файл, выбранный для <input type=file> (загрузка фото и документов на сайте). */
    private var filePick: ValueCallback<Array<Uri>>? = null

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
        web.webChromeClient = Chrome()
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

    // Activity без AndroidX: результат выбора файла приходит сюда.
    @Suppress("OVERRIDE_DEPRECATION")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode == PICK_FILE) {
            filePick?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data))
            filePick = null
            return
        }
        @Suppress("DEPRECATION")
        super.onActivityResult(requestCode, resultCode, data)
    }

    private fun openExternal(uri: Uri) {
        try {
            val intent = if (uri.scheme == "intent") {
                // Ссылка intent:// приходит со страницы, ей нельзя доверять: открываем только
                // как обычную ссылку из браузера, без явного компонента приложения.
                Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME).apply {
                    component = null
                    selector = null
                }
            } else Intent(Intent.ACTION_VIEW, uri)
            intent.addCategory(Intent.CATEGORY_BROWSABLE)
            try {
                startActivity(intent)
            } catch (e: ActivityNotFoundException) {
                // Нет приложения (например, банка) — пробуем запасную ссылку из intent://, иначе остаёмся на месте.
                val fallback = intent.getStringExtra("browser_fallback_url")?.let(Uri::parse)
                if (fallback != null && (fallback.scheme == "https" || fallback.scheme == "http")) {
                    startActivity(Intent(Intent.ACTION_VIEW, fallback).addCategory(Intent.CATEGORY_BROWSABLE))
                }
            }
        } catch (e: ActivityNotFoundException) {
        } catch (e: URISyntaxException) {
        } catch (e: SecurityException) {
        }
    }

    private inner class Bridge {
        @JavascriptInterface
        fun checkUpdate() {
            if (!isSite(pageUrl)) return
            runOnUiThread { Updater.check(this@MainActivity, true) }
        }

        @JavascriptInterface
        fun version(): String = if (isSite(pageUrl)) BuildConfig.VERSION_NAME else ""
    }

    private inner class Chrome : WebChromeClient() {
        override fun onShowFileChooser(
            view: WebView,
            callback: ValueCallback<Array<Uri>>,
            params: WebChromeClient.FileChooserParams,
        ): Boolean {
            filePick?.onReceiveValue(null)
            filePick = callback
            return try {
                @Suppress("DEPRECATION")
                startActivityForResult(params.createIntent(), PICK_FILE)
                true
            } catch (e: ActivityNotFoundException) {
                filePick = null
                false
            }
        }
    }

    private inner class Client : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val uri = request.url
            if (isInternal(uri)) return false
            // Оплата: ЮKassa переадресует на страницу 3-D Secure банка (у каждого банка свой адрес)
            // и потом обратно на сайт. Такие переходы идут без нажатия гостя — оставляем их внутри,
            // иначе оплата уходит в браузер и гость не возвращается в приложение.
            if (request.isForMainFrame && !request.hasGesture() && uri.scheme == "https") return false
            openExternal(uri)
            return true
        }

        override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
            pageUrl = url
            view.visibility = View.VISIBLE
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (!request.isForMainFrame) return
            showOffline(view, request.url, OFFLINE_TITLE, OFFLINE_TEXT)
        }

        // Сайт не отвечает (сервер выключен, обновляется): вместо голой страницы ошибки Caddy —
        // понятный экран с кнопкой «Обновить».
        override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, response: WebResourceResponse) {
            if (!request.isForMainFrame || !isSite(request.url.toString())) return
            if (response.statusCode in setOf(502, 503, 504)) showOffline(view, request.url, DOWN_TITLE, DOWN_TEXT)
        }

        private fun showOffline(view: WebView, url: Uri, title: String, text: String) {
            val retry = url.toString().replace("'", "%27").replace("\"", "%22").replace("<", "%3C")
            val html = OFFLINE.replace("{title}", title).replace("{text}", text).replace("{url}", retry)
            view.loadDataWithBaseURL(null, html, "text/html", "utf-8", null)
        }
    }

    private companion object {
        const val HOME = "https://samvan.online/"
        const val DARK = 0xFF23372E.toInt()
        const val BACKGROUND = 0xFFF6F1E9.toInt()
        const val PICK_FILE = 7

        /** Домен целиком или его поддомен: «evilyookassa.ru» сюда не попадёт. */
        private fun inDomain(host: String, domain: String) = host == domain || host.endsWith(".$domain")

        fun isInternal(uri: Uri): Boolean {
            val host = uri.host?.lowercase() ?: return false
            if (uri.scheme != "https") return false
            return inDomain(host, "samvan.online") || inDomain(host, "yookassa.ru") || inDomain(host, "yoomoney.ru")
        }

        fun isSite(url: String?): Boolean {
            val u = url?.let(Uri::parse) ?: return false
            val host = u.host?.lowercase() ?: return false
            return u.scheme == "https" && inDomain(host, "samvan.online")
        }

        const val OFFLINE_TITLE = "Нет соединения"
        const val OFFLINE_TEXT = "Проверьте интернет и попробуйте ещё раз."
        const val DOWN_TITLE = "Сайт временно недоступен"
        const val DOWN_TEXT = "Мы уже чиним. Попробуйте через несколько минут или позвоните на ресепшен."

        const val OFFLINE = "<!doctype html><html lang=ru><meta name=viewport content='width=device-width,initial-scale=1'>" +
            "<body style=\"margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#23372e;color:#f6f1e9;" +
            "font-family:Georgia,serif;text-align:center\"><div style='padding:32px'>" +
            "<p style='letter-spacing:.3em;font:600 12px sans-serif;color:#d9b779'>SAMVAN</p>" +
            "<h1 style='font-weight:400;font-size:34px;margin:12px 0'>{title}</h1>" +
            "<p style='font:15px/1.5 sans-serif;opacity:.8'>{text}</p>" +
            "<button onclick=\"location.href='{url}'\" style='margin-top:20px;border:0;border-radius:999px;padding:14px 28px;" +
            "background:#b8673f;color:#fff;font:600 15px sans-serif'>Обновить</button></div></body></html>"
    }
}
