package app.guanke.campus

import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import android.os.Build
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.*
import kotlinx.coroutines.launch
import org.json.JSONObject
import ui.feice.mochi.effect.glass.*
import ui.feice.mochi.theme.MochiTheme

/** Route identity includes a visit number. Data updates on the same visit reuse
 * the same list, field focus, wheel and slide position. Only parent scroll offsets
 * are retained while a nested page is on screen, never the form or query text. */
@Composable internal fun CampusPanels(
    ui: NativeUI, panel: JSONObject?, insets: PaddingValues, revision: Int, deviceMessage: String
) {
    val positions = remember { LinkedHashMap<String, LazyListState>() }
    val focus = LocalFocusManager.current
    val key = panel?.optString("key")
    val activeKey by rememberUpdatedState(key)
    LaunchedEffect(key) {
        focus.clearFocus()
        if (key == null) positions.clear()
    }
    val animate = ui.motion()
    // The backdrop belongs to the presentation, not to either sliding page.
    // Keep it stationary, including while the upper surface follows a drag.
    val settle = CubicBezierEasing(.22f, .74f, .25f, 1f)
    AnimatedVisibility(
        visible = panel != null,
        enter = fadeIn(tween(if (animate) 180 else 0, easing = settle)),
        exit = fadeOut(tween(if (animate) 170 else 0))
    ) { Box(Modifier.fillMaxSize().background(shadeColor(ui))) }
    // One host surface for the entire ordinary stack. Only the full-screen
    // wallpaper editor and presentation/dismissal change the outer layer.
    val host = updateTransition(targetState = panel, label = "panel-host")
    host.AnimatedContent(
        contentKey = { it?.optString("key")?.startsWith("gridPaper|") },
        modifier = Modifier.fillMaxSize(),
        transitionSpec = {
            val paper = initialState?.optString("key")?.startsWith("gridPaper|") == true ||
                targetState?.optString("key")?.startsWith("gridPaper|") == true
            if (animate && paper) (fadeIn(tween(150)) togetherWith fadeOut(tween(130))).using(null)
            else (EnterTransition.None togetherWith ExitTransition.None).using(null)
        }
    ) { item ->
        if (item != null) {
            val visibility = this
            val paper = item.optString("key").startsWith("gridPaper|")
            val current = paper == activeKey?.startsWith("gridPaper|")
            Box(panelGuard(current).fillMaxSize()) {
                CompositionLocalProvider(LocalMochiGlassShadow provides { .10f }) {
                    if (paper) SchedulePaperEditor(ui, item, insets, revision)
                    else CampusSheet(ui, item, positions, activeKey, insets, deviceMessage,
                        visibility, host.currentState == null, host.targetState == null)
                }
            }
        }
    }
}

// Both the outgoing host and its outgoing rows must drop pointer and
// accessibility events before the bridge can receive a stale form id.
private fun panelGuard(active: Boolean): Modifier =
    if (active) Modifier else Modifier.clearAndSetSemantics {}
        .pointerInput(Unit) {
            awaitPointerEventScope {
                while (true) awaitPointerEvent(PointerEventPass.Initial).changes.forEach { it.consume() }
            }
        }

// Give the calendar's dates a quieter base without changing the live glass
// or adding another layer behind each row. Keep the pre-blur fallback.
private fun panelTint(night: Boolean, page: String = ""): Color {
    val base = if (night) Color(0xff132339) else Color(0xfff1f6ff)
    val opacity = when {
        Build.VERSION.SDK_INT < 31 -> .97f
        page == "holidays" -> if (night) .82f else .84f
        else -> if (night) .63f else .49f
    }
    return base.copy(alpha = opacity)
}

private fun shadeColor(ui: NativeUI) = if (ui.night()) Color(0x38030c19) else Color(0x20152946)

// The outer glass samples the page behind the sheet. Its controls must sample
// only the sheet's own tint. Keep the source a sibling so it cannot record
// the controls themselves (or reintroduce sharp text from the parent page).
@Composable internal fun PanelControlLayer(
    background: Color, radius: Dp, content: @Composable () -> Unit
) {
    val controls = rememberMochiBarBackdrop(background.copy(alpha = 1f))
    Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(radius))) {
        Box(Modifier.matchParentSize().mochiBackdropSource(controls).background(background))
        CompositionLocalProvider(LocalMochiBackdrop provides controls) { content() }
    }
}

internal fun pickerShade(ui: NativeUI) = if (ui.night()) Color(0x1F030c19) else Color(0x15152946)

@Composable private fun Shade(ui: NativeUI, dismiss: (() -> Unit)?, standalone: Boolean = false) {
    Box(Modifier.fillMaxSize().background(if (standalone) pickerShade(ui) else Color.Transparent)
        .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) { dismiss?.invoke() }
        .clearAndSetSemantics {})
}

@Composable private fun CampusSheet(
    ui: NativeUI, panel: JSONObject, positions: MutableMap<String, LazyListState>, activeKey: String?,
    insets: PaddingValues, deviceMessage: String, visibility: AnimatedVisibilityScope,
    entering: Boolean, leaving: Boolean
) {
    val title = panel.optString("title")
    val form = panel.optBoolean("form")
    val motion = ui.motion()
    val travel = with(LocalDensity.current) { 16.dp.roundToPx() }
    val settle = CubicBezierEasing(.22f, .74f, .25f, 1f)
    fun leave() {
        if (!ui.applyingPaper()) ui.host.event("back", "", "")
    }
    Box(Modifier.fillMaxSize().semantics { paneTitle = title }) {
        Shade(ui, if (form) null else { { leave() } })
        BoxWithConstraints(Modifier.fillMaxSize().padding(insets)) {
            val centered = maxWidth >= 610.dp || maxWidth >= maxHeight
            val tight = maxHeight < 285.dp
            val windowWidth = maxWidth
            val canPin = maxHeight > 264.dp
            val scale = LocalDensity.current.fontScale
            // Adjacent pages share an edge even on a landscape tablet.
            val width = (maxWidth * .78f).coerceIn(590.dp, 732.dp)
            val inset = if (tight) 2.dp else if (centered) 14.dp else 8.dp
            val edge = if (centered) Alignment.Center else Alignment.BottomCenter
            val pad = if (maxWidth < 360.dp) 12.dp else 16.dp
            val radius = if (tight) 20.dp else 30.dp
            val background = panelTint(ui.night(), panel.optString("key").substringBefore('|'))
            val pull = remember { Animatable(0f) }
            LaunchedEffect(panel.optString("key")) {
                if (pull.value != 0f) {
                    if (motion) pull.animateTo(0f, spring(dampingRatio = .94f, stiffness = 610f))
                    else pull.snapTo(0f)
                }
            }
            // Measure the glass alone. The backdrop and the outside tap target stay still.
            val available = with(LocalDensity.current) { (maxHeight - inset * 2).roundToPx() }
            val bottom = with(LocalDensity.current) { (insets.calculateBottomPadding() + inset).roundToPx() }
            val fromBottom: (Int) -> Int = { height ->
                val gap = if (centered) ((available - height + 1) / 2).coerceAtLeast(0) else 0
                height + bottom + gap
            }
            val slide = with(visibility) {
                Modifier.animateEnterExit(
                    enter = if (motion && entering) slideInVertically(
                        tween(310, easing = CubicBezierEasing(.2f, .78f, .22f, 1f)), initialOffsetY = fromBottom
                    ) else EnterTransition.None,
                    exit = if (motion && leaving) slideOutVertically(
                        tween(235, easing = CubicBezierEasing(.35f, .02f, .65f, 1f)), targetOffsetY = fromBottom
                    ) else ExitTransition.None
                )
            }
            val surface = Modifier.align(edge).padding(horizontal = inset, vertical = inset).then(slide)
                .widthIn(max = width).fillMaxWidth()
                .heightIn(max = CampusBounds.listLimit(maxHeight.value, inset.value).dp)
                .graphicsLayer { translationY = pull.value }
            MochiGlassSurface(modifier = surface, cornerRadius = radius, material = MochiTheme.materials.bar) {
                PanelControlLayer(background, radius) {
                    AnimatedContent(
                        modifier = Modifier.fillMaxWidth().pointerInput(Unit) { detectTapGestures { } }
                            .padding(horizontal = pad, vertical = if (tight) 3.dp else 10.dp),
                        targetState = panel, contentKey = { it.optString("key") }, label = "panel-page",
                        contentAlignment = Alignment.TopCenter,
                        transitionSpec = {
                            val direction = if (targetState.optInt("direction") < 0) -1 else 1
                            val ms = if (direction < 0) 210 else 240
                            if (!motion) (EnterTransition.None togetherWith ExitTransition.None).using(null)
                            else {
                                val enter = fadeIn(tween(165)) +
                                    slideInHorizontally(tween(ms, easing = settle)) { direction * travel }
                                val exit = fadeOut(tween(120)) +
                                    slideOutHorizontally(tween(ms, easing = settle)) { -direction * travel / 2 }
                                (enter togetherWith exit).using(SizeTransform(clip = true) { _, _ ->
                                    tween(ms, easing = settle)
                                })
                            }
                        }
                    ) { page ->
                        CampusSheetPage(ui, page, positions, activeKey, deviceMessage, tight, canPin,
                            windowWidth, inset, pad, width, scale, background, pull)
                    }
                }
            }
        }
    }
}

@Composable private fun CampusSheetPage(
    ui: NativeUI, panel: JSONObject, positions: MutableMap<String, LazyListState>, activeKey: String?,
    deviceMessage: String, tight: Boolean, canPin: Boolean, windowWidth: Dp, inset: Dp, pad: Dp,
    width: Dp, scale: Float, background: Color, pull: Animatable<Float, AnimationVector1D>
) {
    val pageKey = panel.optString("key")
    val route = pageKey.substringBeforeLast('|', pageKey) + "|" + panel.optString("occurrence")
    val previous = panel.optInt("direction") < 0
    val list = remember(pageKey) {
        val saved = if (previous) positions[route] else null
        // A fast pop can briefly leave two LazyColumns in composition.
        // Give each one its own scroll owner, even on the return frame.
        LazyListState(saved?.firstVisibleItemIndex ?: 0, saved?.firstVisibleItemScrollOffset ?: 0).also {
            positions[route] = it
            while (positions.size > 18) positions.remove(positions.keys.first())
        }
    }
    val page = panel.optString("key").substringBefore('|')
    val title = panel.optString("title")
    val form = panel.optBoolean("form")
    val nested = panel.optBoolean("back")
    val motion = ui.motion()
    val rows = panel.optJSONArray("rows")
    val drafts = remember(panel.optString("key")) { if (form) HashMap<String, FieldDraft>() else null }
    val widget = page == "widgetHelp"
    // Keep the message scrollable on short screens. Reveal it on every result,
    // including two identical refresh responses, without a second live toast.
    if (widget) LaunchedEffect(list, ui.scene.widgetRevision) {
        if (list.canScrollBackward) list.scrollToItem(0)
    }
    val style = page == "gridStyle"
    val settings = page == "globalSettings"
    val scope = rememberCoroutineScope()
    fun leave() {
        if (!ui.applyingPaper()) ui.host.event("back", "", "")
    }
    Column(panelGuard(pageKey == activeKey).fillMaxWidth()) {
        val drag = if (form) Modifier else Modifier.pointerInput(motion, nested) {
            var distance = 0f
            val threshold = 74.dp.toPx()
            detectVerticalDragGestures(
                onDragStart = { distance = 0f },
                onVerticalDrag = { change, delta ->
                    distance = (distance + delta).coerceAtLeast(0f)
                    change.consume()
                    if (motion) scope.launch { pull.snapTo(distance * .72f) }
                }, onDragEnd = {
                    if (distance >= threshold) leave()
                    else scope.launch { pull.animateTo(0f, spring(dampingRatio = .94f, stiffness = 610f)) }
                }, onDragCancel = { scope.launch { pull.animateTo(0f) } }
            )
        }
        val live = rememberMochiBarBackdrop(background)
        CompositionLocalProvider(LocalMochiBackdrop provides live) {
            Row(Modifier.fillMaxWidth().then(drag).padding(vertical = if (tight) 0.dp else 2.dp),
                verticalAlignment = Alignment.CenterVertically) {
                if (nested) IwAction(ui, "返回", "chevron-left", iconOnly = true) { ui.send("nativeBack") }
                IwText(title, ui.ink, if (tight) 17 else 19, true,
                    Modifier.weight(1f).padding(horizontal = if (nested) 10.dp else 5.dp).semantics { heading() },
                    maxLines = if (tight) 1 else 3)
                if (!nested) IwAction(ui, "关闭", "x", iconOnly = true) { ui.send("close") }
            }
        }
        val tail = rows?.optJSONObject(rows.length() - 1)
        val footer = tail?.optJSONArray("choices")?.takeIf {
            style && it.length() == 2 && it.optJSONObject(0)?.optString("action") == "grid:reset" &&
                it.optJSONObject(1)?.optString("action") == "close" && canPin
        }
        val cards = remember(rows, windowWidth, inset, pad, width, scale, footer) {
            campusRows(rows, CampusBounds.bodyWidth(windowWidth.value, inset.value, width.value, pad.value),
                scale, widget, footer != null, settings)
        }
        LazyColumn(Modifier.fillMaxWidth().weight(1f, fill = false).mochiBackdropSource(live),
            state = list, contentPadding = PaddingValues(top = 6.dp, bottom = 6.dp),
            verticalArrangement = Arrangement.spacedBy(if (settings) 6.dp else 10.dp)) {
            if (widget) item(key = "widget-live") {
                IwText(deviceMessage, ui.blue, 14, true, Modifier.padding(5.dp)
                    .semantics { liveRegion = LiveRegionMode.Polite })
            }
            items(cards, key = { it.id }, contentType = { it.kind }) { cell ->
                CompositionLocalProvider(LocalFieldDrafts provides drafts) {
                    Box(Modifier.fillMaxWidth()) { CampusRow(ui, cell) }
                }
            }
        }
        if (footer != null) {
            Spacer(Modifier.height(6.dp))
            CampusControls.Actions(ui, footer.records())
        }
    }
}

@Composable internal fun CampusPrompt(
    ui: NativeUI, insets: PaddingValues, title: String, dismiss: () -> Unit,
    content: @Composable ColumnScope.() -> Unit
) {
    Box(Modifier.fillMaxSize().semantics { paneTitle = title }) {
        Shade(ui, dismiss, standalone = true)
        MochiGlassSurface(Modifier.align(Alignment.Center).padding(insets).padding(14.dp)
            .widthIn(max = 462.dp).fillMaxWidth(), cornerRadius = 27.dp) {
            PanelControlLayer(panelTint(ui.night()), 27.dp) {
                Column(Modifier.fillMaxWidth()
                    .pointerInput(Unit) { detectTapGestures {} }.verticalScroll(rememberScrollState()).padding(18.dp),
                    verticalArrangement = Arrangement.spacedBy(13.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        IwText(title, ui.ink, 18, true, Modifier.weight(1f).semantics { heading() })
                        IwAction(ui, "关闭", "x", iconOnly = true, onClick = dismiss)
                    }
                    content()
                }
            }
        }
    }
}

@Composable internal fun XiaomiSteps(ui: NativeUI) {
    val steps = listOf("smartphone" to "双指捏合桌面，点「小部件」",
        "search" to "点「搜索」，选「安卓小部件」",
        "layout-grid" to "找到「i莞大 · 下一项」，拖到桌面")
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        steps.forEachIndexed { i, (glyph, label) ->
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                IwIcon(glyph, if (i == 1) ui.blue else ui.muted, 19)
                IwText((i + 1).toString() + "　" + label, if (i == 1) ui.blue else ui.ink, 14, i == 1)
            }
        }
        IwText("旧版入口在「支持小部件应用」→「全部」→「安卓小部件」。请预留 4×2 空位，取消桌面布局锁定。", ui.muted, 13)
    }
}

@Composable internal fun XiaomiWidgetGuide(
    ui: NativeUI, insets: PaddingValues, offerRetry: Boolean, dismiss: () -> Unit
) {
    CampusPrompt(ui, insets, "小米桌面添加指引", dismiss) {
        if (offerRetry) IwText("没有确认框？可精简重试，不带预览重新请求。", ui.muted, 14)
        XiaomiSteps(ui)
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(9.dp, Alignment.CenterHorizontally)) {
            val homeWidth = if (offerRetry) Modifier.weight(1f) else Modifier.widthIn(min = 136.dp)
            IwAction(ui, "回到桌面", "layout-grid", homeWidth, primary = !offerRetry) { ui.send("widgetHome") }
            if (offerRetry) IwAction(ui, "精简重试", "refresh-cw", Modifier.weight(1f), primary = true) { ui.retryWidget() }
        }
    }
}
