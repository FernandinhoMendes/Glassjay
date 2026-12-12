package com.futo.platformplayer.glass

import android.graphics.Bitmap
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.drawable.Drawable
import android.widget.ImageView
import com.bumptech.glide.Glide
import com.bumptech.glide.request.target.CustomTarget
import com.bumptech.glide.request.transition.Transition

/**
 * Glassjay: an ambient glow for the Shorts page — the short's own picture, blurred and dimmed,
 * filling the space behind the video (and under the floating bottom pill) instead of plain black.
 */
object GlassAmbient {
    private const val W = 18
    private const val H = 32

    fun show(into: ImageView, thumbnailUrl: String?) {
        if (thumbnailUrl.isNullOrBlank()) { into.setImageDrawable(null); return }
        Glide.with(into).asBitmap().load(thumbnailUrl).override(96, 170).centerCrop().into(object : CustomTarget<Bitmap>() {
            override fun onResourceReady(resource: Bitmap, transition: Transition<in Bitmap>?) {
                val tiny = try {
                    val soft = if (resource.config == Bitmap.Config.HARDWARE) resource.copy(Bitmap.Config.ARGB_8888, false) else resource
                    Bitmap.createScaledBitmap(soft, W, H, true).let { blur(it) }
                } catch (_: Throwable) { null } ?: return
                into.scaleType = ImageView.ScaleType.CENTER_CROP
                // More colour, less brightness: a glow, not a second picture.
                into.colorFilter = ColorMatrixColorFilter(ColorMatrix().apply {
                    setSaturation(1.6f)
                    postConcat(ColorMatrix().apply { setScale(0.8f, 0.8f, 0.8f, 1f) })
                })
                into.setImageBitmap(tiny)
            }
            override fun onLoadCleared(placeholder: Drawable?) { into.setImageDrawable(null) }
        })
    }

    private fun blur(b: Bitmap): Bitmap {
        val px = IntArray(W * H)
        b.getPixels(px, 0, W, 0, 0, W, H)
        repeat(3) {
            val out = IntArray(px.size)
            for (y in 0 until H) for (x in 0 until W) {
                var r = 0; var g = 0; var bl = 0; var n = 0
                for (dy in -1..1) for (dx in -1..1) {
                    val xx = (x + dx).coerceIn(0, W - 1); val yy = (y + dy).coerceIn(0, H - 1)
                    val p = px[yy * W + xx]
                    r += (p shr 16) and 0xFF; g += (p shr 8) and 0xFF; bl += p and 0xFF; n++
                }
                out[y * W + x] = (0xFF shl 24) or ((r / n) shl 16) or ((g / n) shl 8) or (bl / n)
            }
            System.arraycopy(out, 0, px, 0, px.size)
        }
        return Bitmap.createBitmap(px, W, H, Bitmap.Config.ARGB_8888)
    }
}
