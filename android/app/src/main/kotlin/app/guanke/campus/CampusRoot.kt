package app.guanke.campus

import android.view.View
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.togetherWith
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import kotlinx.collections.immutable.persistentListOf
import org.json.JSONObject
import ui.feice.mochi.anim.LocalMochiReduceMotion
import ui.feice.mochi.basic.MochiTabBar
import ui.feice.mochi.basic.MochiTabBarDefaults
import ui.feice.mochi.basic.MochiTabItem
import ui.feice.mochi.effect.glass.LocalMochiBackdrop
import ui.feice.mochi.effect.glass.mochiBackdropSource
import ui.feice.mochi.effect.glass.rememberMochiBarBackdrop
import ui.feice.mochi.ios.MochiIosTheme

/** One composition for all four routes. Only the page is a glass source.
 * Calendar, charts and school content keep their native renderers and scroll state. */
internal class CampusRoot(private val ui: NativeUI) {
    private data class Placement(val wide: Boolean, val left: Int, val right: Int, val edge: Int, val top: Int, val bottom: Int)
    private var location by mutableStateOf(Placement(false, 0, 0, 0, 0, 0))
    private var selected by mutableIntStateOf(0)
    private var visible by mutableStateOf(false)
    private var covered by mutableStateOf(false)
    private var dark by mutableStateOf(ui.night())
    private var animate by mutableStateOf(ui.motion())
    private var picker by mutableStateOf<PickerRequest?>(null)

    fun cover(value: Boolean) {
        covered = value
        if (value) picker = null
    }

    fun place(bottom: Int) {
        val wide = ui.landscapeTablet()
        location = Placement(wide, ui.paddingLeft, ui.paddingRight, if (wide) ui.paddingTop else bottom, ui.paddingTop, ui.pickerBottom())
    }

    fun present(index: Int, show: Boolean) {
        dark = ui.night()
        animate = ui.motion()
        selected = index.coerceIn(0, ui.tabs.lastIndex)
        visible = show
        if (show) picker = null
    }

    fun choose(trigger: View, field: JSONObject) {
        if (!trigger.isAttachedToWindow || covered) return
        val request = PickerRequest(trigger, field)
        if (request.items.isNotEmpty()) picker = request
    }

    fun dismiss(): Boolean {
        if (picker == null) return false
        picker = null
        return true
    }

    fun create(): View = ComposeView(ui.context).apply {
        setContent {
            MochiIosTheme(isDark = dark, pureBlackDark = false) {
                CompositionLocalProvider(LocalMochiReduceMotion provides !animate) {
                    val glass = rememberMochiBarBackdrop(Color(ui.canvasBg))
                    Box(Modifier.fillMaxSize()) {
                        AndroidView(factory = { ui }, modifier = Modifier
                            .fillMaxSize().mochiBackdropSource(glass))
                        CompositionLocalProvider(LocalMochiBackdrop provides glass) {
                            Dock()
                            val spot = location
                            val insets = with(LocalDensity.current) {
                                PaddingValues(spot.left.toDp(), spot.top.toDp(), spot.right.toDp(), spot.bottom.toDp())
                            }
                            AnimatedContent(
                                targetState = picker,
                                label = "choice",
                                modifier = Modifier.matchParentSize(),
                                transitionSpec = {
                                    val ms = if (animate) 165 else 0
                                    (fadeIn(tween(ms)) + slideInVertically(tween(ms)) { it / 35 }) togetherWith
                                        (fadeOut(tween(ms)) + slideOutVertically(tween(ms)) { it / 40 })
                                }
                            ) { request ->
                                if (request != null) CampusPicker(ui, request, insets, {
                                    if (request === picker) picker = null
                                }) { item ->
                                    if (request === picker && request.anchor.isAttachedToWindow) {
                                        picker = null
                                        ui.components.choose(request.field, item)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    @Composable private fun BoxScope.Dock() {
        val spot = location
        val density = LocalDensity.current
        val gap = with(density) { spot.edge.toDp() } + if (spot.wide) 7.dp else 8.dp
        val count = ui.tabs.size
        val entries = remember {
            persistentListOf(
                tab("首页", R.drawable.gk_calendar_clock),
                tab("课表", R.drawable.gk_calendar_days),
                tab("教务", R.drawable.gk_graduation_cap),
                tab("我的", R.drawable.gk_user_round)
            )
        }
        val edge = if (spot.wide) -1 else 1
        val ms = if (animate) 185 else 0
        AnimatedVisibility(
            visible = visible && !covered,
            // The Android sheet and this Compose layer draw in the same
            // frame. Suppress the retiring dock as soon as a sheet owns taps.
            modifier = Modifier.drawWithContent {
                if (visible && !covered) drawContent()
            }.align(if (spot.wide) Alignment.TopCenter else Alignment.BottomCenter)
                .padding(start = with(density) { spot.left.toDp() } + 9.dp,
                         end = with(density) { spot.right.toDp() } + 9.dp,
                         bottom = if (spot.wide) 0.dp else gap,
                         top = if (spot.wide) gap else 0.dp),
            enter = fadeIn(tween(ms)) + slideInVertically(tween(ms)) { edge * it / 2 },
            exit = ExitTransition.None
        ) {
            BoxWithConstraints(Modifier.widthIn(max = if (spot.wide) 384.dp else 432.dp)) {
                val cell = (maxWidth / count).coerceIn(48.dp, 100.dp)
                MochiTabBar(
                    selectedIndex = selected, items = entries, enabled = visible && !covered,
                    onSelect = { index ->
                        if (index in ui.tabs.indices && visible && !covered) ui.send("tab:" + ui.tabs[index])
                    },
                    colors = MochiTabBarDefaults.colors(selectedContent = Color(ui.blue)),
                    behavior = MochiTabBarDefaults.behavior(
                        height = if (density.fontScale > 1.25f) 69.dp else 62.dp,
                        itemWidth = cell, gel = .72f
                    ),
                    windowInsets = WindowInsets(0, 0, 0, 0)
                )
            }
        }
    }

    private fun tab(label: String, res: Int) = MochiTabItem(label = label) { tint ->
        Image(painterResource(res), null, Modifier.size(23.dp), colorFilter = ColorFilter.tint(tint))
    }
}
