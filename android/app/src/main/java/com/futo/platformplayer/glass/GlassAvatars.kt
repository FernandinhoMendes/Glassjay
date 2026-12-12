package com.futo.platformplayer.glass

import com.futo.platformplayer.api.media.models.PlatformAuthorLink
import com.futo.platformplayer.states.StatePlatform
import com.futo.platformplayer.states.StateSubscriptions
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import java.util.concurrent.ConcurrentHashMap

/**
 * Glassjay: creator pictures for feed cards whose source didn't send one (the YouTube home feed,
 * for example). Takes it from a subscription when there is one (like Grayjay Desktop does for
 * subscription feeds), otherwise looks the channel up once per creator and remembers it for the session.
 */
object GlassAvatars {
    private val _known = ConcurrentHashMap<String, String>()
    private val _failed = ConcurrentHashMap.newKeySet<String>()
    private val _pending = ConcurrentHashMap<String, MutableList<(String) -> Unit>>()
    private val _scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val _limit = Semaphore(3)

    /** Returns the picture now if known; otherwise null, and [onFound] runs on the main thread later if it turns up. */
    fun resolve(author: PlatformAuthorLink, onFound: (String) -> Unit): String? {
        author.thumbnail?.takeIf { it.isNotEmpty() }?.let { return it }
        val url = author.url
        if (url.isEmpty()) return null
        _known[url]?.let { author.thumbnail = it; return it }
        StateSubscriptions.instance.getSubscription(url)?.channel?.thumbnail?.takeIf { it.isNotEmpty() }?.let {
            _known[url] = it; author.thumbnail = it; return it
        }
        if (_failed.contains(url)) return null

        synchronized(_pending) {
            val waiting = _pending[url]
            if (waiting != null) { waiting.add(onFound); return null }
            _pending[url] = mutableListOf(onFound)
        }
        _scope.launch {
            val thumb = try {
                _limit.withPermit { StatePlatform.instance.getChannelLive(url, false).thumbnail }
            } catch (_: Throwable) { null }
            val callbacks = synchronized(_pending) { _pending.remove(url) } ?: return@launch
            if (thumb.isNullOrEmpty()) { _failed.add(url); return@launch }
            _known[url] = thumb
            withContext(Dispatchers.Main) { callbacks.forEach { it(thumb) } }
        }
        return null
    }
}
