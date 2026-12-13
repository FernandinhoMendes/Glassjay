package com.futo.platformplayer.views.overlays.slideup

import android.animation.Animator
import android.animation.AnimatorSet
import android.animation.ObjectAnimator
import android.content.Context
import android.util.AttributeSet
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.LinearLayout
import android.widget.RelativeLayout
import android.widget.TextView
import androidx.core.animation.doOnEnd
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.children
import androidx.core.view.isVisible
import com.futo.platformplayer.R
import com.futo.platformplayer.applyBottomOverlayInsets
import com.futo.platformplayer.constructs.Event0

class SlideUpMenuOverlay : RelativeLayout {
    private var _container: ViewGroup? = null;
    private lateinit var _textTitle: TextView;
    private lateinit var _textCancel: TextView;
    private lateinit var _textOK: TextView;
    private lateinit var _viewBackground: View;
    private lateinit var _viewOverlayContainer: LinearLayout;
    private lateinit var _viewContainer: LinearLayout;
    private var _animated: Boolean = true;

    var groupItems: List<View>;

    var isVisible = false
        private set;

    val onOK = Event0();
    val onCancel = Event0();

    constructor(context: Context, attrs: AttributeSet? = null): super(context, attrs) {
        init(false, null);
        groupItems = listOf();
    }

    constructor(context: Context, parent: ViewGroup, titleText: String, okText: String?, animated: Boolean, items: List<View>, hideButtons: Boolean = false): super(context){
        init(animated, okText);
        _container = parent;
        _container!!.removeAllViews();
        _container!!.addView(this);
        if (_container!!.isVisible) {
            isVisible = true
            _viewBackground.alpha = 1.0f;
            _viewOverlayContainer.translationY = 0.0f;
        }

        _textTitle.text = titleText;
        groupItems = items;

        if(hideButtons) {
            _textCancel.visibility = GONE;
            _textOK.visibility = GONE;
            _textTitle.textAlignment = TextView.TEXT_ALIGNMENT_CENTER;
        }

        setItems(items);

        if (!isVisible) {
            _viewOverlayContainer.measure(View.MeasureSpec.UNSPECIFIED, View.MeasureSpec.UNSPECIFIED);
            _viewOverlayContainer.translationY = _viewOverlayContainer.measuredHeight.toFloat()
            _viewBackground.alpha = 0f;
        }
    }


    constructor(context: Context, parent: ViewGroup, titleText: String, okText: String?, animated: Boolean, vararg items: View?)
        : this(context, parent, titleText, okText, animated, items.filterNotNull().toList())

    fun setItems(items: List<View>) {
        _viewContainer.removeAllViews();

        // Glassjay: loose rows that follow each other share one glass card, like a group does.
        var card: LinearLayout? = null;
        for (item in items) {
            (item.parent as? ViewGroup)?.removeView(item);
            if (item is SlideUpMenuItem) {
                val c = card ?: LinearLayout(context).apply {
                    orientation = LinearLayout.VERTICAL;
                    setBackgroundResource(R.drawable.glass_list_card);
                    clipToOutline = true;
                    dividerDrawable = context.getDrawable(R.drawable.glass_list_divider);
                    showDividers = LinearLayout.SHOW_DIVIDER_MIDDLE;
                    layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
                        topMargin = (12 * resources.displayMetrics.density).toInt();
                    };
                    _viewContainer.addView(this);
                    card = this;
                };
                c.addView(item);
            } else {
                card = null;
                _viewContainer.addView(item);
            }

            if (item is SlideUpMenuGroup)
                item.setParentClickListener { hide() };
            else if(item is SlideUpMenuItem)
                item.setParentClickListener { hide() };
        }

        groupItems = items;
    }

    private fun init(animated: Boolean, okText: String?){
        LayoutInflater.from(context).inflate(R.layout.overlay_slide_up_menu, this, true);

        applyBottomOverlayInsets(WindowInsetsCompat.Type.systemBars());

        _animated = animated;

        _textTitle = findViewById(R.id.overlay_slide_up_menu_title);
        _viewContainer = findViewById(R.id.overlay_slide_up_menu_items);
        _textCancel = findViewById(R.id.overlay_slide_up_menu_cancel);
        _textOK = findViewById(R.id.overlay_slide_up_menu_ok);
        setOk(okText);

        _viewBackground = findViewById(R.id.overlay_slide_up_menu_background);
        _viewOverlayContainer = findViewById(R.id.overlay_slide_up_menu_ovelay_container);

        // Glassjay: keep the glass sheet under the menu while it slides.
        val glass = findViewById<View>(R.id.overlay_slide_up_menu_glass);
        _viewOverlayContainer.viewTreeObserver.addOnPreDrawListener {
            glass.translationY = _viewOverlayContainer.translationY;
            true
        };

        _viewBackground.setOnClickListener {
            onCancel.emit();
            hide();
        };

        _textCancel.setOnClickListener {
            onCancel.emit();
            hide();
        };
    }

    fun setOk(textOk: String?) {
        if (textOk == null)
            _textOK.visibility = View.GONE;
        else {
            _textOK.text = textOk;
            _textOK.setOnClickListener {
                onOK.emit();
            };
            _textOK.visibility = View.VISIBLE;
        }
    }
    fun getSlideUpItemByTag(itemTag: Any?): SlideUpMenuItem? {
        for(view in groupItems){
            if(view is SlideUpMenuItem && view.itemTag == itemTag)
                return view;
        }
        return null;
    }

    fun selectOption(groupTag: Any?, itemTag: Any?, multiSelect: Boolean = false, toggle: Boolean = false): Boolean {
        var didSelect = false;
        for(view in groupItems) {
            if(view is SlideUpMenuGroup && view.groupTag == groupTag)
                didSelect = didSelect || view.selectItem(itemTag);
        }
        if(groupTag == null)
            for(item in groupItems)
                if(item is SlideUpMenuItem) {
                    if(multiSelect) {
                        if(item.itemTag == itemTag)
                            didSelect = didSelect || item.setOptionSelected(!toggle || !item.selectedOption);
                    }
                    else
                        didSelect = didSelect || item.setOptionSelected(item.itemTag == itemTag && (!toggle || !item.selectedOption));
                }
        return didSelect;
    }

    fun show(){
        if (isVisible) {
            return;
        }

        isVisible = true;
        _container?.visibility = View.VISIBLE;
        clearBottomPill();

        if (_animated) {
            val animations = arrayListOf<Animator>();
            animations.add(ObjectAnimator.ofFloat(_viewBackground, "alpha", 0.0f, 1.0f).setDuration(ANIMATION_DURATION_MS));
            animations.add(ObjectAnimator.ofFloat(_viewOverlayContainer, "translationY", _viewOverlayContainer.measuredHeight.toFloat(), 0.0f).setDuration(ANIMATION_DURATION_MS));

            val animatorSet = AnimatorSet();
            animatorSet.playTogether(animations);
            animatorSet.start();
        } else {
            _viewBackground.alpha = 1.0f;
            _viewOverlayContainer.translationY = 0.0f;
        }
    }

    // Glassjay: when the floating bottom pill is on screen, leave room so the last rows scroll clear of it.
    private fun clearBottomPill() {
        val d = resources.displayMetrics.density;
        var extra = 0;
        val pill = rootView.findViewById<View>(R.id.bottom_bar_glass);
        if (pill != null && pill.isShown && rootView.height > 0) {
            val loc = IntArray(2);
            pill.getLocationInWindow(loc);
            extra = (rootView.height - loc[1] - paddingBottom).coerceAtLeast(0);
        }
        val want = (20 * d).toInt() + extra;
        if (_viewContainer.paddingBottom != want) {
            _viewContainer.setPadding(_viewContainer.paddingLeft, _viewContainer.paddingTop, _viewContainer.paddingRight, want);
            _viewOverlayContainer.measure(
                View.MeasureSpec.makeMeasureSpec(rootView.width, View.MeasureSpec.AT_MOST), View.MeasureSpec.UNSPECIFIED);
        }
    }

    fun hide(animate: Boolean = true){
        if (!isVisible) {
            return
        }

        isVisible = false;
        if (_animated && animate) {
            val animations = arrayListOf<Animator>();
            // Glassjay: start from where the sheet is now (it may have been dragged part of the way down).
            val full = _viewOverlayContainer.measuredHeight.toFloat();
            val from = _viewOverlayContainer.translationY.coerceIn(0f, full);
            val duration = if (full > 0f) (ANIMATION_DURATION_MS * (1f - from / full)).toLong().coerceAtLeast(120L) else ANIMATION_DURATION_MS;
            animations.add(ObjectAnimator.ofFloat(_viewBackground, "alpha", _viewBackground.alpha, 0.0f).setDuration(duration));
            animations.add(ObjectAnimator.ofFloat(_viewOverlayContainer, "translationY", from, full).setDuration(duration));

            val animatorSet = AnimatorSet();
            animatorSet.doOnEnd {
                _container?.post {
                    _container?.visibility = View.GONE;
                }
            };

            animatorSet.playTogether(animations);
            animatorSet.start();
        } else {
            _viewBackground.alpha = 0.0f;
            _viewOverlayContainer.translationY = _viewOverlayContainer.measuredHeight.toFloat();
            _container?.visibility = View.GONE;
        }
    }

    // Glassjay: swipe the sheet down to close it. The drag starts on the sheet when its list is at the top.
    private var _dragDownX = 0f;
    private var _dragDownY = 0f;
    private var _dragStartY = 0f;
    private var _dragArmed = false;
    private var _dragging = false;
    private var _dragVelocity: android.view.VelocityTracker? = null;
    private val _dragSlop by lazy { android.view.ViewConfiguration.get(context).scaledTouchSlop };

    override fun dispatchTouchEvent(ev: android.view.MotionEvent): Boolean {
        if (!isVisible || !_animated)
            return super.dispatchTouchEvent(ev);

        when (ev.actionMasked) {
            android.view.MotionEvent.ACTION_DOWN -> {
                _dragDownX = ev.x;
                _dragDownY = ev.y;
                _dragging = false;
                _dragArmed = ev.y >= _viewOverlayContainer.top + _viewOverlayContainer.translationY && !listCanScrollUp(ev);
                _dragVelocity?.recycle();
                _dragVelocity = android.view.VelocityTracker.obtain();
                _dragVelocity?.addMovement(ev);
            }
            android.view.MotionEvent.ACTION_MOVE -> {
                _dragVelocity?.addMovement(ev);
                if (!_dragging && _dragArmed) {
                    val dy = ev.y - _dragDownY;
                    val dx = Math.abs(ev.x - _dragDownX);
                    if (dy > _dragSlop && dy > dx * 1.5f) {
                        _dragging = true;
                        _dragStartY = ev.y;
                        val cancel = android.view.MotionEvent.obtain(ev);
                        cancel.action = android.view.MotionEvent.ACTION_CANCEL;
                        super.dispatchTouchEvent(cancel);
                        cancel.recycle();
                    }
                }
                if (_dragging) {
                    val full = _viewOverlayContainer.height.toFloat().coerceAtLeast(1f);
                    val offset = (ev.y - _dragStartY).coerceIn(0f, full);
                    _viewOverlayContainer.translationY = offset;
                    _viewBackground.alpha = 1f - offset / full;
                    return true;
                }
            }
            android.view.MotionEvent.ACTION_UP, android.view.MotionEvent.ACTION_CANCEL -> {
                if (_dragging) {
                    _dragging = false;
                    _dragVelocity?.addMovement(ev);
                    _dragVelocity?.computeCurrentVelocity(1000);
                    val speed = _dragVelocity?.yVelocity ?: 0f;
                    _dragVelocity?.recycle();
                    _dragVelocity = null;

                    val full = _viewOverlayContainer.height.toFloat().coerceAtLeast(1f);
                    val offset = _viewOverlayContainer.translationY;
                    val fling = 900f * resources.displayMetrics.density;
                    if (ev.actionMasked == android.view.MotionEvent.ACTION_UP && (offset > full * 0.3f || speed > fling)) {
                        onCancel.emit();
                        hide();
                    } else {
                        val back = AnimatorSet();
                        back.playTogether(
                            ObjectAnimator.ofFloat(_viewBackground, "alpha", _viewBackground.alpha, 1f),
                            ObjectAnimator.ofFloat(_viewOverlayContainer, "translationY", offset, 0f));
                        back.duration = 220L;
                        back.interpolator = android.view.animation.OvershootInterpolator(1.1f);
                        back.start();
                    }
                    return true;
                }
            }
        }
        return super.dispatchTouchEvent(ev);
    }

    private fun listCanScrollUp(ev: android.view.MotionEvent): Boolean {
        val scroll = findViewById<View>(R.id.overlay_slide_up_menu_scroll) ?: return false;
        if (!scroll.canScrollVertically(-1))
            return false;
        val loc = IntArray(2);
        val mine = IntArray(2);
        scroll.getLocationInWindow(loc);
        getLocationInWindow(mine);
        val top = loc[1] - mine[1];
        return ev.y >= top && ev.y <= top + scroll.height;
    }

    companion object {
        private const val ANIMATION_DURATION_MS = 350L
    }
}