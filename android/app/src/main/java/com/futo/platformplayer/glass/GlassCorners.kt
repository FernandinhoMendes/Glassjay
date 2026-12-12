package com.futo.platformplayer.glass

import android.graphics.Outline
import android.view.View
import android.view.ViewOutlineProvider

/** Glassjay: rounds a view's corners by an amount (0 = square, 1 = full mini-player rounding). */
object GlassCorners {
    private const val MAX_DP = 18f

    fun set(view: View, amount: Float) {
        val r = MAX_DP * view.resources.displayMetrics.density * amount.coerceIn(0f, 1f)
        val p = view.outlineProvider as? Provider ?: Provider().also { view.outlineProvider = it; view.clipToOutline = true }
        if (p.radius != r) { p.radius = r; view.invalidateOutline() }
    }

    private class Provider : ViewOutlineProvider() {
        var radius = 0f
        override fun getOutline(view: View, outline: Outline) = outline.setRoundRect(0, 0, view.width, view.height, radius)
    }
}
