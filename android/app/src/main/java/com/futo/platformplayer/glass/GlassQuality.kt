package com.futo.platformplayer.glass

import com.futo.platformplayer.api.media.models.streams.sources.IAudioSource
import com.futo.platformplayer.api.media.models.streams.sources.IVideoSource

/**
 * Glassjay: plain-language labels for the player's quality menu, ported from Glassjay Desktop
 * (glass/videoCodec.ts and glass/audioQuality.ts). "VisionOS 1080p60 webm 1920x1080" becomes
 * "1080p60" with "VP9" underneath; audio becomes "AAC · 131 kbps" with "High quality" underneath.
 */
object GlassQuality {
    private val FPS = Regex("""(\d{3,4})p(\d{2,3})""")

    fun videoCodecName(codec: String?): String {
        val c = (codec ?: "").trim().lowercase()
        return when {
            c.isEmpty() -> ""
            c.startsWith("av01") || c.contains("av1") -> "AV1"
            Regex("^vp0?9").containsMatchIn(c) -> "VP9"
            Regex("^vp0?8").containsMatchIn(c) -> "VP8"
            Regex("^(hev1|hvc1|hevc|h265)").containsMatchIn(c) -> "HEVC"
            Regex("^(avc|h264)").containsMatchIn(c) -> "H.264"
            else -> c.substringBefore('.').uppercase()
        }
    }

    /** Main label for a video source, or null to keep the source's own name (adaptive streams etc). */
    fun videoLabel(s: IVideoSource): String? {
        if (s.width <= 0 || s.height <= 0) return null
        val lines = minOf(s.width, s.height)
        val fps = FPS.find(s.name)?.groupValues?.get(2)?.toIntOrNull()
        val fpsText = if (fps != null && fps > 30) fps.toString() else ""
        return when {
            lines >= 4320 -> "8K ($lines" + "p$fpsText)"
            lines >= 2160 -> "4K ($lines" + "p$fpsText)"
            else -> "${lines}p$fpsText"
        }
    }

    fun videoDetail(s: IVideoSource, size: String): String =
        listOf(videoCodecName(s.codec), size).filter { it.isNotBlank() }.joinToString(" · ")

    private data class Codec(val label: String, val efficiency: Double)

    private fun codecOf(s: IAudioSource): Codec {
        val t = "${s.codec} ${s.container} ${s.name}".lowercase()
        return when {
            t.contains("opus") -> Codec("Opus", 1.25)
            t.contains("mp4a.40.5") || t.contains("mp4a.40.29") -> Codec("AAC (low-bandwidth)", 0.8)
            t.contains("mp4a") || t.contains("aac") -> Codec("AAC", 1.0)
            t.contains("vorbis") -> Codec("Vorbis", 1.1)
            t.contains("flac") -> Codec("FLAC (lossless)", 4.0)
            t.contains("mp3") || t.contains("mpeg") -> Codec("MP3", 0.85)
            else -> Codec("", 1.0)
        }
    }

    private fun isNormalized(s: IAudioSource) = Regex("normali[sz]ed", RegexOption.IGNORE_CASE).containsMatchIn(s.name)

    fun audioScore(s: IAudioSource): Double = s.bitrate * codecOf(s).efficiency

    fun sortAudio(list: List<IAudioSource>): List<IAudioSource> =
        list.sortedWith(compareByDescending<IAudioSource> { audioScore(it) }.thenBy { if (isNormalized(it)) 1 else 0 })

    fun audioLabel(s: IAudioSource): String {
        val codec = codecOf(s).label
        val kbps = if (s.bitrate > 0) "${Math.round(s.bitrate / 1000.0)} kbps" else ""
        if (codec.isEmpty() && kbps.isEmpty()) return s.name
        return listOf(codec, kbps).filter { it.isNotEmpty() }.joinToString(" · ")
    }

    fun audioDetail(s: IAudioSource, best: Boolean, size: String): String {
        val score = audioScore(s)
        val tier = if (s.bitrate <= 0) "" else if (score >= 120000) "High quality" else if (score >= 70000) "Medium quality" else "Low quality"
        val lang = s.language.takeIf { it.isNotBlank() && it != "Unknown" } ?: ""
        return listOf(if (best) "★ Best" else "", tier, if (isNormalized(s)) "Normalized volume" else "", lang, size)
            .filter { it.isNotEmpty() }.joinToString(" · ")
    }
}
