package app.guanke.campus

import android.view.View
import android.os.Build
import androidx.compose.ui.draw.blur
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.CubicBezierEasing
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
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import androidx.compose.ui.graphics.nativeCanvas
import kotlinx.collections.immutable.persistentListOf
import org.json.JSONObject
import ui.feice.mochi.anim.LocalMochiReduceMotion
import ui.feice.mochi.effect.glass.LocalMochiGlassShadow
import ui.feice.mochi.basic.MochiTabBar
import ui.feice.mochi.basic.MochiTabBarDefaults
import ui.feice.mochi.basic.MochiTabItem
import ui.feice.mochi.effect.glass.LocalMochiBackdrop
import ui.feice.mochi.effect.glass.mochiBackdropSource
import ui.feice.mochi.effect.glass.rememberMochiBarBackdrop
import ui.feice.mochi.ios.MochiIosTheme

import androidx.compose.animation.*
import androidx.compose.foundation.background
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import kotlinx.coroutines.delay

/** A single window coordinate system for the wallpaper, inline controls, sheets and dock.
 * A glass node always samples a completed sibling layer, never its own output. */
internal class CampusRoot(private val ui: NativeUI) {
    private data class Placement(
        val wide: Boolean, val left: Int, val right: Int, val edge: Int, val top: Int, val bottom: Int, val navigation: Int
    )
    private var location by mutableStateOf(Placement(false, 0, 0, 0, 0, 0, 0))
    private var pageId: String? = null
    private var page by mutableStateOf<JSONObject?>(null)
    private var modal by mutableStateOf<JSONObject?>(null)
    private var covered by mutableStateOf(false)
    private var dark by mutableStateOf(ui.night())
    private var animate by mutableStateOf(ui.motion())
    private var picker by mutableStateOf<PickerRequest?>(null)
    private var help by mutableStateOf(false)
    private var offerWidgetRetry by mutableStateOf(false)
    var paperRevision by mutableIntStateOf(0)
        private set
    private var deviceMessage by mutableStateOf("")
    var widgetRevision by mutableIntStateOf(0)
        private set
    private var toast by mutableStateOf<String?>(null, neverEqualPolicy())
    private var toastIndex by mutableIntStateOf(0)
    private val selected get() = ui.tabs.indexOf(page?.optString("tab")).coerceAtLeast(0)
    private val visible get() = page != null && modal == null

    /** The day inspector already offers Add in landscape. Retain it in the menu
     * on phones and in day view. Never mutate the bridge payload when rotating. */
    private fun tableActions(panel: JSONObject?, split: Boolean, changeVisible: Boolean): JSONObject? {
        if ((!split && !changeVisible) || panel == null || !panel.optString("key").startsWith("tableMenu|")) return panel
        val copy = JSONObject(panel.toString())
        val rows = copy.optJSONArray("rows") ?: return panel
        for (row in rows.records()) {
            val choices = row.optJSONArray("choices") ?: continue
            for (i in choices.length() - 1 downTo 0) {
                val action = choices.optJSONObject(i)?.optString("action")
                if ((split && action == "add") || (changeVisible && action == "changes")) choices.remove(i)
            }
        }
        return copy
    }

    fun cover(value: Boolean) {
        covered = value
        if (value) { picker = null; help = false }
    }
    fun place(wide: Boolean, left: Int, top: Int, right: Int, bottom: Int, ime: Int) {
        location = Placement(wide, left, right, if (wide) top else bottom, top, ime, bottom)
    }
    fun present(model: JSONObject, panel: JSONObject?, identity: String?) {
        val changed = page?.optInt("session") != model.optInt("session")
        val currentKey = panel?.optString("key")
        if (picker?.panelKey != currentKey || changed) picker = null
        if (changed) toast = null
        dark = ui.night()
        animate = ui.motion()
        if (identity == null || identity != pageId || changed) page = model
        pageId = identity
        modal = panel
    }
    fun choose(field: JSONObject) {
        val key = modal?.optString("key") ?: return
        if (covered || help) return
        val request = PickerRequest(key, field)
        if (request.items.isNotEmpty() || field.optString("input") in setOf("date", "time")) picker = request
        else notice("暂无可选项")
    }
    fun widgetMessage(value: String) { deviceMessage = value; widgetRevision++ }
    fun guide(value: Boolean) { offerWidgetRetry = value; help = value }
    fun manualGuide() { offerWidgetRetry = false; help = true }
    fun guiding(): Boolean = help
    fun refreshPaper() { paperRevision++ }
    fun notice(value: String) { if (value.isNotBlank()) { toast = value; toastIndex++ } }
    fun dismiss(): Boolean {
        if (help) { help = false; return true }
        if (picker == null) return false
        picker = null
        return true
    }
    fun dispose() {
        pageId = null; page = null; modal = null; picker = null
        deviceMessage = ""; toast = null; help = false
        (ui.getChildAt(0) as? ComposeView)?.disposeComposition()
    }

    fun create(): View {
        val view = ComposeView(ui.context)
        ui.addView(view, android.widget.FrameLayout.LayoutParams(-1, -1))
        view.setContent {
            MochiIosTheme(isDark = dark, pureBlackDark = false, glass = true, blur = true) {
                CompositionLocalProvider(LocalMochiReduceMotion provides !animate,
                    LocalMochiGlassShadow provides { .22f }) { WindowContent() }
            }
        }
        return ui
    }

    // Blur the live layer below a presentation, never the text on its surface.
    // Android 8–11 keep the contrast veil. Do not capture bitmaps or replay frames.
    @Composable private fun underlay(active: Boolean, radius: Int): Modifier {
        if (Build.VERSION.SDK_INT < 31) return Modifier
        val amount by animateDpAsState(
            if (active) radius.dp else 0.dp,
            tween(if (animate) 180 else 0, easing = CubicBezierEasing(.22f, .72f, .2f, 1f)),
            label = "live backdrop")
        return if (amount < .5.dp) Modifier else Modifier.blur(amount)
    }

    @Composable private fun WindowContent() {
        val spot = location
        val insets = with(LocalDensity.current) {
            PaddingValues(spot.left.toDp(), spot.top.toDp(), spot.right.toDp(), spot.bottom.toDp())
        }
        val paper = rememberMochiBarBackdrop(Color(ui.canvasBg))
        val glass = rememberMochiBarBackdrop(Color(ui.canvasBg))
        val request = picker
        val panel = modal
        val overlay = request != null || help
        val focus = androidx.compose.ui.platform.LocalFocusManager.current
        LaunchedEffect(overlay) {
            // A picker is drawn in the same window as its form. Do not keep
            // sending IME input to the editor hidden beneath it.
            if (overlay) focus.clearFocus()
        }
        Box(Modifier.fillMaxSize().background(Color(ui.canvasBg))) {
            val front = panel != null && !panel.optString("key").startsWith("gridPaper|")
            Box(Modifier.fillMaxSize().then(underlay(front || overlay, 9)).mochiBackdropSource(glass)
                .then(if (panel != null || covered) Modifier.clearAndSetSemantics {} else Modifier)) {
                val active = page
                val style = active?.takeIf { it.optString("tab") == "table" }
                    ?.optJSONObject("week")?.optJSONObject("style")
                CampusBackground(ui, style, paperRevision, false, Modifier.fillMaxSize().mochiBackdropSource(paper))
                CompositionLocalProvider(LocalMochiBackdrop provides paper) {
                    if (active == null) Launch() else Dashboard(active)
                }
            }
            CompositionLocalProvider(LocalMochiBackdrop provides glass) {
                Dock()
                Box(Modifier.matchParentSize().then(underlay(overlay, 6)).then(if (overlay) Modifier.clearAndSetSemantics {} else Modifier)) {
                    val week = page?.takeIf { it.optString("tab") == "table" }?.optJSONObject("week")
                    val split = spot.wide && week != null && !week.optBoolean("daily") &&
                        week.optJSONArray("boards")?.optJSONObject(1) != null
                    val changeVisible = !week?.optJSONArray("boards")?.optJSONObject(1)?.optString("change").isNullOrEmpty()
                    val shown = remember(panel, split, changeVisible) { tableActions(panel, split, changeVisible) }
                    CampusPanels(ui, shown, insets, paperRevision, deviceMessage)
                }
                AnimatedContent(targetState = request, label = "choices",
                    modifier = Modifier.matchParentSize(), transitionSpec = {
                        val ms = if (animate) 165 else 0
                        (fadeIn(tween(ms)) + slideInVertically(tween(ms)) { it / 35 }) togetherWith
                            (fadeOut(tween(ms)) + slideOutVertically(tween(ms)) { it / 40 })
                    }) { current ->
                    if (current != null && current.field.optString("input") in setOf("date", "time")) {
                        ClockPicker(ui, current, insets) { text ->
                            if (current === picker && current.panelKey == modal?.optString("key")) {
                                picker = null
                                if (text != null) ui.field(current.field.optInt("id"), text)
                            }
                        }
                    } else if (current != null) CampusPicker(ui, current, insets, {
                        if (current === picker) picker = null
                    }) { item ->
                        if (current === picker && current.panelKey == modal?.optString("key")) {
                            picker = null
                            if (!item.optBoolean("on")) {
                                val action = item.optString("action")
                                if (action.isNotEmpty()) ui.send(action)
                                else ui.field(current.field.optInt("id"), item.optString("value"))
                            }
                        }
                    }
                }
                if (help && !covered) XiaomiWidgetGuide(ui, insets, offerWidgetRetry) { help = false }
                Message(insets, panel != null)
            }
        }
    }

    @Composable private fun Dashboard(model: JSONObject) {
        val spot = location
        val density = LocalDensity.current
        val state = rememberSaveableStateHolder()
        val dock = if (density.fontScale > 1.25f) 96.dp else 88.dp
        val top = with(density) { spot.top.toDp() }
        val nav = with(density) { CampusBounds.nav(spot.navigation.toDp().value).dp }
        val bottom = if (spot.wide) 20.dp else dock
        val mod = Modifier.fillMaxSize().padding(start = with(density) { spot.left.toDp() }, top = top,
            end = with(density) { spot.right.toDp() }, bottom = nav).clipToBounds()
        AnimatedContent(targetState = model, contentKey = { it.optString("tab") },
            modifier = Modifier.fillMaxSize(), label = "tabs", transitionSpec = {
                val dir = if (ui.tabs.indexOf(targetState.optString("tab")) > ui.tabs.indexOf(initialState.optString("tab"))) 1 else -1
                val ms = if (animate) 195 else 0
                (fadeIn(tween(ms)) + slideInHorizontally(tween(ms)) { dir * it / 19 }) togetherWith
                    (fadeOut(tween(ms / 2)) + slideOutHorizontally(tween(ms)) { -dir * it / 25 })
            }) { frame ->
            val tab = frame.optString("tab")
            state.SaveableStateProvider(tab) {
                if (tab == "table") SchedulePage(ui, frame, mod, bottom, spot.wide)
                else DashboardPage(ui, frame, mod, bottom, spot.wide)
            }
        }
    }

    @Composable private fun BoxScope.Launch() {
        var retry by remember { mutableStateOf(false) }
        LaunchedEffect(Unit) { delay(10000); retry = true }
        Column(Modifier.align(Alignment.Center), horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(13.dp)) {
            BrandImage(68.dp)
            IwText("i莞大", ui.ink, 22, true)
            if (retry) IwAction(ui, "重新载入本机课表", "refresh-cw") { ui.host.reloadLocal() }
        }
    }
    @Composable private fun BoxScope.Message(insets: PaddingValues, panel: Boolean) {
        val message = toast
        LaunchedEffect(toastIndex) {
            if (message != null) { delay(3200); toast = null }
        }
        if (message != null && !covered) {
            val offset = if (panel || location.wide) 18.dp else 100.dp
            IwText(message, if (dark) 0xff16283d.toInt() else 0xfff4f8ff.toInt(), 14, true,
                Modifier.align(Alignment.BottomCenter).padding(insets).padding(20.dp, offset)
                    .widthIn(max = 476.dp).background(if (dark) Color(0xffeaf2ff) else Color(0xff203450), RoundedCornerShape(18.dp))
                    .semantics { liveRegion = LiveRegionMode.Polite }.padding(18.dp, 12.dp), align = TextAlign.Center)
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
            modifier = Modifier.then(underlay(help, 6)).drawWithContent {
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

@Composable internal fun BrandImage(side: Dp) {
    val context = LocalContext.current
    val pixels = with(LocalDensity.current) { side.roundToPx().coerceAtLeast(1) }
    val image = remember(context, pixels) {
        val icon = context.getDrawable(R.mipmap.ic_launcher)
        val bmp = android.graphics.Bitmap.createBitmap(pixels, pixels, android.graphics.Bitmap.Config.ARGB_8888)
        icon?.setBounds(0, 0, pixels, pixels)
        icon?.draw(android.graphics.Canvas(bmp))
        bmp.asImageBitmap()
    }
    Image(image, null, modifier = Modifier.size(side))
}

@Composable internal fun CampusBackground(
    ui: NativeUI, style: JSONObject?, revision: Int, editor: Boolean, modifier: Modifier
) {
    val night = ui.night()
    val wall = style?.optInt("wall") ?: 0
    val theme = remember(wall, style?.optInt("veil"), night, revision, editor) {
        if (wall == 0 || style == null) null
        else GridTheme(ui, style, if (wall != 4) null else if (editor) ui.wallpaper.preview() else ui.wallpaper.current())
    }
    Spacer(modifier.drawWithCache {
        val w = size.width
        val h = size.height
        val unit = minOf(w, h).coerceAtLeast(1f)
        fun light(x: Float, y: Float, radius: Float, color: Color) =
            Brush.radialGradient(listOf(color, color.copy(alpha = 0f)), Offset(x * w, y * h), unit * radius)
        val lights = listOf(
            light(.09f, .09f, .87f, if (night) Color(0x82234365) else Color(0x7ebddcff)),
            light(.98f, .24f, .77f, if (night) Color(0x464d3e75) else Color(0x65e2dbff)),
            light(.04f, .98f, .69f, if (night) Color(0x81224d60) else Color(0x6b8ddfe4)),
            light(.88f, .95f, .72f, if (night) Color(0x684a3f73) else Color(0x77e3c9fa)),
            light(.44f, 1.08f, .50f, if (night) Color(0x73354281) else Color(0x5490b1f5))
        )
        onDrawBehind {
            drawRect(if (night) Color(0xff101929) else Color(0xfff5f7fc))
            if (theme == null) lights.forEach { drawRect(it) }
            else drawIntoCanvas { theme.background(it.nativeCanvas, w.toInt(), h.toInt(), true) }
        }
    })
}
