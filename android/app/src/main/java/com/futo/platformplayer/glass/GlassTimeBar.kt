package com.futo.platformplayer.glass

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.util.AttributeSet
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.util.UnstableApi
import androidx.media3.ui.DefaultTimeBar
import androidx.media3.ui.TimeBar

/**
 * Glassjay: the player's seek bar with rounded ends and a white lens knob. Media3's DefaultTimeBar
 * draws a square-ended bar, so this clips it to a rounded bar and draws the knob itself.
 */
@OptIn(UnstableApi::class)
class GlassTimeBar @JvmOverloads constructor(context: Context, attrs: AttributeSet? = null) : DefaultTimeBar(context, attrs) {
    private val d = resources.displayMetrics.density
    private var barHeight = 4f * d
    private var pad = 0f
    private var knob = 0f
    private var knobDragged = 0f
    private var position = 0L
    private var duration = C.TIME_UNSET
    private var scrub: Long? = null
    private val clip = Path()
    private val rect = RectF()
    private val knobPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE
        setShadowLayer(3f * d, 0f, 1f * d, Color.argb(110, 0, 0, 0))
    }

    init {
        val a = context.obtainStyledAttributes(attrs, androidx.media3.ui.R.styleable.DefaultTimeBar)
        barHeight = a.getDimension(androidx.media3.ui.R.styleable.DefaultTimeBar_bar_height, barHeight)
        val disabled = a.getDimension(androidx.media3.ui.R.styleable.DefaultTimeBar_scrubber_disabled_size, 0f)
        knob = a.getDimension(androidx.media3.ui.R.styleable.DefaultTimeBar_scrubber_enabled_size, 12f * d)
        knobDragged = a.getDimension(androidx.media3.ui.R.styleable.DefaultTimeBar_scrubber_dragged_size, 16f * d)
        val drawable = a.getDrawable(androidx.media3.ui.R.styleable.DefaultTimeBar_scrubber_drawable)
        // Same inset DefaultTimeBar gives its bar, so the knob and the bar line up.
        pad = if (drawable != null) (drawable.minimumWidth + 1) / 2f else (maxOf(disabled, knob, knobDragged) + 1) / 2f
        a.recycle()
        addListener(object : TimeBar.OnScrubListener {
            override fun onScrubStart(timeBar: TimeBar, position: Long) { scrub = position; invalidate() }
            override fun onScrubMove(timeBar: TimeBar, position: Long) { scrub = position; invalidate() }
            override fun onScrubStop(timeBar: TimeBar, position: Long, canceled: Boolean) { scrub = null; invalidate() }
        })
    }

    override fun setPosition(position: Long) { this.position = position; super.setPosition(position) }
    override fun setDuration(duration: Long) { this.duration = duration; super.setDuration(duration) }

    override fun onDraw(canvas: Canvas) {
        val left = paddingLeft + pad
        val right = width - paddingRight - pad
        val cy = height / 2f
        rect.set(left, cy - barHeight / 2f, right, cy + barHeight / 2f)
        clip.rewind()
        clip.addRoundRect(rect, barHeight / 2f, barHeight / 2f, Path.Direction.CW)
        val save = canvas.save()
        canvas.clipPath(clip)
        super.onDraw(canvas)
        canvas.restoreToCount(save)

        // Knob, only for bars that have one (the thin progress line under the video does not).
        if (knob < 3f * d || !isEnabled || duration == C.TIME_UNSET || duration <= 0) return
        val at = (scrub ?: position).coerceIn(0, duration)
        val x = left + (right - left) * (at.toFloat() / duration.toFloat())
        val r = minOf(if (scrub != null) knobDragged else knob, 18f * d) / 2f
        canvas.drawCircle(x.coerceIn(r, width - r), cy, r, knobPaint)
    }
}
