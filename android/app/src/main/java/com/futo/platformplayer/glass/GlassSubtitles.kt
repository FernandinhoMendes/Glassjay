package com.futo.platformplayer.glass

import android.graphics.Color
import androidx.annotation.OptIn
import androidx.core.content.res.ResourcesCompat
import androidx.media3.common.util.UnstableApi
import androidx.media3.ui.CaptionStyleCompat
import androidx.media3.ui.SubtitleView
import com.futo.platformplayer.R

/** Glassjay: on-video subtitles in the app's own font on a soft dark-glass strip (was white on solid black). */
object GlassSubtitles {
    @OptIn(UnstableApi::class)
    fun style(view: SubtitleView?) {
        view ?: return
        val font = try { ResourcesCompat.getFont(view.context, R.font.inter_medium) } catch (_: Throwable) { null }
        view.setApplyEmbeddedStyles(false)
        view.setStyle(CaptionStyleCompat(Color.WHITE, Color.argb(150, 14, 17, 26), Color.TRANSPARENT,
            CaptionStyleCompat.EDGE_TYPE_DROP_SHADOW, Color.argb(160, 0, 0, 0), font))
    }
}