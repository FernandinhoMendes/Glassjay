package com.futo.platformplayer.glass

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.drawable.BitmapDrawable
import android.os.SystemClock
import android.view.View
import android.widget.ImageView
import androidx.recyclerview.widget.RecyclerView
import com.futo.platformplayer.R
import com.futo.platformplayer.Settings
import java.util.WeakHashMap

/**
 * Glassjay: a soft glow of each thumbnail's own colours behind it in the feeds, like Glassjay
 * Desktop's "Thumbnails" backdrop. Drawn under the list items, from a tiny blurred copy of each
 * thumbnail (made once per image), so it costs almost nothing while scrolling.
 * Switched by Settings → Appearance → Thumbnail glow.
 */
class GlassThumbGlow : RecyclerView.ItemDecoration() {
    private val glows = WeakHashMap<Bitmap, Bitmap>()
    private val paint = Paint(Paint.FILTER_BITMAP_FLAG).apply {
        alpha = 215
        colorFilter = ColorMatrixColorFilter(ColorMatrix().apply { setSaturation(1.5f) })
    }
    private val src = Rect(0, 0, TW, TH)
    private val dst = RectF()
    private val loc = IntArray(2)
    private val rvLoc = IntArray(2)
    private var pollUntil = 0L

    fun attach(rv: RecyclerView) {
        rv.addItemDecoration(this)
        // Let the glow spill past the list's own edges instead of being cut in a hard line.
        rv.addOnAttachStateChangeListener(object : View.OnAttachStateChangeListener {
            override fun onViewAttachedToWindow(v: View) { (v.parent as? android.view.ViewGroup)?.clipChildren = false }
            override fun onViewDetachedFromWindow(v: View) = Unit
        })
        (rv.parent as? android.view.ViewGroup)?.clipChildren = false
        // Images arrive after their row is shown; look again for a few seconds after rows change.
        rv.addOnChildAttachStateChangeListener(object : RecyclerView.OnChildAttachStateChangeListener {
            override fun onChildViewAttachedToWindow(view: View) { pollUntil = SystemClock.uptimeMillis() + 5000; rv.postInvalidateDelayed(350) }
            override fun onChildViewDetachedFromWindow(view: View) = Unit
        })
    }

    override fun onDraw(c: Canvas, parent: RecyclerView, state: RecyclerView.State) {
        if (!Settings.instance.appearance.thumbnailGlow) return
        parent.getLocationInWindow(rvLoc)
        for (i in 0 until parent.childCount) {
            val image = parent.getChildAt(i).findViewById<ImageView>(R.id.image_video_thumbnail) ?: continue
            if (image.width == 0 || !image.isShown) continue
            val bmp = bitmapOf(image.drawable) ?: continue
            val glow = glows[bmp] ?: makeGlow(bmp)?.also { glows[bmp] = it } ?: continue
            image.getLocationInWindow(loc)
            val x = (loc[0] - rvLoc[0]).toFloat(); val y = (loc[1] - rvLoc[1]).toFloat()
            // The glow picture is a bit bigger than the thumbnail (like desktop), plus its faded margin.
            val sx = image.width * GROW / CW; val sy = image.height * GROW / CH
            val cx = x + image.width / 2f; val cy = y + image.height / 2f
            dst.set(cx - TW * sx / 2f, cy - TH * sy / 2f, cx + TW * sx / 2f, cy + TH * sy / 2f)
            c.drawBitmap(glow, src, dst, paint)
        }
        if (SystemClock.uptimeMillis() < pollUntil) parent.postInvalidateDelayed(350)
    }

    /** The loaded picture, also when it sits inside a fade-in (layered) drawable. */
    private fun bitmapOf(d: android.graphics.drawable.Drawable?): Bitmap? = when (d) {
        is BitmapDrawable -> d.bitmap
        is android.graphics.drawable.LayerDrawable -> if (d.numberOfLayers > 0) bitmapOf(d.getDrawable(d.numberOfLayers - 1)) else null
        is android.graphics.drawable.DrawableWrapper -> bitmapOf(d.drawable)
        else -> null
    }?.takeIf { !it.isRecycled }

    /** A tiny copy of the thumbnail with a transparent margin, box-blurred so it scales up as a soft glow. */
    private fun makeGlow(source: Bitmap): Bitmap? = try {
        val soft = if (source.config == Bitmap.Config.HARDWARE) source.copy(Bitmap.Config.ARGB_8888, false) else source
        val tiny = Bitmap.createBitmap(TW, TH, Bitmap.Config.ARGB_8888)
        Canvas(tiny).drawBitmap(soft, null, Rect(MX, MY, MX + CW, MY + CH), Paint(Paint.FILTER_BITMAP_FLAG))
        if (soft !== source) soft.recycle()
        val px = IntArray(TW * TH)
        tiny.getPixels(px, 0, TW, 0, 0, TW, TH)
        repeat(3) { blur(px) }
        tiny.setPixels(px, 0, TW, 0, 0, TW, TH)
        tiny
    } catch (_: Throwable) { null }

    private fun blur(px: IntArray) {
        val out = IntArray(px.size)
        for (y in 0 until TH) for (x in 0 until TW) {
            var a = 0; var r = 0; var g = 0; var b = 0; var n = 0
            for (dy in -1..1) for (dx in -1..1) {
                val xx = x + dx; val yy = y + dy
                n++
                if (xx < 0 || yy < 0 || xx >= TW || yy >= TH) continue
                val p = px[yy * TW + xx]
                val pa = p ushr 24
                a += pa; r += ((p shr 16) and 0xFF) * pa; g += ((p shr 8) and 0xFF) * pa; b += (p and 0xFF) * pa
            }
            out[y * TW + x] = if (a == 0) 0 else ((a / n) shl 24) or ((r / a) shl 16) or ((g / a) shl 8) or (b / a)
        }
        System.arraycopy(out, 0, px, 0, px.size)
    }

    companion object {
        private const val CW = 16; private const val CH = 9   // thumbnail area inside the tiny bitmap
        private const val MX = 4; private const val MY = 4    // transparent margin the blur fades into
        private const val GROW = 1.28f                        // glow size relative to the thumbnail
        private const val TW = CW + 2 * MX; private const val TH = CH + 2 * MY
    }
}
