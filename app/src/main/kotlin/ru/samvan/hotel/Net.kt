package ru.samvan.hotel

import java.io.BufferedInputStream
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.zip.GZIPInputStream

/** HTTP для автообновления: запросы к GitHub с ручными переадресациями и скачивание в файл. */
object Net {
    const val UA = "SAMVAN-App/1.0 (Linux; Android)"

    class HttpError(val code: Int) : IOException(
        when {
            code == 401 || code == 403 -> "Доступ запрещён (код $code)"
            code == 404 -> "По ссылке ничего нет (код 404)"
            code >= 500 -> "Ошибка на сервере (код $code)"
            else -> "Сервер ответил кодом $code"
        }
    )

    /** accept — заголовок Accept (null — не отправлять). */
    fun open(url: String, ua: String = UA, accept: String? = null): HttpURLConnection {
        var u = url.trim()
        repeat(6) { hop ->
            val x = URL(u)
            if (x.protocol != "http" && x.protocol != "https") throw IOException("Поддерживаются только ссылки http:// и https://")
            val c = x.openConnection() as HttpURLConnection
            c.connectTimeout = 15000
            c.readTimeout = 30000
            c.instanceFollowRedirects = false
            c.setRequestProperty("User-Agent", ua.ifEmpty { UA })
            c.setRequestProperty("Accept-Encoding", "gzip")
            // Accept нужен только самому API; на переадресованный адрес хранилища его не шлём.
            if (accept != null && hop == 0) c.setRequestProperty("Accept", accept)
            val code = c.responseCode
            if (code in 300..399 && code != 304) {
                val loc = c.getHeaderField("Location")
                c.disconnect()
                if (loc == null) throw IOException("Сервер переадресовал запрос в никуда")
                u = URL(x, loc).toString()
                return@repeat
            }
            if (code != 200) {
                c.disconnect()
                throw HttpError(code)
            }
            return c
        }
        throw IOException("Слишком много переадресаций")
    }

    private fun body(c: HttpURLConnection): InputStream {
        var input: InputStream = BufferedInputStream(c.inputStream, 65536)
        if ("gzip".equals(c.contentEncoding, ignoreCase = true)) input = GZIPInputStream(input, 65536)
        return input
    }

    fun getText(url: String, ua: String = UA, max: Int = 1 shl 20): String {
        val c = open(url, ua)
        try {
            return text(body(c).use { readAll(it, max) })
        } finally {
            c.disconnect()
        }
    }

    fun download(url: String, ua: String, accept: String?, out: File, max: Long) {
        val c = open(url, ua, accept)
        try {
            body(c).use { input ->
                FileOutputStream(out).use { o ->
                    val buf = ByteArray(65536)
                    var total = 0L
                    while (true) {
                        val n = input.read(buf)
                        if (n <= 0) break
                        total += n
                        if (total > max) throw IOException("Файл слишком большой")
                        o.write(buf, 0, n)
                    }
                }
            }
        } finally {
            c.disconnect()
        }
    }

    fun readAll(input: InputStream, max: Int): ByteArray {
        val b = ByteArrayOutputStream(65536)
        val buf = ByteArray(65536)
        var total = 0
        while (true) {
            val n = input.read(buf)
            if (n <= 0) break
            total += n
            if (total > max) throw IOException("Файл слишком большой")
            b.write(buf, 0, n)
        }
        return b.toByteArray()
    }

    /** Текст в UTF-8; сжатые gzip данные распаковываются. */
    fun text(bytes: ByteArray): String {
        var b = bytes
        if (b.size > 2 && (b[0].toInt() and 0xff) == 0x1f && (b[1].toInt() and 0xff) == 0x8b) {
            b = readAll(GZIPInputStream(ByteArrayInputStream(b)), 100 shl 20)
        }
        return String(b, Charsets.UTF_8)
    }
}
