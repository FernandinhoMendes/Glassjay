package com.futo.platformplayer.glass

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.RenderEffect
import android.graphics.RenderNode
import android.graphics.Shader
import android.os.Build
import android.util.AttributeSet
import android.view.View
import android.view.ViewGroup
import android.view.ViewTreeObserver
import android.widget.FrameLayout
import com.futo.platformplayer.R

/**
 * Glassjay: a frosted-glass panel. On Android 12+ it draws a live, blurred copy of what is
 * behind it (the activity's content), then a dark tint, a soft top sheen and a hairline outline.
 * Older Android versions get the tint only (a bit more opaque so text stays readable).
 */
class GlassPanel @JvmOverloads constructor(
    context: Context, attrs: AttributeSet? = null, defStyle: Int = 0
) : FrameLayout(context, attrs, defStyle) {

    var cornerRadius: Float
    var roundBottom: Boolean
    var tintColor: Int
    var blurRadius: Float
    /** Thicker, more 3D glass: a bright top highlight, a shaded belly, a lit bottom lip and a drop shadow. */
    private val depth: Boolean
    private val depthPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val shadePaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val lipPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 1.6f * resources.displayMetrics.density
    }
    private val lip = Path()
    // A soft shadow under the panel (drawn just outside it; the parent must not clip its children).
    // Built from a few faint rings instead of a blur or an elevation shadow: both of those crashed the emulator's GPU.
    private val shadowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val shadowRect = RectF()

    private val density = resources.displayMetrics.density
    private val clip = Path()
    private val outline = Path()
    private val rect = RectF()
    private val tintPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val sheenPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 1.2f * resources.displayMetrics.density
        color = context.getColor(R.color.glass_outline)
    }
    private val edgeGlowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 6f * resources.displayMetrics.density
        maskFilter = android.graphics.BlurMaskFilter(4f * resources.displayMetrics.density, android.graphics.BlurMaskFilter.Blur.NORMAL)
    }

    private val canBlur = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
    private var node: RenderNode? = null
    private var blurEffect: RenderEffect? = null
    private val loc = IntArray(2)
    private val srcLoc = IntArray(2)
    private val preDraw = ViewTreeObserver.OnPreDrawListener { capture(); true }

    init {
        val a = context.obtainStyledAttributes(attrs, R.styleable.GlassPanel)
        cornerRadius = a.getDimension(R.styleable.GlassPanel_glassRadius, 24f * density)
        roundBottom = a.getBoolean(R.styleable.GlassPanel_glassRoundBottom, true)
        tintColor = a.getColor(R.styleable.GlassPanel_glassTint, context.getColor(R.color.glass_tint))
        blurRadius = a.getDimension(R.styleable.GlassPanel_glassBlur, 28f * density)
        depth = a.getBoolean(R.styleable.GlassPanel_glassDepth, false)
        a.recycle()
        setWillNotDraw(false)
        if (!canBlur) tintColor = Color.argb(maxOf(Color.alpha(tintColor), 0xE6), Color.red(tintColor), Color.green(tintColor), Color.blue(tintColor))
        tintPaint.color = tintColor
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        if (!canBlur) return
        viewTreeObserver.addOnPreDrawListener(preDraw)
    }

    override fun onDetachedFromWindow() {
        viewTreeObserver.removeOnPreDrawListener(preDraw)
        node?.discardDisplayList()
        super.onDetachedFromWindow()
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        rect.set(0f, 0f, w.toFloat(), h.toFloat())
        clip.reset()
        val r = cornerRadius
        val radii = if (roundBottom) floatArrayOf(r, r, r, r, r, r, r, r) else floatArrayOf(r, r, r, r, 0f, 0f, 0f, 0f)
        clip.addRoundRect(rect, radii, Path.Direction.CW)
        val inset = strokePaint.strokeWidth / 2f
        outline.reset()
        outline.addRoundRect(RectF(inset, inset, w - inset, h - inset), radii, Path.Direction.CW)
        sheenPaint.shader = LinearGradient(0f, 0f, 0f, h.toFloat(),
            intArrayOf(context.getColor(R.color.glass_sheen), Color.TRANSPARENT), floatArrayOf(0f, 0.6f), Shader.TileMode.CLAMP)
        // Liquid-glass rim: light catches the top edge strongly and the bottom edge softly.
        strokePaint.shader = LinearGradient(0f, 0f, 0f, h.toFloat(),
            intArrayOf(Color.argb(150, 255, 255, 255), Color.argb(28, 255, 255, 255), Color.argb(14, 255, 255, 255), Color.argb(70, 255, 255, 255)),
            floatArrayOf(0f, 0.35f, 0.7f, 1f), Shader.TileMode.CLAMP)
        // Soft inner glow along the edge, like light bending through thick glass.
        edgeGlowPaint.shader = LinearGradient(0f, 0f, 0f, h.toFloat(),
            intArrayOf(Color.argb(40, 255, 255, 255), Color.TRANSPARENT, Color.argb(22, 255, 255, 255)),
            floatArrayOf(0f, 0.5f, 1f), Shader.TileMode.CLAMP)
        if (depth) {
            // Bright at the very top, clear in the middle, shaded towards the bottom: a rounded slab of glass.
            // Two plain two-colour gradients: one four-stop gradient here crashed the emulator's GPU.
            depthPaint.shader = LinearGradient(0f, 0f, 0f, h * 0.42f,
                Color.argb(66, 255, 255, 255), Color.argb(0, 255, 255, 255), Shader.TileMode.CLAMP)
            shadePaint.shader = LinearGradient(0f, h * 0.5f, 0f, h.toFloat(),
                Color.argb(0, 0, 0, 10), Color.argb(70, 0, 0, 10), Shader.TileMode.CLAMP)
            // A second rim just inside the first: strong light on top, a thin lit lip at the bottom.
            val li = strokePaint.strokeWidth + lipPaint.strokeWidth / 2f
            val lr = (r - li).coerceAtLeast(0f)
            lip.reset()
            lip.addRoundRect(RectF(li, li, w - li, h - li), lr, lr, Path.Direction.CW)
            lipPaint.shader = LinearGradient(0f, 0f, 0f, h.toFloat(),
                intArrayOf(Color.argb(120, 255, 255, 255), Color.TRANSPARENT, Color.TRANSPARENT, Color.argb(56, 255, 255, 255)),
                floatArrayOf(0f, 0.28f, 0.8f, 1f), Shader.TileMode.CLAMP)
        }
    }

    /**
     * Records what is behind this panel into a blurred RenderNode (Android 12+).
     * Only views drawn *below* the panel are recorded (each ancestor's background and the siblings
     * under the branch that leads to the panel). Recording a view that contains the panel would
     * make the panel's display list contain itself and crash the render thread.
     */
    private fun capture() {
        if (!canBlur || width == 0 || height == 0 || !isShown || capturing > 0) return
        val chain = ArrayList<View>()
        var v: View = this
        while (true) { chain.add(v); v = (v.parent as? ViewGroup) ?: break }
        chain.reverse() // root first, panel last

        val n = node ?: RenderNode("glass").also { node = it }
        getLocationInWindow(loc)
        n.setPosition(0, 0, width, height)
        n.setRenderEffect(blurEffect ?: RenderEffect.createChainEffect(
            RenderEffect.createColorFilterEffect(android.graphics.ColorMatrixColorFilter(android.graphics.ColorMatrix().apply { setSaturation(1.7f) })),
            RenderEffect.createBlurEffect(blurRadius, blurRadius, Shader.TileMode.CLAMP)
        ).also { blurEffect = it })
        val c = n.beginRecording(width, height)
        capturing++
        try {
            for (i in 0 until chain.size - 1) {
                val parent = chain[i] as ViewGroup
                val branch = chain[i + 1]
                parent.background?.let { bg ->
                    parent.getLocationInWindow(srcLoc)
                    c.save(); c.translate((srcLoc[0] - loc[0]).toFloat(), (srcLoc[1] - loc[1]).toFloat())
                    bg.draw(c); c.restore()
                }
                for (j in 0 until parent.childCount) {
                    val child = parent.getChildAt(j)
                    if (child === branch) continue
                    if (child.z > branch.z || (child.z == branch.z && j > parent.indexOfChild(branch))) continue
                    if (child.visibility != VISIBLE || child.alpha <= 0f || child.width == 0) continue
                    child.getLocationInWindow(srcLoc)
                    val count = c.save()
                    c.translate((srcLoc[0] - loc[0] - child.scrollX).toFloat(), (srcLoc[1] - loc[1] - child.scrollY).toFloat())
                    if (child.alpha < 1f) c.saveLayerAlpha(null, (child.alpha * 255).toInt())
                    child.draw(c)
                    c.restoreToCount(count)
                }
            }
        } finally {
            capturing--
            n.endRecording()
        }
        invalidate()
    }

    override fun draw(canvas: Canvas) {
        // Skip ourselves (and every other glass panel) while a panel is capturing its backdrop.
        if (capturing > 0) return
        super.draw(canvas)
    }

    override fun onDraw(canvas: Canvas) {
        if (depth) {
            // Rings just outside the edge, fading outwards and sitting a little lower than the panel.
            val step = 1.5f * density
            shadowPaint.strokeWidth = step
            for (i in 0 until 7) {
                val out = step * (i + 0.5f)
                val drop = 0.5f * density * (i + 1)
                shadowPaint.color = Color.argb(46 - i * 6, 0, 0, 8)
                shadowRect.set(-out, -out + drop, width + out, height + out + drop)
                canvas.drawRoundRect(shadowRect, cornerRadius + out, cornerRadius + out, shadowPaint)
            }
        }
        canvas.save()
        canvas.clipPath(clip)
        val n = node
        if (canBlur && n != null && n.hasDisplayList() && canvas.isHardwareAccelerated) canvas.drawRenderNode(n)
        canvas.drawRect(rect, tintPaint)
        canvas.drawRect(rect, sheenPaint)
        canvas.drawPath(clip, edgeGlowPaint)
        if (depth) {
            canvas.drawRect(0f, 0f, rect.right, rect.bottom * 0.42f, depthPaint)
            canvas.drawRect(0f, rect.bottom * 0.5f, rect.right, rect.bottom, shadePaint)
            canvas.drawPath(lip, lipPaint)
        }
        canvas.restore()
        canvas.drawPath(outline, strokePaint)
    }

    companion object {
        private var capturing = 0
    }
}
