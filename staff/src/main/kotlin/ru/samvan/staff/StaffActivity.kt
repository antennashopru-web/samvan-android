package ru.samvan.staff

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.view.KeyEvent
import android.view.Window
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.webkit.WebViewAssetLoader

/**
 * Приложение команды SAMVAN (Админ, Хозяин, Кухня или Курьер — зависит от варианта сборки).
 * Экраны — встроенная страница assets/www/index.html, она узнаёт роль через мост SamvanStaff.
 * Нативная часть: уведомления со звуком о новых заявках, звонок и WhatsApp, автообновление.
 */
class StaffActivity : Activity() {
    private lateinit var web: WebView
    private val assets by lazy {
        WebViewAssetLoader.Builder().addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this)).build()
    }
    private val dark get() = BuildConfig.ROLE == "owner"

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        requestWindowFeature(Window.FEATURE_NO_TITLE)
        val bg = if (dark) Color.parseColor("#121212") else Color.parseColor("#ECECE8")
        window.statusBarColor = bg
        window.navigationBarColor = bg
        if (!dark && Build.VERSION.SDK_INT >= 23) {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
        }

        web = WebView(this)
        web.setBackgroundColor(bg)
        setContentView(web)
        with(web.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            userAgentString = "$userAgentString SamvanStaff/${BuildConfig.ROLE}/${BuildConfig.VERSION_NAME}"
        }
        web.addJavascriptInterface(Bridge(), "SamvanStaff")
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest): WebResourceResponse? =
                assets.shouldInterceptRequest(r.url)

            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                val u = r.url
                if (u.host == HOST) return false
                open(u)
                return true
            }
        }
        if (state != null) web.restoreState(state) else web.loadUrl(START)

        channel()
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
        }
        web.postDelayed({ Updater.check(this, false) }, 3000)
    }

    override fun onResume() {
        super.onResume()
        Updater.resume(this)
        if (::web.isInitialized) {
            web.postDelayed({ if (!isFinishing) Updater.check(this, false) }, 1500)
            web.evaluateJavascript("window.Staff && Staff.resume && Staff.resume()", null)
        }
    }

    override fun onSaveInstanceState(out: Bundle) {
        super.onSaveInstanceState(out)
        web.saveState(out)
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent): Boolean {
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            // Сначала страница сама закрывает открытую карточку; если закрывать нечего — обычное «назад».
            web.evaluateJavascript("window.Staff ? Staff.back() : false") { r ->
                if (r != "true") {
                    if (web.canGoBack()) web.goBack() else moveTaskToBack(true)
                }
            }
            return true
        }
        return super.onKeyDown(keyCode, event)
    }

    private fun open(u: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, u).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (e: Exception) {
            Toast.makeText(this, "Не нашёл приложение, чтобы открыть ссылку", Toast.LENGTH_SHORT).show()
        }
    }

    private fun channel() {
        if (Build.VERSION.SDK_INT < 26) return
        val ch = NotificationChannel(CHANNEL, "Новые заявки", NotificationManager.IMPORTANCE_HIGH)
        ch.description = "Звук и вибрация, когда приходит новая заявка"
        ch.enableVibration(true)
        ch.vibrationPattern = longArrayOf(0, 300, 150, 300)
        ch.setSound(
            RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
            AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build()
        )
        getSystemService(NotificationManager::class.java).createNotificationChannel(ch)
    }

    private var nextId = 100

    private fun notifyNow(title: String, text: String) {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val pi = PendingIntent.getActivity(
            this, 0, Intent(this, StaffActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CHANNEL) else @Suppress("DEPRECATION") Notification.Builder(this)
        b.setSmallIcon(R.drawable.ic_fg)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(Notification.BigTextStyle().bigText(text))
            .setAutoCancel(true)
            .setContentIntent(pi)
            .setColor(getColor(R.color.accent))
        if (Build.VERSION.SDK_INT < 26) {
            @Suppress("DEPRECATION")
            b.setDefaults(Notification.DEFAULT_ALL).setPriority(Notification.PRIORITY_HIGH)
        }
        try {
            nm.notify(nextId++, b.build())
        } catch (e: SecurityException) {
            // Уведомления запрещены — остаётся сигнал внутри приложения.
        }
    }

    /** Короткий сигнал, когда приложение открыто (уведомление в шторке в этот момент не нужно). */
    private fun beep() {
        try {
            RingtoneManager.getRingtone(this, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION))?.play()
        } catch (e: Exception) {
        }
        try {
            val v = getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
            if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createWaveform(longArrayOf(0, 250, 120, 250), -1))
            else @Suppress("DEPRECATION") v.vibrate(longArrayOf(0, 250, 120, 250), -1)
        } catch (e: Exception) {
        }
    }

    /** window.SamvanStaff — мост для встроенной страницы. */
    inner class Bridge {
        @JavascriptInterface fun role(): String = BuildConfig.ROLE
        @JavascriptInterface fun version(): String = BuildConfig.VERSION_NAME
        @JavascriptInterface fun test(): Boolean = BuildConfig.DEBUG
        @JavascriptInterface fun checkUpdate() = runOnUiThread { Updater.check(this@StaffActivity, true) }

        /** Новая заявка: если приложение на экране — сигнал, иначе уведомление в шторке. */
        @JavascriptInterface fun alert(title: String, text: String) = runOnUiThread {
            if (hasWindowFocus()) beep() else notifyNow(title, text)
        }

        @JavascriptInterface fun call(phone: String) = runOnUiThread {
            open(Uri.parse("tel:" + phone.filter { it.isDigit() || it == '+' }))
        }

        @JavascriptInterface fun whatsapp(phone: String) = runOnUiThread {
            open(Uri.parse("https://wa.me/" + phone.filter { it.isDigit() }))
        }

        /** Кухня на планшете: экран не гаснет, пока открыта очередь. */
        @JavascriptInterface fun keepScreenOn(on: Boolean) = runOnUiThread {
            if (on) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
    }

    companion object {
        private const val HOST = "appassets.androidplatform.net"
        private const val START = "https://$HOST/assets/www/index.html"
        private const val CHANNEL = "orders"
    }
}
