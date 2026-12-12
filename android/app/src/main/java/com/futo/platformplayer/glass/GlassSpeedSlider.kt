package com.futo.platformplayer.glass

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.res.ResourcesCompat
import com.futo.platformplayer.R
import java.util.Locale
import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * Glassjay: playback speed as a glass slider with a notch per preset speed. Dragging snaps to the
 * nearest notch (with a haptic tick); the − / + buttons still step by the custom step size.
 */
class GlassSpeedSlider(context: Context, private val presets: List<Double>, private val step: Double, initial: Double,
                       private val onSpeed: (Double) -> Unit) : LinearLayout(context) {
    private val d = resources.displayMetrics.density
    private val slider = Track(context)
    var speed: Double = initial
        private set

    init {
        orientation = HORIZONTAL
        gravity = Gravity.CENTER_VERTICAL
        setPadding((10 * d).toInt(), (4 * d).toInt(), (10 * d).toInt(), (4 * d).toInt())
        addView(stepButton("−") { applySpeed(maxOf(0.1, round2(speed - step))) })
        addView(slider, LayoutParams(0, (58 * d).toInt(), 1f))
        addView(stepButton("+") { applySpeed(minOf(5.0, round2(speed + step))) })
    }

    fun setSpeed(v: Double) { speed = v; slider.invalidate() }

    private fun applySpeed(v: Double) {
        if (v == speed) return
        speed = v
        slider.invalidate()
        onSpeed(v)
    }

    private fun round2(v: Double) = (v * 100).roundToInt() / 100.0

    private fun stepButton(text: String, click: () -> Unit) = TextView(context).apply {
        this.text = text
        textSize = 18f
        setTextColor(Color.WHITE)
        gravity = Gravity.CENTER
        setBackgroundResource(R.drawable.background_button_round)
        layoutParams = LayoutParams((40 * d).toInt(), (40 * d).toInt())
        setOnClickListener { click() }
        contentDescription = if (text == "+") "Faster" else "Slower"
    }

    /** Where a speed sits on the track, 0..1 — presets are evenly spaced, in-between speeds interpolate. */
    private fun fractionOf(v: Double): Float {
        if (presets.size < 2) return 0.5f
        if (v <= presets.first()) return 0f
        if (v >= presets.last()) return 1f
        for (i in 0 until presets.size - 1) {
            val a = presets[i]; val b = presets[i + 1]
            if (v in a..b) return ((i + (v - a) / (b - a)) / (presets.size - 1)).toFloat()
        }
        return 0f
    }

    private fun label(v: Double): String {
        val s = String.format(Locale.US, "%.2f", v).trimEnd('0').trimEnd('.')
        return "$s×"
    }

    @SuppressLint("ViewConstructor")
    private inner class Track(context: Context) : View(context) {
        private val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG)
        private val rimPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = d; color = Color.argb(60, 255, 255, 255) }
        private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = context.getColor(R.color.glass_accent) }
        private val notchPaint = Paint(Paint.ANTI_ALIAS_FLAG)
        private val knobPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE; setShadowLayer(4 * d, 0f, d, Color.argb(100, 0, 0, 0)) }
        private val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            textSize = 10.5f * d; textAlign = Paint.Align.CENTER
            typeface = ResourcesCompat.getFont(context, R.font.inter_light) ?: Typeface.DEFAULT
        }
        private val bubblePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            textSize = 12f * d; textAlign = Paint.Align.CENTER; color = Color.WHITE
            typeface = ResourcesCompat.getFont(context, R.font.inter_semibold) ?: Typeface.DEFAULT_BOLD
        }
        private val rect = RectF()
        private var dragFraction: Float? = null
        private var lastNotch = -1

        init { setLayerType(LAYER_TYPE_SOFTWARE, null) } // knob shadow

        private val pad get() = 14 * d
        private val trackY get() = height * 0.42f
        private fun xOf(f: Float) = pad + (width - 2 * pad) * f

        override fun onDraw(canvas: Canvas) {
            val f = dragFraction ?: fractionOf(speed)
            val th = 6 * d
            rect.set(pad, trackY - th / 2, width - pad, trackY + th / 2)
            trackPaint.shader = LinearGradient(0f, rect.top, 0f, rect.bottom, Color.argb(70, 255, 255, 255), Color.argb(30, 255, 255, 255), Shader.TileMode.CLAMP)
            canvas.drawRoundRect(rect, th / 2, th / 2, trackPaint)
            canvas.drawRoundRect(rect, th / 2, th / 2, rimPaint)
            rect.right = xOf(f)
            canvas.drawRoundRect(rect, th / 2, th / 2, fillPaint)

            val n = presets.size
            val every = if (n <= 9) 1 else 2
            presets.forEachIndexed { i, p ->
                val x = xOf(if (n < 2) 0.5f else i.toFloat() / (n - 1))
                val on = x <= xOf(f) + 0.5f
                notchPaint.color = if (on) Color.argb(220, 255, 255, 255) else Color.argb(120, 255, 255, 255)
                canvas.drawCircle(x, trackY, 1.8f * d, notchPaint)
                val near = abs(p - speed) < 0.001
                if (i % every == 0 || p == 1.0 || i == n - 1) {
                    textPaint.color = if (near) Color.WHITE else Color.argb(170, 235, 240, 250)
                    canvas.drawText(label(p), x, trackY + 24 * d, textPaint)
                }
            }

            val kx = xOf(f)
            canvas.drawCircle(kx, trackY, 11 * d, knobPaint)
            if (dragFraction != null) canvas.drawText(label(speed), kx, trackY - 17 * d, bubblePaint)
        }

        @SuppressLint("ClickableViewAccessibility")
        override fun onTouchEvent(e: MotionEvent): Boolean {
            if (presets.size < 2) return false
            val f = ((e.x - pad) / (width - 2 * pad)).coerceIn(0f, 1f)
            val notch = (f * (presets.size - 1)).roundToInt()
            when (e.actionMasked) {
                MotionEvent.ACTION_DOWN, MotionEvent.ACTION_MOVE -> {
                    parent?.requestDisallowInterceptTouchEvent(true)
                    // Sticky: the knob follows the finger but is pulled onto a notch when close to it.
                    val nf = notch.toFloat() / (presets.size - 1)
                    val stick = 0.35f / (presets.size - 1)
                    dragFraction = if (abs(f - nf) < stick) nf else f
                    if (notch != lastNotch) {
                        lastNotch = notch
                        performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
                        applySpeed(presets[notch])
                    }
                    invalidate()
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                    dragFraction = null
                    lastNotch = -1
                    applySpeed(presets[notch])
                    invalidate()
                }
            }
            return true
        }
    }
}
