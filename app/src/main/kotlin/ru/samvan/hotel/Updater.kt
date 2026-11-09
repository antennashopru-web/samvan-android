package ru.samvan.hotel

import android.app.Activity
import android.app.AlertDialog
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.widget.Toast
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.IOException
import java.util.Locale
import java.util.concurrent.Executors

/**
 * Автообновление без магазина приложений: раз в 6 часов смотрим последний релиз на GitHub,
 * и если там APK с бо́льшим versionCode — предлагаем скачать и установить.
 * Файл релиза называется samvan-КОД.apk, его выкладывает workflow сборки.
 */
object Updater {
    const val REPO = "antennashopru-web/samvan-android"
    private const val LATEST = "https://api.github.com/repos/$REPO/releases/latest"
    /** Копия APK в ветке update (её кладёт workflow сборки) — на случай, если сервер релизов GitHub сбоит. */
    private const val MIRROR = "https://raw.githubusercontent.com/$REPO/update/"
    private const val OCTET = "application/octet-stream"
    private const val EVERY = 6 * 3600_000L
    private val ASSET = Regex("samvan-(\\d+)\\.apk")
    /** Три круга по всем адресам, с паузой между кругами: сбои GitHub обычно проходят за секунды. */
    private val PAUSE = longArrayOf(0, 3000, 8000)
    private val bg = Executors.newSingleThreadExecutor()
    private val ui = Handler(Looper.getMainLooper())

    private var running = false
    private var offered = false
    private var report = false
    /** Скачанный файл ждёт, пока пользователь разрешит установку из этого приложения. */
    private var pending: File? = null

    /** Откуда можно скачать APK, в порядке попыток. */
    private class Source(val url: String, val accept: String?)

    private fun toast(c: Context, s: String) =
        Toast.makeText(c, s, if (s.length > 60) Toast.LENGTH_LONG else Toast.LENGTH_SHORT).show()

    fun installedCode(c: Context): Long = try {
        val p = c.packageManager.getPackageInfo(c.packageName, 0)
        if (Build.VERSION.SDK_INT >= 28) p.longVersionCode else @Suppress("DEPRECATION") p.versionCode.toLong()
    } catch (e: Exception) {
        0
    }

    /** manual — по кнопке с сайта: проверяем сразу и сообщаем, если обновлений нет. */
    fun check(a: Activity, manual: Boolean) {
        if (running) {
            // Фоновая проверка уже идёт: сообщим её результат, как будто проверку запустили вручную.
            if (manual) {
                report = true
                toast(a, "Проверяю обновления…")
            }
            return
        }
        val prefs = a.getSharedPreferences("samvan", Context.MODE_PRIVATE)
        if (!manual && (offered || System.currentTimeMillis() - prefs.getLong("updAt", 0) < EVERY)) return
        running = true
        if (manual) toast(a, "Проверяю обновления…")
        val have = installedCode(a)
        bg.execute {
            var err: String? = null
            var url: String? = null
            var api: String? = null
            var tag = ""
            var notes = ""
            var code = 0L
            var size = 0L
            try {
                val r = JSONObject(latest())
                tag = r.optString("tag_name", "")
                notes = cleanNotes(r.optString("body", ""))
                val assets = r.optJSONArray("assets")
                for (i in 0 until (assets?.length() ?: 0)) {
                    val x = assets!!.getJSONObject(i)
                    val m = ASSET.matchEntire(x.optString("name")) ?: continue
                    val c = m.groupValues[1].toLong()
                    if (c > code) {
                        code = c
                        url = x.optString("browser_download_url")
                        api = x.optString("url")
                        size = x.optLong("size", 0)
                    }
                }
                prefs.edit().putLong("updAt", System.currentTimeMillis()).apply()
            } catch (e: Net.HttpError) {
                err = when {
                    e.code == 404 -> "Обновлений пока нет"
                    e.code >= 500 -> "Сервер GitHub временно недоступен, попробуйте позже"
                    else -> e.message
                }
            } catch (e: Exception) {
                err = "Не удалось проверить обновления"
            }
            val src = sources(url, api, code)
            ui.post {
                running = false
                val tell = manual || report
                report = false
                if (a.isFinishing) return@post
                when {
                    err != null -> if (tell) toast(a, err!!)
                    url == null || code <= have -> if (tell) toast(a, "Установлена последняя версия")
                    else -> offer(a, src, size, tag, notes)
                }
            }
        }
    }

    /** Сведения о последнем релизе; при сбое сервера (5xx) или связи — ещё две попытки. */
    private fun latest(): String {
        var i = 0
        while (true) {
            try {
                return Net.getText(LATEST)
            } catch (e: Net.HttpError) {
                if (e.code < 500 || i >= 2) throw e
            } catch (e: IOException) {
                if (i >= 2) throw e
            }
            Thread.sleep(2000L * (i + 1))
            i++
        }
    }

    private fun sources(browser: String?, api: String?, code: Long): List<Source> {
        val name = "samvan-$code.apk"
        val l = ArrayList<Source>()
        // Через API: GitHub сразу отдаёт ссылку на хранилище файлов. Обычная ссылка релиза
        // (github.com/…/releases/download/…) временами отвечает 504, поэтому она не первая.
        if (!api.isNullOrEmpty()) l.add(Source(api, OCTET))
        if (!browser.isNullOrEmpty()) l.add(Source(browser, null))
        l.add(Source("https://github.com/$REPO/releases/latest/download/$name", null))
        l.add(Source(MIRROR + name, null))
        return l
    }

    /**
     * Текст релиза для гостя: строка «Что нового: …», если она есть, иначе только первая строка.
     * Без служебных строк (Co-authored-by, ссылки) и номера PR «(#9)».
     */
    fun cleanNotes(body: String?): String {
        if (body == null) return ""
        var first: String? = null
        for (line in body.split(Regex("\r?\n"))) {
            val t = line.trim()
            if (t.isEmpty()) continue
            val low = t.lowercase(Locale.ROOT)
            if (low.startsWith("что нового:")) {
                first = t.substring(11).trim()
                break
            }
            val service = "http" in low || "-by:" in low || low.startsWith("claude-")
            if (first == null && !service) first = t
        }
        val f = first?.replace(Regex("\\s*\\(#\\d+\\)\\s*$"), "")?.trim() ?: return ""
        return if (f.length > 200) f.substring(0, 200) + "…" else f
    }

    private fun offer(a: Activity, src: List<Source>, size: Long, tag: String, notes: String) {
        offered = true
        var msg = "Доступна новая версия приложения SAMVAN ${tag.removePrefix("v")}."
        if (notes.isNotEmpty()) msg += "\n\nЧто нового: $notes"
        AlertDialog.Builder(a)
            .setTitle("Обновление")
            .setMessage(msg)
            .setPositiveButton("Обновить") { _, _ -> download(a, src, size) }
            .setNegativeButton("Позже", null)
            .show()
    }

    private fun target(c: Context): File {
        val dir = File(c.cacheDir, "updates")
        dir.mkdirs()
        return File(dir, "samvan-update.apk")
    }

    private fun download(a: Activity, src: List<Source>, size: Long) {
        toast(a, "Скачиваю обновление…")
        val out = target(a)
        val part = File(out.path + ".part")
        bg.execute {
            var err: String? = null
            var ok = false
            val gone = HashSet<String>()
            for (pause in PAUSE) {
                if (ok) break
                if (pause > 0) Thread.sleep(pause)
                for (s in src) {
                    if (s.url in gone) continue
                    try {
                        Net.download(s.url, Net.UA, s.accept, part, 200L shl 20)
                        verify(part, size)
                        out.delete()
                        if (!part.renameTo(out)) throw IOException("Не удалось сохранить файл")
                        ok = true
                        break
                    } catch (e: Net.HttpError) {
                        if (e.code == 404 || e.code == 403) gone.add(s.url)
                        err = if (e.code >= 500) "сервер GitHub временно недоступен (код ${e.code}). Попробуйте позже" else e.message
                    } catch (e: Exception) {
                        err = e.message ?: "нет связи с сервером"
                    }
                    part.delete()
                }
                if (gone.size == src.size) break
            }
            ui.post {
                if (!ok) toast(a, "Не удалось скачать обновление: $err") else install(a, out)
            }
        }
    }

    /** Файл должен быть целым APK (zip) нужного размера, иначе установщик выдаст невнятную ошибку. */
    private fun verify(f: File, size: Long) {
        if (size > 0 && f.length() != size) throw IOException("файл скачался не полностью")
        FileInputStream(f).use {
            if (it.read() != 'P'.code || it.read() != 'K'.code) throw IOException("сервер прислал не APK")
        }
    }

    private fun install(a: Activity, f: File) {
        if (Build.VERSION.SDK_INT >= 26 && !a.packageManager.canRequestPackageInstalls()) {
            pending = f
            toast(a, "Разрешите SAMVAN устанавливать приложения и вернитесь назад")
            try {
                a.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + a.packageName)))
            } catch (e: Exception) {
                toast(a, "Включите «Неизвестные источники» для SAMVAN в настройках")
            }
            return
        }
        pending = null
        val u = FileProvider.getUriForFile(a, a.packageName + ".files", f)
        val i = Intent(Intent.ACTION_VIEW)
            .setDataAndType(u, "application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        try {
            a.startActivity(i)
        } catch (e: Exception) {
            toast(a, "Не удалось открыть установщик: ${e.message}")
        }
    }

    /** Вызывается из onResume: пользователь вернулся из настроек с разрешением на установку. */
    fun resume(a: Activity) {
        val f = pending ?: return
        if (!f.exists()) return
        if (Build.VERSION.SDK_INT >= 26 && !a.packageManager.canRequestPackageInstalls()) return
        install(a, f)
    }
}
