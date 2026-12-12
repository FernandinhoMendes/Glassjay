package com.futo.platformplayer.views.others

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Shader
import android.util.AttributeSet
import android.view.animation.PathInterpolator
import androidx.appcompat.widget.AppCompatImageView
import com.futo.platformplayer.R
import com.futo.platformplayer.constructs.Event1

/**
 * Glassjay: an iOS / Glassjay-desktop style switch, drawn in code — a glass track that fills with
 * the accent colour when on, and a white lens knob that slides across. Same API as FUTO's Toggle.
 */
class Toggle : AppCompatImageView {
    var value: Boolean = false
        private set;

    val onValueChanged = Event1<Boolean>();

    private var _progress = 0f
    private var _animator: ValueAnimator? = null
    private val _density = resources.displayMetrics.density
    private val _track = RectF()
    private val _trackPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val _rimPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 1f * _density }
    private val _knobPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE
        setShadowLayer(3f * _density, 0f, 1f * _density, Color.argb(90, 0, 0, 0))
    }
    private val _knobRim = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 0.8f * _density; color = Color.argb(40, 0, 0, 0) }
    private val _accent = context.getColor(R.color.glass_accent)

    constructor(context: Context, attrs: AttributeSet? = null) : super(context, attrs) {
        isClickable = true;
        setOnClickListener {
            setValue(!value);
            onValueChanged.emit(value);
        };
        setImageDrawable(null)
        val attrArr = context.obtainStyledAttributes(attrs, R.styleable.Toggle, 0, 0);
        val toggleEnabled = attrArr.getBoolean(R.styleable.Toggle_toggleEnabled, false);
        attrArr.recycle()
        setValue(toggleEnabled, false);
    }

    fun setValue(v: Boolean, animated: Boolean = true, withEvent: Boolean = false) {
        if (value == v) {
            return;
        }

        value = v;

        _animator?.cancel()
        val target = if (v) 1f else 0f
        if (animated && isAttachedToWindow) {
            _animator = ValueAnimator.ofFloat(_progress, target).apply {
                duration = 260
                interpolator = PathInterpolator(0.3f, 1.35f, 0.5f, 1f) // a little springy overshoot
                addUpdateListener { _progress = it.animatedValue as Float; invalidate() }
                start()
            }
        } else {
            _progress = target
            invalidate()
        }

        if(withEvent)
            onValueChanged.emit(value);
    }

    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        // No image any more, so wrap_content gets the switch's own size (about the old drawable's).
        val w = resolveSize((48f * _density).toInt() + paddingLeft + paddingRight, widthMeasureSpec)
        val h = resolveSize((30f * _density).toInt() + paddingTop + paddingBottom, heightMeasureSpec)
        setMeasuredDimension(w, h)
    }

    override fun onDraw(canvas: Canvas) {
        val availW = (width - paddingLeft - paddingRight).toFloat()
        val availH = (height - paddingTop - paddingBottom).toFloat()
        if (availW <= 0f || availH <= 0f) return
        // Track keeps an iOS-like 1.65:1 shape, centred in the view.
        var h = minOf(availH, availW / 1.65f, 30f * _density)
        val w = h * 1.65f
        val left = paddingLeft + (availW - w) / 2f
        val top = paddingTop + (availH - h) / 2f
        _track.set(left, top, left + w, top + h)
        val r = h / 2f
        val p = _progress.coerceIn(0f, 1f)

        // Off: glass (white fill with a sheen). On: accent glass.
        val offTop = Color.argb(70, 255, 255, 255); val offBottom = Color.argb(30, 255, 255, 255)
        val onTop = blend(_accent, Color.WHITE, 0.22f); val onBottom = _accent
        _trackPaint.shader = LinearGradient(0f, top, 0f, top + h,
            mix(offTop, onTop, p), mix(offBottom, onBottom, p), Shader.TileMode.CLAMP)
        canvas.drawRoundRect(_track, r, r, _trackPaint)
        _rimPaint.shader = LinearGradient(0f, top, 0f, top + h,
            Color.argb(110, 255, 255, 255), Color.argb(25, 255, 255, 255), Shader.TileMode.CLAMP)
        canvas.drawRoundRect(_track, r, r, _rimPaint)

        // Knob: white lens with a soft shadow.
        val inset = 2.5f * _density
        val kr = r - inset
        val cx = _track.left + inset + kr + (w - 2 * inset - 2 * kr) * p
        val cy = _track.centerY()
        canvas.drawCircle(cx, cy, kr, _knobPaint)
        canvas.drawCircle(cx, cy, kr, _knobRim)
    }

    private fun mix(a: Int, b: Int, t: Float): Int {
        val u = t.coerceIn(0f, 1f)
        return Color.argb(
            (Color.alpha(a) + (Color.alpha(b) - Color.alpha(a)) * u).toInt(),
            (Color.red(a) + (Color.red(b) - Color.red(a)) * u).toInt(),
            (Color.green(a) + (Color.green(b) - Color.green(a)) * u).toInt(),
            (Color.blue(a) + (Color.blue(b) - Color.blue(a)) * u).toInt())
    }

    private fun blend(a: Int, b: Int, t: Float): Int = mix(a, b, t)
}
