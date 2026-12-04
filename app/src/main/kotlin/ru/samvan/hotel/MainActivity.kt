package ru.samvan.hotel

import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import android.Manifest
import android.annotation.SuppressLint
import android.content.pm.PackageManager
import android.os.Build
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
import android.widget.FrameLayout
import android.widget.Toast
import androidx.webkit.WebViewAssetLoader
import androidx.core.content.FileProvider
import com.google.zxing.integration.android.IntentIntegrator
import org.json.JSONObject
import java.io.File
import java.net.URISyntaxException

/**
 * Приложение SAMVAN: сайт samvan.online в полноэкранном WebView.
 * Ссылки на сайт и оплату ЮKassa открываются внутри, остальное — во внешних приложениях.
 */
class MainActivity : Activity() {
    private lateinit var web: WebView
    /** Адрес открытой страницы: мост SamvanApp отвечает только страницам самого сайта. */
    @Volatile private var pageUrl: String? = null
    private var clearOn: String? = null
    /** Полноэкранный режим 3D-тура (кнопка «Во весь экран»). */
    private val chrome = Chrome()
    private var fullView: View? = null
    private var fullDone: WebChromeClient.CustomViewCallback? = null
    /**
     * Встроенная версия отдаётся по адресу https://appassets.androidplatform.net/assets/…:
     * так у неё обычный https-источник, и 3D-тур может рисовать фото панорам в WebGL
     * (с file:// браузер запрещает это как «чужие» картинки).
     */
    private val assets by lazy {
        WebViewAssetLoader.Builder().addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this)).build()
    }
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
        web.webChromeClient = chrome
        web.webViewClient = Client()
        web.setDownloadListener { url, _, _, _, _ -> openExternal(Uri.parse(url)) }

        val link = intent.data
        when {
            state != null -> web.restoreState(state)
            link != null && roomOf(link) != null -> web.loadUrl(LOCAL + "#qr/" + roomOf(link))
            link != null && isInternal(link) -> web.loadUrl(link.toString())
            else -> start()
        }

        // Автообновление из GitHub Releases: не чаще раза в 6 часов, через пару секунд после запуска.
        web.postDelayed({ Updater.check(this, false) }, 3000)
    }

    /**
     * Сразу показываем встроенную версию (работает без сервера и интернета), а в фоне за несколько
     * секунд проверяем сайт. Если он отвечает — переходим на него: там вход, брони и оплата.
     */
    private fun start() {
        web.loadUrl(LOCAL)
        Thread {
            val up = siteUp()
            runOnUiThread { if (up && !isFinishing && web.url?.startsWith(LOCAL) == true) openSite() }
        }.start()
    }

    private fun siteUp(): Boolean = try {
        val c = java.net.URL(HOME).openConnection() as java.net.HttpURLConnection
        c.connectTimeout = 4000
        c.readTimeout = 4000
        c.requestMethod = "HEAD"
        c.setRequestProperty("User-Agent", "SamvanApp/${BuildConfig.VERSION_NAME}")
        val code = c.responseCode
        c.disconnect()
        code in 200..399
    } catch (e: Exception) {
        false
    }

    private fun recheck() {
        Toast.makeText(this, "Проверяю сайт…", Toast.LENGTH_SHORT).show()
        Thread {
            val up = siteUp()
            runOnUiThread {
                if (isFinishing) return@runOnUiThread
                if (up) openSite()
                else Toast.makeText(this, "Сайт пока недоступен. Бронь и заказы — по телефону", Toast.LENGTH_LONG).show()
            }
        }.start()
    }

    /** Сайт не открылся: встроенная версия, без «назад» на страницу ошибки. */
    private fun showLocal(view: WebView) {
        clearOn = LOCAL
        view.loadUrl(LOCAL)
    }

    /** Сайт ожил: открываем его, а встроенную версию убираем из «назад». */
    private fun openSite() {
        clearOn = HOME
        web.loadUrl(HOME)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val link = intent.data ?: return
        // QR-табличка в номере, отсканированная камерой телефона, пока приложение открыто:
        // номер комнаты подставляем во встроенной версии, сайт для этого не нужен.
        val room = roomOf(link)
        when {
            room != null && isLocal(web.url) -> web.evaluateJavascript("window.SAMVAN_QR && window.SAMVAN_QR(" + JSONObject.quote(link.toString()) + ")", null)
            room != null -> web.loadUrl(LOCAL + "#qr/" + room)
            isInternal(link) -> web.loadUrl(link.toString())
        }
    }

    // Гость не разрешил уведомления: честно говорим, что напоминание о заезде не придёт.
    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, results: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, results)
        if (requestCode == ASK_NOTIFY && results.isNotEmpty() && results[0] != PackageManager.PERMISSION_GRANTED) {
            Toast.makeText(this, "Без разрешения на уведомления напоминание о заезде не придёт. Его можно включить в настройках телефона.", Toast.LENGTH_LONG).show()
        }
    }

    override fun onSaveInstanceState(out: Bundle) {
        super.onSaveInstanceState(out)
        web.saveState(out)
    }

    override fun onResume() {
        super.onResume()
        // Пользователь вернулся из настроек с разрешением «Установка неизвестных приложений».
        Updater.resume(this)
        // Приложение долго висело в фоне: проверим обновления, если пора (не чаще заданного интервала).
        if (::web.isInitialized) web.postDelayed({ if (!isFinishing) Updater.check(this, false) }, 1500)
    }

    override fun onPause() {
        super.onPause()
        CookieManager.getInstance().flush()
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent): Boolean {
        if (keyCode == KeyEvent.KEYCODE_BACK && fullView != null) {
            chrome.onHideCustomView()
            return true
        }
        if (keyCode == KeyEvent.KEYCODE_BACK && web.canGoBack()) {
            web.goBack()
            return true
        }
        return super.onKeyDown(keyCode, event)
    }

    // Activity без AndroidX: результат выбора файла приходит сюда.
    @Suppress("OVERRIDE_DEPRECATION")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        IntentIntegrator.parseActivityResult(requestCode, resultCode, data)?.let { r ->
            val text = r.contents ?: return
            web.evaluateJavascript("window.SAMVAN_QR && window.SAMVAN_QR(" + JSONObject.quote(text) + ")", null)
            return
        }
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
            } else if ((uri.scheme == "sms" || uri.scheme == "smsto") && uri.encodedSchemeSpecificPart.contains("body=")) {
                // Заявка из встроенной версии: не все приложения SMS понимают «?body=», поэтому текст
                // передаём и отдельным полем sms_body. Ссылка sms: непрозрачная, getQueryParameter тут не работает.
                val ssp = uri.encodedSchemeSpecificPart
                val number = Uri.decode(ssp.substringBefore('?'))
                val body = Uri.decode(ssp.substringAfter("body=").substringBefore('&'))
                Intent(Intent.ACTION_SENDTO, Uri.fromParts("smsto", number, null)).putExtra("sms_body", body)
            } else Intent(Intent.ACTION_VIEW, uri)
            // Ссылки на сайты и intent:// — только в приложения, которые сами согласны открывать ссылки из браузера.
            if (uri.scheme == "http" || uri.scheme == "https" || uri.scheme == "intent") intent.addCategory(Intent.CATEGORY_BROWSABLE)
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
            if (!isSite(pageUrl) && !isLocal(pageUrl)) return
            runOnUiThread { Updater.check(this@MainActivity, true) }
        }

        @JavascriptInterface
        fun version(): String = if (isSite(pageUrl) || isLocal(pageUrl)) BuildConfig.VERSION_NAME else ""

        /** «Поделиться»: системное меню отправки текста (в WebView нет navigator.share). */
        @JavascriptInterface
        fun share(text: String) {
            if (!isSite(pageUrl) && !isLocal(pageUrl)) return
            runOnUiThread {
                val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text.take(2000))
                try {
                    startActivity(Intent.createChooser(send, null))
                } catch (e: ActivityNotFoundException) {
                }
            }
        }

        /** QR-код в номере: камера через ZXing, результат приходит в window.SAMVAN_QR(text). */
        @JavascriptInterface
        fun scan() {
            if (!isSite(pageUrl) && !isLocal(pageUrl)) return
            runOnUiThread {
                IntentIntegrator(this@MainActivity)
                    .setDesiredBarcodeFormats(IntentIntegrator.QR_CODE)
                    .setPrompt("Наведите камеру на QR-код на табличке в номере")
                    .setBeepEnabled(false)
                    .setOrientationLocked(false)
                    .initiateScan()
            }
        }

        /** Поделиться картинкой (подарочный сертификат): data:image/png;base64,… и подпись. */
        @JavascriptInterface
        fun shareImage(dataUrl: String, text: String) {
            if (!isSite(pageUrl) && !isLocal(pageUrl)) return
            val b64 = dataUrl.substringAfter("base64,", "")
            if (b64.isEmpty() || b64.length > 12_000_000) return
            try {
                val dir = File(cacheDir, "share").apply { mkdirs() }
                val f = File(dir, "samvan.png")
                f.writeBytes(android.util.Base64.decode(b64, android.util.Base64.DEFAULT))
                val uri = FileProvider.getUriForFile(this@MainActivity, packageName + ".files", f)
                val send = Intent(Intent.ACTION_SEND).setType("image/png")
                    .putExtra(Intent.EXTRA_STREAM, uri)
                    .putExtra(Intent.EXTRA_TEXT, text.take(2000))
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                runOnUiThread {
                    try {
                        startActivity(Intent.createChooser(send, null).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
                    } catch (e: ActivityNotFoundException) {
                    }
                }
            } catch (e: Exception) {
            }
        }

        /** Напоминание о заезде: at — время в миллисекундах (строкой), title и text — текст уведомления. */
        @JavascriptInterface
        fun remind(at: String, title: String, text: String): Boolean {
            if (!isSite(pageUrl) && !isLocal(pageUrl)) return false
            val time = at.toLongOrNull() ?: return false
            if (time <= System.currentTimeMillis()) return false
            Reminder.schedule(this@MainActivity, time, title, text)
            if (Build.VERSION.SDK_INT >= 33 &&
                checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
            ) {
                runOnUiThread { requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), ASK_NOTIFY) }
            }
            return true
        }
    }

    private inner class Chrome : WebChromeClient() {
        override fun onShowCustomView(view: View, callback: CustomViewCallback) {
            if (fullView != null) {
                callback.onCustomViewHidden()
                return
            }
            fullView = view
            fullDone = callback
            (window.decorView as FrameLayout).addView(view, FrameLayout.LayoutParams(-1, -1))
            // Во весь экран: прячем строку состояния и кнопки «назад / домой», иначе они лежат поверх
            // кнопок тура. Появляются по свайпу от края и сами прячутся обратно.
            WindowCompat.getInsetsController(window, window.decorView).apply {
                systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                hide(WindowInsetsCompat.Type.systemBars())
            }
        }

        override fun onHideCustomView() {
            val v = fullView ?: return
            (window.decorView as FrameLayout).removeView(v)
            WindowCompat.getInsetsController(window, window.decorView).show(WindowInsetsCompat.Type.systemBars())
            fullView = null
            fullDone?.onCustomViewHidden()
            fullDone = null
        }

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
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
            assets.shouldInterceptRequest(request.url)

        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val uri = request.url
            if (isInternal(uri) || uri.toString().startsWith(ASSETS)) return false
            // Кнопка «Проверить» во встроенной версии: быстро смотрим, ожил ли сайт.
            if (uri.scheme == "samvan" && uri.host == "check") {
                recheck()
                return true
            }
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

        override fun onPageFinished(view: WebView, url: String?) {
            val target = clearOn
            if (target != null && url?.startsWith(target) == true) {
                clearOn = null
                view.clearHistory()
            }
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (!request.isForMainFrame || request.url.toString().startsWith(ASSETS)) return
            showLocal(view)
        }

        // Сайт не отвечает (сервер выключен, обновляется): переходим во встроенную версию.
        override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, response: WebResourceResponse) {
            if (!request.isForMainFrame || !isSite(request.url.toString())) return
            if (response.statusCode in setOf(502, 503, 504)) showLocal(view)
        }
    }

    private companion object {
        const val HOME = "https://samvan.online/"
        /** Встроенная версия приложения (assets/www): номера, магазин и контакты без сервера. */
        const val ASSETS = "https://appassets.androidplatform.net/"
        const val LOCAL = ASSETS + "assets/www/index.html"
        // Цвета «Дизайна 5.0 Бенто»
        const val DARK = 0xFF111111.toInt()
        const val BACKGROUND = 0xFFECECE8.toInt()
        const val PICK_FILE = 7
        const val ASK_NOTIFY = 8

        /** Домен целиком или его поддомен: «evilyookassa.ru» сюда не попадёт. */
        private fun inDomain(host: String, domain: String) = host == domain || host.endsWith(".$domain")

        /** Ссылка с таблички в номере: https://samvan.online/r/12 → «12». */
        fun roomOf(uri: Uri): String? {
            if (uri.scheme != "https" || uri.host?.lowercase()?.removePrefix("www.") != "samvan.online") return null
            val p = uri.pathSegments
            return if (p.size == 2 && p[0] == "r" && p[1].matches(Regex("[0-9A-Za-zА-Яа-я-]{1,8}"))) p[1] else null
        }

        fun isInternal(uri: Uri): Boolean {
            val host = uri.host?.lowercase() ?: return false
            if (uri.scheme != "https") return false
            return inDomain(host, "samvan.online") || inDomain(host, "yookassa.ru") || inDomain(host, "yoomoney.ru")
        }

        /** Встроенная версия приложения (assets/www). */
        fun isLocal(url: String?): Boolean = url?.startsWith(ASSETS + "assets/www/") == true

        fun isSite(url: String?): Boolean {
            val u = url?.let(Uri::parse) ?: return false
            val host = u.host?.lowercase() ?: return false
            return u.scheme == "https" && inDomain(host, "samvan.online")
        }
    }
}
