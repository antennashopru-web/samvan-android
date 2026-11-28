package ru.samvan.hotel

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build

/**
 * Напоминание о заезде: локальное уведомление в день заезда, работает без интернета и сервера.
 * Хранится одно напоминание (последняя бронь); после перезагрузки телефона ставится заново.
 */
class Reminder : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        val p = prefs(context)
        val at = p.getLong(AT, 0L)
        if (intent.action == Intent.ACTION_BOOT_COMPLETED) {
            if (at > System.currentTimeMillis()) arm(context, at)
            return
        }
        if (at == 0L) return
        show(context, p.getString(TITLE, "") ?: "", p.getString(TEXT, "") ?: "")
        p.edit().clear().apply()
    }

    companion object {
        private const val CHANNEL = "checkin"
        private const val AT = "at"
        private const val TITLE = "title"
        private const val TEXT = "text"

        private fun prefs(c: Context) = c.getSharedPreferences("reminder", Context.MODE_PRIVATE)

        fun schedule(c: Context, at: Long, title: String, text: String) {
            prefs(c).edit().putLong(AT, at).putString(TITLE, title.take(120)).putString(TEXT, text.take(400)).apply()
            arm(c, at)
        }

        private fun arm(c: Context, at: Long) {
            val pi = PendingIntent.getBroadcast(
                c, 1, Intent(c, Reminder::class.java),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            // Неточный будильник: точное время не нужно, а разрешение на точные будильники не требуется.
            (c.getSystemService(Context.ALARM_SERVICE) as AlarmManager).set(AlarmManager.RTC_WAKEUP, at, pi)
        }

        private fun show(c: Context, title: String, text: String) {
            val nm = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            if (Build.VERSION.SDK_INT >= 26) {
                nm.createNotificationChannel(NotificationChannel(CHANNEL, "Напоминания о заезде", NotificationManager.IMPORTANCE_DEFAULT))
            }
            val open = PendingIntent.getActivity(
                c, 2, Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(c, CHANNEL) else @Suppress("DEPRECATION") Notification.Builder(c)
            val n = b.setSmallIcon(R.drawable.ic_fg)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(Notification.BigTextStyle().bigText(text))
                .setContentIntent(open)
                .setAutoCancel(true)
                .build()
            try {
                nm.notify(7, n)
            } catch (e: SecurityException) {
                // Гость не разрешил уведомления — молча пропускаем.
            }
        }
    }
}
