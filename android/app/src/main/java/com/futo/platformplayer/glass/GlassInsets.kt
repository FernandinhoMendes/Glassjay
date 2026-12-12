package com.futo.platformplayer.glass

import android.view.View
import android.view.ViewGroup
import android.view.ViewTreeObserver
import android.widget.ScrollView
import androidx.core.widget.NestedScrollView
import androidx.recyclerview.widget.RecyclerView
import com.futo.platformplayer.R

/**
 * Glassjay: lets page content scroll *under* the floating glass bottom pill (so the pill blurs it),
 * instead of the page stopping above it. The space is added as bottom padding inside each vertical
 * scrolling list (with clipToPadding off), so the last item can still scroll clear of the pill.
 */
object GlassInsets {
    private const val TAG_BASE = R.id.glass_insets_base

    fun attach(container: ViewGroup, bottomPx: () -> Int) {
        container.viewTreeObserver.addOnGlobalLayoutListener(ViewTreeObserver.OnGlobalLayoutListener {
            apply(container, bottomPx())
        })
    }

    fun apply(root: View, bottomPx: Int) {
        when {
            // Full-screen pagers (Shorts) run under the pill on purpose; their pages lay themselves out.
            root is androidx.viewpager2.widget.ViewPager2 -> return
            root is RecyclerView -> { if (root.layoutManager?.canScrollVertically() != false) pad(root, bottomPx) }
            root is ScrollView || root is NestedScrollView -> pad(root, bottomPx)
            root is ViewGroup -> for (i in 0 until root.childCount) {
                val c = root.getChildAt(i)
                if (c.visibility != View.GONE) apply(c, bottomPx)
            }
        }
    }

    private fun pad(v: View, bottomPx: Int) {
        val base = (v.getTag(TAG_BASE) as? Int) ?: v.paddingBottom.also { v.setTag(TAG_BASE, it) }
        val want = base + bottomPx
        if (v.paddingBottom != want) v.setPadding(v.paddingLeft, v.paddingTop, v.paddingRight, want)
        (v as? ViewGroup)?.let { if (it.clipToPadding) it.clipToPadding = false }
    }
}
