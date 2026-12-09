package com.iharu.app.widget

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews
import com.iharu.app.R
import org.json.JSONObject
import java.util.Calendar
import java.util.Locale

// Mirrors src/utils/tomorrowWidget.ts. One static line. A comma, never U+00B7.
// An alarm at the next local midnight reloads the widget so yesterday's seal does not linger.

private const val PREFS = "tomorrow_widget"
private const val KEY = "tomorrowWidgetSnapshot"
private const val ACTION_UPDATE = "app.iharu.widget.TOMORROW_UPDATE"
private const val ACTION_MIDNIGHT = "app.iharu.widget.TOMORROW_MIDNIGHT"
private const val DEEP_LINK = "iharu://tomorrow"

class TomorrowWidgetProvider : AppWidgetProvider() {
  override fun onReceive(context: Context, intent: Intent) {
    super.onReceive(context, intent)
    if (intent.action == ACTION_UPDATE || intent.action == ACTION_MIDNIGHT) {
      val manager = AppWidgetManager.getInstance(context)
      val ids = manager.getAppWidgetIds(ComponentName(context, TomorrowWidgetProvider::class.java))
      onUpdate(context, manager, ids)
    }
  }

  override fun onUpdate(context: Context, manager: AppWidgetManager, appWidgetIds: IntArray) {
    val line = statusLine(readSnapshot(context), Calendar.getInstance())
    for (id in appWidgetIds) {
      manager.updateAppWidget(id, views(context, line))
    }
    scheduleMidnight(context)
  }

  override fun onEnabled(context: Context) {
    scheduleMidnight(context)
  }

  override fun onDisabled(context: Context) {
    val alarm = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    alarm.cancel(midnightIntent(context))
  }
}

private fun readSnapshot(context: Context): String? {
  return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null)
}

private fun tomorrowKey(now: Calendar): String {
  val cal = now.clone() as Calendar
  cal.add(Calendar.DAY_OF_YEAR, 1)
  return String.format(
    Locale.US,
    "%04d-%02d-%02d",
    cal.get(Calendar.YEAR),
    cal.get(Calendar.MONTH) + 1,
    cal.get(Calendar.DAY_OF_MONTH),
  )
}

private fun formatClock(hour: Int, minute: Int): String? {
  if (hour !in 0..23 || minute !in 0..59) return null
  val h12 = if (hour % 12 == 0) 12 else hour % 12
  return String.format(Locale.US, "%d:%02d", h12, minute)
}

private fun statusLine(raw: String?, now: Calendar): String {
  if (raw.isNullOrBlank()) return "내일 준비를 시작해요"
  val obj = try {
    JSONObject(raw)
  } catch (_: Exception) {
    return "내일 준비를 시작해요"
  }
  if (obj.optInt("version", 0) != 1 || !obj.optBoolean("hasData", false)) {
    return "내일 준비를 시작해요"
  }
  val tomorrow = tomorrowKey(now)
  val dates = obj.optJSONArray("sealedDates")
  if (dates != null) {
    for (i in 0 until dates.length()) {
      if (dates.optString(i) == tomorrow) return "내일 준비 끝 ✓"
    }
  }
  if (obj.optBoolean("reminderEnabled", false)) {
    val clock = formatClock(obj.optInt("reminderHour", -1), obj.optInt("reminderMinute", -1))
    if (clock != null) return "아직이에요, $clock"
  }
  return "아직이에요"
}

private fun views(context: Context, line: String): RemoteViews {
  val views = RemoteViews(context.packageName, R.layout.tomorrow_widget)
  views.setTextViewText(R.id.tomorrow_status, line)
  val open = Intent(Intent.ACTION_VIEW, Uri.parse(DEEP_LINK)).apply {
    setPackage(context.packageName)
    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
  }
  val pending = PendingIntent.getActivity(
    context,
    0,
    open,
    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
  )
  views.setOnClickPendingIntent(R.id.tomorrow_widget_root, pending)
  return views
}

private fun midnightIntent(context: Context): PendingIntent {
  val intent = Intent(context, TomorrowWidgetProvider::class.java).setAction(ACTION_MIDNIGHT)
  return PendingIntent.getBroadcast(
    context,
    1,
    intent,
    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
  )
}

private fun scheduleMidnight(context: Context) {
  val whenMillis = Calendar.getInstance().apply {
    add(Calendar.DAY_OF_YEAR, 1)
    set(Calendar.HOUR_OF_DAY, 0)
    set(Calendar.MINUTE, 0)
    set(Calendar.SECOND, 0)
    set(Calendar.MILLISECOND, 0)
  }.timeInMillis
  val alarm = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
  alarm.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, whenMillis, midnightIntent(context))
}
