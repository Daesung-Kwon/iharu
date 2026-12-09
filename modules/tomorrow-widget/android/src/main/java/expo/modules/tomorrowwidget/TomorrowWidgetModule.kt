package expo.modules.tomorrowwidget

import android.content.Context
import android.content.Intent
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val PREFS = "tomorrow_widget"
private const val KEY = "tomorrowWidgetSnapshot"
const val TOMORROW_WIDGET_UPDATE = "app.iharu.widget.TOMORROW_UPDATE"

class TomorrowWidgetModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("TomorrowWidget")

    AsyncFunction("writeSnapshot") { json: String ->
      val context = appContext.reactContext ?: return@AsyncFunction
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        .edit()
        .putString(KEY, json)
        .apply()
      val update = Intent(TOMORROW_WIDGET_UPDATE).setPackage(context.packageName)
      context.sendBroadcast(update)
    }
  }
}
