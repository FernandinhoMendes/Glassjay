package com.futo.platformplayer.glass

import android.app.Activity
import android.app.Application
import android.os.Bundle
import android.view.ViewGroup
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.futo.platformplayer.R

/**
 * Glassjay: keeps pages clear of the status/navigation bars without losing their own padding.
 * FUTO's theme used android:fitsSystemWindows for this, which makes Android *replace* each page's
 * padding with the bar sizes, so pages lost their side padding and content touched the screen edges.
 * Here the bar sizes are added on top of the padding the layout asked for.
 */
object GlassEdgeInsets : Application.ActivityLifecycleCallbacks {
    fun install(app: Application) = app.registerActivityLifecycleCallbacks(this)

    override fun onActivityStarted(activity: Activity) {
        val a = activity.theme.obtainStyledAttributes(intArrayOf(R.attr.glassEdgeInsets))
        val wanted = a.getBoolean(0, false)
        a.recycle()
        if (!wanted) return

        val root = activity.findViewById<ViewGroup>(android.R.id.content)?.getChildAt(0) ?: return
        if (root.getTag(R.id.glass_insets_base) != null) return
        val base = intArrayOf(root.paddingLeft, root.paddingTop, root.paddingRight, root.paddingBottom)
        root.setTag(R.id.glass_insets_base, base)
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            v.setPadding(base[0] + bars.left, base[1] + bars.top, base[2] + bars.right, base[3] + bars.bottom)
            insets
        }
        ViewCompat.requestApplyInsets(root)
    }

    override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) = Unit
    override fun onActivityResumed(activity: Activity) = Unit
    override fun onActivityPaused(activity: Activity) = Unit
    override fun onActivityStopped(activity: Activity) = Unit
    override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit
    override fun onActivityDestroyed(activity: Activity) = Unit
}
