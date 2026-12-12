package com.futo.platformplayer.glass

import android.graphics.Outline
import android.view.View
import android.view.ViewOutlineProvider

/** Glassjay: rounds a view's corners by an amount (0 = square, 1 = full mini-player rounding). */
object GlassCorners {
    private const val MAX_DP = 22f

    fun set(view: View, amount: Float) {
        val r = MAX_DP * view.resources.displayMetrics.density * amount.coerceIn(0f, 1f)
        val p = view.outlineProvider as? Provider ?: Provider().also { view.outlineProvider = it; view.clipToOutline = true }
        if (p.radius != r) { p.radius = r; view.invalidateOutline() }

        // A light glass rim, like the bottom pill's, that fades in with the rounding.
        val rim = view.foreground as? android.graphics.drawable.GradientDrawable
            ?: android.graphics.drawable.GradientDrawable().also {
                it.setColor(android.graphics.Color.TRANSPARENT)
                it.setStroke((1f * view.resources.displayMetrics.density).toInt().coerceAtLeast(1), 0x33FFFFFF)
                view.foreground = it
            }
        rim.cornerRadius = r
        rim.alpha = (255 * amount.coerceIn(0f, 1f)).toInt()
    }

    /** Rounds a view's content area (its bounds minus padding): the mini player's inset thumbnail. */
    fun setInner(view: View, radiusPx: Float) {
        val p = view.outlineProvider as? InnerProvider ?: InnerProvider().also { view.outlineProvider = it; view.clipToOutline = true }
        p.radius = radiusPx
        view.invalidateOutline()
    }

    private class InnerProvider : ViewOutlineProvider() {
        var radius = 0f
        override fun getOutline(view: View, outline: Outline) = outline.setRoundRect(view.paddingLeft, view.paddingTop,
            view.width - view.paddingRight, view.height - view.paddingBottom, radius)
    }

    private class Provider : ViewOutlineProvider() {
        var radius = 0f
        override fun getOutline(view: View, outline: Outline) = outline.setRoundRect(0, 0, view.width, view.height, radius)
    }
}
