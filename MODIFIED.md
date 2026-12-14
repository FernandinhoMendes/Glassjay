# Modified copy: Glassjay

Glassjay is a modified copy of Grayjay Desktop, changed and shared free of charge for
non-commercial use under the Source First License 1.1 (see LICENSE.md, unchanged).
It is not made or endorsed by FUTO.

What was changed:
- A "glass" look for the UI (Grayjay.Desktop.Web/src/glass/), with an Appearance
  section in Settings: accent colour, glass clarity, outlines, refraction, what sits
  behind the glass, sidebar or floating-pill navigation, and theme.
- Small hooks in Grayjay.Desktop.Web/src/index.tsx, pages/Settings/index.tsx and
  components/menus/SideBar/index.tsx to load the above.
- A different name (Glassjay) and app icon (branding/glassjay.svg).
- The app-update prompt (Grayjay.Desktop.CEF/Program.cs) only reports new official
  versions; it never installs them, because that would replace this build.

Grayjay is made by FUTO Holdings, Inc. Payment-related features are unchanged.

- TV layout: a Layout switch in Settings â†’ Appearance (Standard / TV). TV turns on 1.4x page zoom through a new `Window/SetZoom` endpoint (`IWindow.SetZoomAsync` in Grayjay.ClientServer, implemented in CEFWindowProvider; app windows are remembered in GrayjayServer). It also adds a large accent focus glow and lifts the focused card. The Appearance controls and the floating pill now work with a controller.

- Controller fix (FocusProvider.tsx): gamepad polling no longer stops on window blur or on a drifting connect/disconnect count. It merges all connected pads, ignores document.hasFocus() (it only pauses while the window is hidden), catches errors per frame, and has a watchdog that restarts a stalled loop. This fixes the controller going dead under Steam Input.
- Player (VideoPlayerView): seeking with a controller/keyboard shows the controls and progress bar, and quick repeated skips add up from the last target. The X/options hint is labelled "Quality & settings".
- Startup splash (Program.cs data URL): glass-style splash, with dark blue/purple glow, the logo in a glass circle and a slim loading bar. index.html shows the same cover (#g-boot), which glass/Backdrop.tsx fades out into the app's background once the app has drawn.
- Video grid (ContentGrid): while the full sidebar is open, cards need at least 340px instead of 300px, so the grid drops a column rather than squeezing in small cards. The sidebar shares its open state via glass/layoutState.ts. Fixed Settings' Appearance button, which was being reset to 'All'.
- Video page (VideoDetailView): the content width measures where the page's small glass sidebar actually ends, instead of assuming 48px, so content no longer slides under it.
- Video page watch layout (VideoDetailView plus glass.css 'g-watch-*'): YouTube-style. Title, then one wrapping row with avatar, channel and Subscribe on the left and like/dislike, Share, Download, Add to and Send to device on the right. Views and date sit at the top of the description box. One shared side gutter (--g-watch-gutter), no fixed offsets. Recommendations line up with the top of the player again.
- Description (VideoDetailView): Show more and the fade only appear when the text is actually cut off. Show less keeps the button in place instead of scrolling the page to the top of the description.
- Video page: on the standard layout, the minimise and close buttons inside the player are hidden, because the bar above the player already has them. They still show in theatre mode, fullscreen and the mini player.
- Audio menu (VideoDetailView plus glass/audioQuality.ts): only original-language tracks are listed; auto-translated dubs sit in an 'Auto-translated' sub-menu, one entry per language (best quality). Sources that don't mark an original track keep a single list.
- Backdrop 'colour from the current video': applies to the whole window only while the video is open full size. The mini player gets its own glow around it (glass/Backdrop.tsx MiniGlow), and the rest of the app uses the thumbnail backdrop.
- Floating pill: it now has the sidebar's look (single edge, no refraction ring). It stays visible on the video page so you can navigate from there (it hides only in fullscreen). In pill mode, Buy Grayjay sits in the top bar.
- Pop-up menus: fixed the portal layer so menus open where they should (they flickered or closed at once). Channel page: YouTube-style header (banner under the top bar, big avatar, name/subscribers/description, Subscribe under it, underlined tabs with the channel search in the tab row) and a wide About tab with Description, Details and Links cards. Glass playlist rows, Subscriptions page filters/creator tiles/groups banner, and glass gear/more buttons.
- Round 2 polish: inline dropdowns lifted above the page (Settings, Sort by) and readable; list drag-to-reorder works again (portal rule no longer catches the drag layer); all dialogs fit the window, are easier to read and hide the floating pill; Download dialog redone (columns, codec chips, friendly audio names, best first); glass Import / Official Plugins dialogs and accent spinner; Downloads storage icons + glass table; Sources page rows and buttons; History menu icons, missing date/avatar fallback; smoother icon hover.
- Performance: removed page-wide CSS :has() rules (dropdown ancestor lift, pill-hide, Sources/Download/playlist-row selectors) that re-checked the whole page on every background update; the pill now hides via a small MutationObserver in GlassNav.
- Dropdown lists are see-through glass with left-aligned rows; all scrollbars are slim rounded glass thumbs with no arrow buttons.
- Settings window, liquid-glass edition: larger and more see-through; sidebar is a floating glass column with a glass capsule for the selected section; each settings section is one rounded glass card with inset row dividers (FieldGroup gained g-set-* classes; OverlaySettings wrapper has g-settings); dropdown buttons are glass capsules.
- Icon hover: back to the original bounce + glow (smoothing override removed); lift is a whole 2px.
- Icon hover jitter, real fix: kept bounce + glow, but the glow is now a blurred masked copy (::before, --gi-url set on the wrapper in SideBarButton/GlassNav) that fades by opacity; the wrapper's filter no longer changes on hover.
- Self-update that keeps the glass changes: the glass changes are commits on a local 'glass' branch (tag 'glass-base' = the official release they sit on). W:\grayjay-tools\glass-update.ps1 fetches a new official release, replays the glass commits onto it (stops safely on a clash), builds like deploy_windows.sh and installs over the app folder, keeping data. The 'is out' notice (Program.cs) shows an Update button when GlassUpdater.json is next to the app.
- Installer + self-contained updater: grayjay-tools\build-installer.ps1 exports the glass changes as glass.patch and builds installer\Output\GrayjayGlass-1.<v>.0-Setup-x64.exe. Each install carries glass-updater\ (updater script, glass.patch, portable git); Update downloads the new official source into %LOCALAPPDATA%\GJG, applies the patch (stops safely on a clash), fetches Node/.NET SDK on first use, builds and installs. GlassUpdater.json may give the script path relative to the app.

- **Update notice fix (2026-12-10):** the glass update notice now shows only when FUTO's newest version number is higher than this app's AppVersion.json. Without an UpdaterConfig.json, FUTO's check also reported modified files as an update, so fresh installs wrongly said 'Grayjay v25 is out'. (Grayjay.Desktop.CEF/Program.cs)

- **Tabs edition (branch 'tabs', 2026-12-10):** browser-style vertical tabs in the sidebar, separate from Watch Later (glass/tabs.ts, glass/SideBarTabs.tsx, glass/FullscreenTabs.tsx). 'Open in new tab' at the top of video menus (ContentGrid, History, Downloads, PlaylistDetailView), middle-click or drag a video to add; click plays, x / middle-click closes, drag reorders; Tabs/Subscriptions switch in the sidebar (SideBar/index.tsx reserves room and moves extra buttons under More); thumbnail rail when collapsed; slide-in panel at the left edge in fullscreen (inside the player, VideoDetailView). Tabs are saved in UI persistence (key glassTabs).

- **Keep sidebar while watching (tabs branch, 2026-12-10):** Appearance > Navigation toggle (glass setting keepSidebar, off by default, sidebar navigation only). When on, a maximized video shows the full sidebar docked on the left (in both theatre and standard player layouts) instead of the hidden/minimized one, and the video page shrinks to fit beside it with a 10px gap (VideoDetailView). Fullscreen still hides it (the tab panel at the left edge is there instead). Also on tabs: the Tabs/Subscriptions section uses its full height (.g-sb-fill).
- Keep-sidebar spacing fix: the docked sidebar keeps the normal 12px inset (Grayjay's collapsed sidebar used auto margins, which pushed it inwards), it starts collapsed/open like the main sidebar (SideBar followMain), and the video area gets 12px gaps with a rounded player (.g-video-docked).
- Docked theatre alignment: title, channel row, description and recommendations line up with the player's edges (--g-watch-gutter 0 in .g-video-docked.g-video-theatre).
- Collapsed tab rail: room grows with the number of tabs (up to 4 before scrolling) and the thin strip has no scrollbar.
- Sidebar icon hover: the glow copy now lines up with the icon (its wrapper was stretched to the button height, so the copy sat ~4px lower and looked like a duplicate).
- Floating pill: tabs show as a row of chips in the top bar, right of the search (SideBarTabs row mode in NavigationBar; wheel scrolls sideways, drag to reorder or drop a video in; search keeps at least 260px).
- Top-bar tab row: mouse-wheel scrolling eases to its target (requestAnimationFrame) instead of jumping per notch.
- Appearance > Navigation > Tabs (on by default): off hides the sidebar tabs/rail, the pill top-bar row, the fullscreen panel, the Open in new tab menu entries and middle-click; saved tabs are kept (glass.tabs, tabsEnabled() in glass/tabs.ts).
- Light mode readability: src/glass/light.css is GENERATED by grayjay-tools/gen-light.mjs (rerun after style changes). It turns every white/light-grey text rule from Grayjay's CSS modules and glass.css into dark/dim text in light mode, skipping rules on their own dark/coloured background and anything in the video player. White SVG icons are darkened in light mode (glass.css).
- Light mode: scroll-to-top button is a light circle (its arrow was dark on Grayjay's dark circle).
- Light mode: default text colour (body, white in Grayjay) is dark; the player keeps white.
- Loading placeholders: glass shapes (rounded thumbnail, pill text bars) with a soft transform-based sweep, light/dark aware; source logo keeps its colours.
- Solid icon buttons (card â‹¯, scroll-to-top) are glass circles in both modes; light mode: pop-up menus are light glass (player menus stay dark).
- Pop-up menus: liquid glass (see-through, blur 34px + saturate, sheen, bright rim, pop-in animation), dark and light.
- Buttons (Grayjay Button with --btn-bg): label centred with inline-flex (fixed glass heights left it low, e.g. source page Logout/Import).
- Light mode: off toggles have a grey track and a shadowed knob.
- Dropdowns open upwards when the list would not fit below (above the floating pill or the window bottom) and there is more room above.
- Dropdown lists render in a Portal (.g-dd-float, position fixed at the button): open down or up by available room (above the floating pill), height capped with scrolling, follow scroll/resize; no longer clipped or covered by panels. Open button gets .g-dd-open.
- Focused buttons (TV/controller) keep a readable label (white; dark in light mode) instead of Grayjay's #141414.
- Source page: 10px room above the first button so the TV focus glow isn't clipped.
- FocusProvider.isEditable: non-text inputs (range, checkbox, ...) aren't editable, so WASD keeps navigating after focusing the Glass clarity slider.
- Controller/keyboard button hints (.g-ctrl-hints): glass bar, lifted above the floating pill.
- Floating pill reachable by keyboard/controller: its buttons form the 'sidebar' focus group (the sidebar is hidden in pill mode), horizontal, remembers last; left off a page's edge enters it, up returns to the page.
- Downloads list view: the glass card targets the table box (.g-datatable) instead of [containerScroll]:has(table), which also matched the page's scroll area and shrank the whole page in list view.
- File picker (Save/Open, .g-fp): Explorer layout kept; panes see-through, glass pill address bar/search/inputs, capsule rows and places, accent Save, glass Cancel; light-mode variants.
- Floating pill: ScrollContainer pages (Downloads, ...) get 104px of room at the end, so the last row isn't hidden under the pill and scrolling appears only when needed.
- Downloads storage panel compact: size, path (ellipsis) and counts in one flexible row, tighter padding, so a row of videos fits above the pill without scrolling.
- Downloads grid: minimum card width 420px (was 300), so cards are bigger and fill the page down to the pill.
- Playlist page item menu: added 'Watch later' (not shown on the Watch Later page itself).
- Playlists page: no Watch Later row with the floating pill (it has its own Watch Later button).
- Settings compact pass: smaller headings and menu items, 34px swatches, slimmer clarity preview and slider, tighter cards and rows; same look and layout.
- Settings: content column starts 14px from the top, level with the menu panel; no extra gap above the first heading.
- Navigation animation: the pill's selection is one glass capsule (.g-pill-glider) that glides springily to the clicked item, whose icon hops; pages slide in from the direction moved along the nav (or rise in), 0.34s, transform/opacity only; off with reduced motion.
- Pill highlight restyled as a liquid-glass lens (frosted fill, specular edge, accent glow, squash-and-settle as it moves). Background glow now follows thumbnails every frame during the page slide-in, so it no longer lags.
- Pill: softer icon hop and lens squash; selected icon dimmed (brightness .85, glow .45), lens glow reduced.
- Page slide-in: no opacity fade (it disabled glass blur inside the page for its duration, flashing chip outlines).
- Light mode: Subscriptions filter chips styled like the pill (light glass, selected = white lens with accent text).
- Light mode pill: frosted white bar, subtle accent-tinted lens, selected item in accent.
- Theme: new AMOLED option (dark styles on pure black, glass tint black, background glow at 22%).
- AMOLED darker (no colour blobs, glow 8%, boot splash black via localStorage flag). Sidebar/pill buttons: no browser focus ring; keyboard focus shown as soft accent fill.
- Collapsed sidebar: nav icons take priority; the tab rail uses only the leftover space (min one thumbnail) and scrolls.
- Sidebar tab list (rail and expanded): smooth eased wheel scrolling, same as the top-bar row.
- Expanded sidebar: tab list clipped to its area and scrolls, fading out above the bottom buttons instead of overlapping Buy Grayjay.
- Sidebar tabs wheel: glides whichever element actually scrolls (list or parent), slower step and easing vertically.
- Expanded sidebar Subscriptions list: same eased wheel scrolling (glass/smoothWheel.ts).
- smoothWheel rewritten: tracks its own float position (no stall/snap from pixel rounding), attaches once per element, yields to scrollbar drags; used by sidebar tabs (both axes) and sidebar subscriptions.
- smoothWheel: time-based easing (same feel at low frame rates, e.g. right after launch), follows layout drift instead of stopping, pointerdown ends the glide.
- Backdrop glow only re-places on page scrolls (not sidebar/list scrolls). smoothWheel: one notch moves at most a third of the visible list.
- Sidebar subscriptions smooth scroll: host is now a real box (display:contents hosts can't block native wheel scrolling in Chromium, so the list jumped and the glide stacked on top).
- Sidebar subscriptions: scroll-to-top arrow only appears at the end of the list (ScrollContainer scrollToTopAtEnd).
- Scroll-to-top/bottom buttons stay mounted and animate: pop in (springy scale + rise), fade out.
- Interface language (Settings > Appearance > Language: English / PortuguÃªs (Portugal) / EspaÃ±ol). glass/i18n translates on-screen text (text nodes + placeholder/title/aria-label) by exact match against glass/i18n/words.ts (~560 entries incl. Grayjay's backend setting names), plus patterns for view/subscriber counts and 'x ago'. Instant switch, restores English; video titles/channels/comments untouched (.g-no-i18n opts out).
- Settings window: smooth eased wheel scrolling (smoothWheel on .g-settings, covers the content and the side menu).
- Settings scrolling perf: no backdrop-filter on content inside the settings window (it sits on the frosted window already); the clarity preview keeps its glass but pauses it while scrolling (.g-scrolling).
- smoothWheel now drives Chromium's native smooth scroll (scrollTo behavior:'smooth', compositor thread) with an accumulated target, instead of a JS per-frame glide that stuttered whenever the main thread was busy. Applies to Settings, sidebar subscriptions and all tab lists.
- Settings window perf: frosted glass moved to a ::before layer behind the content (.g-settings-dialog) so scrolling doesn't redo the 44px blur each frame; background animations paused while Settings is open (:root.g-modal-open).
- smoothWheel: critically damped spring (keeps speed across notches) instead of native scrollTo smooth, which restarted its ease from zero every notch (measured: steady 60 fps but start-stop motion).
- Narrow windows (<=1100 CSS px, never in TV layout): compact Sources list/details, wrapping Creators and Downloads filter bars, one-line subscribe buttons, icon-only floating pill capped to the window; chip rows (.g-chip-row) scroll sideways; playlist/Watch later rows aligned with the title (.g-pl-page); recommendations row aligned with a right-edge fade (.g-reco-row); spacer under scroll lists so the scroll-to-top arrow clears the last row.
- Horizontal rows (HorizontalScrollContainer, .g-hrow) scroll with the mouse wheel via smoothWheel x; the wheel falls through to the page at a row's end.
- i18n: glass/i18n/pluginWords.ts translates Grayjay's per-source settings and the installed plugins' settings/descriptions on screen only (plugins untouched); fixed "views" pieces; playlist rows now say "N views".
- Settings: removed the .g-scrolling toggle (re-layering the preview at scroll start/stop caused a hitch).
- Theme "Original" (Appearance â†’ Theme): Grayjay's own look with every glass-build feature kept. Build-time PostCSS plugin (Grayjay.Desktop.Web/glass-original.mjs) wraps glass.css rules that restyle Grayjay's screens in :where(:root:not([data-glass-original=on])) (no specificity change); own .g-/.ga- components, data-glass-nav/layout/video/keep-sidebar rules, variable-only rules and /* g-keep */ regions stay on. glass/original.css flattens the remaining own components (no blur, solid pill/tabs), Backdrop isn't rendered. Also translated the Tabs (Separadores) description.
- Playlists page: the Watch Later row is hidden in every nav mode (was pill only).
- Theme "Original" renamed "Classic" in the UI (value stays 'original'). In Classic: glass-only Appearance settings greyed out with a note; Settings cards/rows, share/rating/sync cards and glows count as Grayjay restyles (RESTYLE_WRAPPER in glass-original.mjs) so they're plain; flat Appearance cards; collapsed-sidebar logo no longer runs into Home (.g-logo-collapsed); roomier sidebar subscription rows; clicked sidebar buttons don't stay lit; dark scrollbar in tab lists.
- Tabs: right-click a tab (sidebar, collapsed rail, top-bar row, fullscreen) for Play / Close tab / Close other tabs. In TV/controller mode tabs are shown and focusable (sidebar group, or their own row group): press plays, the options button opens the same menu.
- Minimum window size: the page never gets smaller than 800x540 (follows display scaling and page zoom, e.g. 120% / the TV layout). JustCef ignores its minimum for the main (views) window, so Grayjay.Desktop.CEF/GlassMinSize.cs watches for the end of a resize and grows the window back if it is too small.
- Minimum window size is now a hard stop while dragging: Grayjay.Desktop.CEF/GlassNative/glassminsize.dll (built with GlassNative/build.ps1, MSVC) is hooked onto the main window's thread and raises the minimum the window reports; the snap-back stays as a fallback.
- Classic: the Settings window keeps the glass themes' layout (rules under .g-settings stay on; original.css makes them flat), so switching theme no longer moves things; the Appearance page's .ga container counts as our own.
- Minimum size: the zoom is no longer polled every 3s over the window's IPC link (suspected in a window that lost its token); it's read at page load and at resize start, and pushed when SetZoom changes it.
- AMOLED: the floating pill is near-black (no colour from what's behind it); darker glider.
- Standard glass buttons have no backdrop blur (it left a seam line across buttons in scrolling panels).
- Classic: Settings' Import button is a flat rounded button. Top-bar tab row: no empty-state hint.
- Zoom fix: the normal layout sets zoom level 0 (100%) at every start; leaving TV used to send 1, which CEF reads as level 1 (120%) and remembered. TV keeps level 1.4. SetZoom now accepts levels -3..4.
- Update dialog explains what the in-app update needs (internet, free space, time) and does, step by step; first-update and later-update versions (Program.cs GlassUpdateDetails), translated. Dialog descriptions keep line breaks.
- Page scrolling: every ScrollContainer (Home and the other main pages) uses the spring wheel scrolling from Settings. The engine's own wheel scrolling dropped a frame per notch (54 fps -> steady 60 fps measured on Home).
- Video cards load the smallest thumbnail that is still sharp (getCardThumbnail, >= 360 quality) instead of the largest (up to 2560x1440), so decoding new thumbnails while scrolling doesn't drop frames.
- Settings search: a search box above the group list that hides settings that don't match; matching ignores case and accents and allows partial words and typos (glass/settingsSearch.ts, pages/Settings).
- Player: the time under the pointer when hovering the seek bar (PlayerControlsView); mouse wheel changes the volume, anywhere over the video in fullscreen and over the volume control otherwise (VideoPlayerView); "Picture-in-picture" in the player menu (VideoPlayerView handle, VideoDetailView).
- "Autoplay next video" setting: when a video ends with nothing queued, the first recommended video not played recently starts (glass/autoplay.ts, VideoDetailView).
- "Hide recommendations on Home" and "Start page" settings (glass/settings.ts, GlassAppearance, pages/Home, GlassNav).
- Channel header closer to YouTube's: bigger avatar and name, one line of description ending in "...more" (opens the About tab), Subscribe first with the ⋯ menu after it (pages/Channel, glass.css).
- Pop-up menus have a denser glass fill, so their text stays readable over bright thumbnails (glass.css).
- Sync page: the "Please enable sync to use this feature" prompt is a glass card like the pairing card (g-sync-enable in pages/Sync and glass.css).
- Performance pass with no visual change: the thumbnail glow (Backdrop.tsx), the mini player glow and the video page's ambient glow (Ambient.tsx) measure everything first and then move things, only write what changed, and no longer search the page every frame; recommended videos load a card-sized thumbnail; slider settings are applied separately from the rest (settings.ts).
- Wheel scrolling: softer spring (10 rad/s for pages and lists, 14 for sideways rows) so each notch eases out as its own short glide (~0.5 s).
- Renamed to Glassjay for publishing: window title, Glassjay.exe, installer (Glassjay.Build/, AppId Glassjay, install folder Programs\Glassjay), non-portable data folder "Glassjay" instead of "Grayjay" (Directories.cs), sidebar wordmark, page title and the About notice. New logo (branding/) drawn in the style of the original; FUTO's logo stays on the Buy Grayjay page and the official-sources button. The installer copies data once from an old "Grayjay Glass" install. FUTO's readme moved to README.Grayjay.md.
- Sidebar tabs: the empty "No tabs yetâ€¦" hint is removed (the top-bar one already was).
- "Copy link" in every video options menu (Home/search/channel grids, Downloads, History, playlists and Watch Later, sidebar tab menu): glass/copyLink.ts copies the video's page URL and shows a toast. Translated.
- .github/ISSUE_TEMPLATE: issue templates rewritten for Glassjay (no FUTO project board or links that would send Glassjay bugs to FUTO; asks whether the bug also happens in official Grayjay; theme/layout fields). Documentation template removed.
- Download dialog: the audio track picked by default is the best-scoring one that isn't "normalized" volume, preferring the original language over dubs (glass/audioQuality.ts bestDefaultAudioIndex).
- Video menus: "Watch later" is the first option inside "Add to playlist" instead of its own item. New "Mark as watched" / "Mark as unwatched" (glass/watched.ts, HistoryController.MarkWatched); the card's progress bar updates right away.
- History fix (StateHistory.AddVideoMetadata): a video never played no longer counts as watched when the plugin sends no length (duration -1), so Subscriptions' "hide watched" doesn't hide those.
- Settings -> Appearance -> Video page: "Hide recommendations" and "Hide comments" (not even fetched when hidden); the video and description use the space.
- Sleep timer in the player's settings menu: 15/30/45/60 min, end of this video, or custom minutes. The sound fades out over 5 s, then the video pauses and the volume goes back. A countdown chip in the player cancels it (glass/sleepTimer.ts).
- First start: a popup asks which language to use (English / PortuguÃªs / EspaÃ±ol). Not shown to people who already have appearance settings saved.
- Support links (README "Support" section and .github/FUNDING.yml Sponsor button): buying Grayjay from FUTO comes first, then an optional Buy Me a Coffee for Glassjay. Nothing changes in the app.
- Update dialog (Program.cs GlassUpdateDetails) starts with a warning: Glassjay's changes aren't tested with the new Grayjay version yet and things may break, so back up the Glassjay folder first. Translated.

## Glassjay for Android (android/, work in progress)

android/ is FUTO's Grayjay Android app (tag 422), added as a git subtree. Changes so far:
- Glass skin: android/app/src/main/java/com/futo/platformplayer/glass/GlassPanel.kt (a frosted
  panel that blurs what is behind it on Android 12+, tinted only on older versions),
  res/values/glass.xml (colours, attributes) and res/drawable/glass_backdrop.xml (gradient backdrop).
- activity_main.xml uses the gradient backdrop instead of plain black.
- fragment_overview_bottom_bar.xml, view_bottom_menu_button.xml, MenuBottomBarFragment.kt: the bottom bar is a floating liquid-glass pill with equal-width tabs; the selected tab sits in a lighter glass capsule tinted with the accent.
- overlay_slide_up_menu.xml + SlideUpMenuOverlay.kt: slide-up menus sit on a glass sheet that
  follows the menu while it slides.
- Root .gitmodules lists android/'s submodules (FUTO's plugins and futopay, unmodified).
- Whole-app glass pass: the theme's window background is the glass backdrop (themes.xml); flat black/gray
  screen, panel and dialog backgrounds in res/layout were switched to the backdrop, transparent, or glass
  cards (glass_dialog.xml, glass_player_card.xml); FUTO's shared button/pill/card/input drawables in
  res/drawable were recoloured as translucent glass with light rims and rounder corners (TV drawables untouched).
- Dialogs use Theme.Glassjay.Dialog (values/themes.xml, values-v31/glass_themes.xml): transparent window,
  softer dim, and a blurred app behind on Android 12+.
- More menu tiles (background_menu.xml) are rounded glass; the notifications page uses the backdrop.
- The mini player floats as a rounded card above the bottom pill (videodetail_scene.xml,
  fragview_video_detail.xml), and MainActivity's bottom padding matches the taller pill (HEIGHT_MENU_DP).
- Matched to Glassjay Desktop's look: accent #019BE7 (glass.xml, colors.xml colorPrimary, primary button
  drawables) and the desktop's gradient backdrop colours (glass_backdrop.xml).
- Dropdowns are glass pills that open a glass menu (themes.xml spinner/popup styles, glass_field.xml,
  glass_menu.xml, glass_ic_chevron_down.xml, spinner_item_simple.xml, spinner_dropdownitem_simple.xml);
  settings text is brighter (field_*.xml); sort dropdowns got a right margin.
- Toggle.kt draws a glass switch (glass track, accent when on, white knob) instead of FUTO's images.
- Lists scroll under the bottom pill: GlassInsets.kt pads the scrolling lists instead of the page
  (MainActivity.kt, activity_main.xml).
- The full video page is square and only the mini player is rounded (GlassCorners.kt,
  VideoDetailFragment.kt, glass_player_card.xml, fragment_video_detail.xml).
- Casting and comment dialogs are glass cards; notifications are separate glass cards (list_announcement.xml,
  glass_card.xml); search fields have left padding.
- Feed cards show the creator picture when the source sends none: GlassAvatars.kt takes it from a
  subscription or looks the channel up once (PreviewVideoView.kt).
- Menu icons are Glassjay Desktop's sidebar icons (glass_nav_*.xml, MenuBottomBarFragment.kt).
- Player quality sheet: playback speed is a slider that snaps to the preset speeds (GlassSpeedSlider.kt);
  video qualities read "1080p60" / "4K (2160p)" with codec and size underneath, audio reads "AAC · 131 kbps"
  sorted best first (GlassQuality.kt, VideoDetailView.kt); selected options show a checkmark
  (overlay_slide_up_menu_option.xml, SlideUpMenuItem.kt).
- Mini player: 64dp tall, lined up with the bottom pill (18dp side margins), 22dp corners with a light rim,
  the video as an inset rounded thumbnail and the progress line clear of the corners (videodetail_scene.xml,
  fragment_video_detail.xml, fragview_video_detail.xml, GlassCorners.kt, VideoDetailView.kt).
- Consistency pass: thumbnails use 12dp corners (styles.xml roundedCorners_4dp*), feed rows have a left margin,
  the Explore groups bar has a glass rim, the Playlists header fits the glass dropdown (fragment_playlists.xml,
  PlaylistsFragment.kt), the Comments login screen has no backing card, and leftover #2D63ED drawables
  (player progress/thumb, loader, checkbox, primary round backgrounds) use the accent.
- Own name, logo and app ID: the stable flavour is "Glassjay" with applicationId com.glassjay.android
  (android/app/build.gradle), so it installs next to official Grayjay; the launcher icon
  (mipmap-anydpi-v26/ic_launcher*.xml, glassjay_launcher_*.xml, mipmap-*/ic_launcher*.png,
  ic_launcher-playstore.png), the top-bar logo and title (fragment_overview_top_bar.xml,
  fragment_add_top_bar.xml, glassjay_logo.xml) and notification icons (glassjay_mono.xml) use the Glassjay logo.
  The Buy Grayjay page keeps FUTO's logo.
- FUTO's in-app updater is switched off (Settings.kt isAutoUpdateEnabled, StateUpdate.kt checkForUpdates):
  it would download official Grayjay, not Glassjay.
- Page padding: FUTO's theme used android:fitsSystemWindows (values/themes.xml, values-v29/themes.xml), which
  made Android replace each full-screen page's own padding with the system-bar sizes, so content touched the
  screen edges. It is replaced by GlassEdgeInsets.kt (installed in TvApplication.kt, switched on by the
  glassEdgeInsets theme attribute in glass.xml), which adds the bar sizes on top of the layout's padding.
  activity_add_source_options.xml keeps its slide-up sheet full width.
- The filter chips row has side padding (view_toggle_bar.xml), and the bottom pill sits 12dp above the screen
  edge (fragment_overview_bottom_bar.xml, MainActivity HEIGHT_MENU_DP, videodetail_scene.xml).
- Thumbnail glow: GlassThumbGlow.kt draws a soft blurred copy of each feed thumbnail behind it (FeedView.kt),
  like Glassjay Desktop's thumbnail backdrop. New Settings group "Appearance" with a "Thumbnail glow" toggle
  (Settings.kt AppearanceSettings; strings in values, values-pt, values-es).
- Slide-up option sheets follow the glass look: rows sit in grouped glass cards with hairline dividers and
  small-caps group titles (overlay_slide_up_menu*.xml, glass_list_card.xml, glass_list_divider.xml,
  glass_list_row_selected.xml, SlideUpMenuOverlay.kt, SlideUpMenuItem.kt), the dim behind is lighter, and the
  list leaves room for the bottom pill so no option hides under it.
- Watch Later is listed under Playlists in the Video Options and Add To sheets (UISlideOverlays.kt), as on
  Glassjay Desktop.
- Video Options sheet: "Play Feed as Queue" removed (ContentFeedView.kt); "Add to history" is "Mark as watched"
  (UISlideOverlays.kt, glass_mark_as_watched in values, values-pt, values-es).
- More menu: dark-glass tiles and a darker veil so labels stay readable over the feed (background_menu.xml,
  fragment_overview_bottom_bar.xml).
- Sort-by rows: the dropdown is content-width with a gap after the label (fragment_comments/creators/downloads/
  feed/playlists.xml); glass_field.xml no longer lets its chevron overlap the text.
- Quality sheets everywhere (video page, Shorts, downloads): GlassQuality.kt labels (resolution + frame rate,
  codec, the source name such as "Samsung TV" kept small, no container; audio as codec + bitrate; subtitles
  without the language code and with their own icon glass_ic_subtitles.xml); Shorts uses GlassSpeedSlider and a
  solid sheet backing (ShortView.kt, glass_sheet_solid.xml); sheet tint is less see-through (glass.xml).
- Subtitles on the video use the app font on a soft dark strip (GlassSubtitles.kt, FutoVideoPlayer.kt,
  FutoShortPlayer.kt).
- Player controls: GlassTimeBar.kt replaces DefaultTimeBar in the player layouts (thicker bar, rounded ends,
  white knob; player_thumb.xml), buttons sit on dark-glass capsules (glass_player_pill.xml, video_player_ui.xml,
  video_player_ui_fullscreen.xml), and the progress line is inset (fragview_video_detail.xml, VideoDetailView.kt).
- Shorts page: the video ends above the floating pill and a blurred glow of the short's own picture fills the
  space behind it and under the pill (GlassAmbient.kt, view_short.xml, view_short_player.xml, ShortView.kt,
  GlassInsets.kt, glass_pill_zone in glass.xml); side buttons sit in a glass capsule (view_short_overlay.xml,
  view_shorts_button.xml).
- Floating pill looks more 3D: GlassPanel.kt gained glassDepth (top highlight, shaded lower half, inner lit rim,
  soft shadow rings under it; glass.xml, fragment_overview_bottom_bar.xml), and the selected-tab bubble is lit
  from above (glass_tab_selected.xml).
- Subscriptions: the filter chips row is a HorizontalScrollView (view_subscription_bar.xml), which removes the
  empty gap above "Explore Subscription Groups".
- Slide-up sheets can be swiped down to close and show a grab handle (SlideUpMenuOverlay.kt,
  overlay_slide_up_menu.xml, glass_sheet_handle.xml).
- Floating pill tabs: one selected-tab bubble slides between tabs and the picked icon pops
  (MenuBottomBarFragment.kt, bottom_bar_glider in fragment_overview_bottom_bar.xml); tab labels get side
  padding so long ones stay inside the bubble (view_bottom_menu_button.xml).
