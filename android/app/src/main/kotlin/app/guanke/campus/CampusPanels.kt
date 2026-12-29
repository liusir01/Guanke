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
    AnimatedContent(
        targetState = panel, contentKey = { it?.optString("key") }, label = "panel",
        modifier = Modifier.fillMaxSize(),
        transitionSpec = {
            val ms = if (animate) 225 else 0
            val half = if (animate) 146 else 0
            val direction = if ((targetState?.optInt("direction") ?: 0) < 0) -1 else 1
            when {
                initialState == null -> (fadeIn(tween(half)) + slideInVertically(tween(ms)) { it / 11 }) togetherWith ExitTransition.None
                targetState == null -> EnterTransition.None togetherWith (fadeOut(tween(half)) + slideOutVertically(tween(ms)) { it / 10 })
                else -> (fadeIn(tween(half)) + slideInHorizontally(tween(ms)) { direction * it / 10 }) togetherWith
                    (fadeOut(tween(half)) + slideOutHorizontally(tween(ms)) { -direction * it / 11 })
            }
        }
    ) { item ->
        if (item != null) {
            val pageKey = item.optString("key")
            val route = pageKey.substringBeforeLast('|', pageKey)
            val previous = item.optInt("direction") < 0
            val list = remember(pageKey) {
                val saved = if (previous) positions[route] else null
                (saved ?: LazyListState()).also {
                    positions[route] = it
                    while (positions.size > 18) positions.remove(positions.keys.first())
                }
            }
            // An exiting sheet still draws for a few frames. It must never submit its field ids
            // to the next form or emit another action during the transition.
            val guard = if (pageKey == activeKey) Modifier else Modifier.clearAndSetSemantics {}
                .pointerInput(Unit) {
                    awaitPointerEventScope {
                        while (true) awaitPointerEvent(PointerEventPass.Initial).changes.forEach { it.consume() }
                    }
                }
            Box(guard.fillMaxSize()) {
                if (pageKey.startsWith("gridPaper|")) SchedulePaperEditor(ui, item, insets, revision)
                else CampusSheet(ui, item, list, insets, deviceMessage)
            }
        }
    }
}

@Composable private fun Shade(ui: NativeUI, dismiss: (() -> Unit)?) {
    Box(Modifier.fillMaxSize().background(if (ui.night()) Color(0x80030c19) else Color(0x48152946))
        .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) { dismiss?.invoke() }
        .clearAndSetSemantics {})
}

@Composable private fun CampusSheet(
    ui: NativeUI, panel: JSONObject, list: LazyListState, insets: PaddingValues, deviceMessage: String
) {
    val route = panel.optString("key").substringBefore('|')
    val title = panel.optString("title")
    val form = panel.optBoolean("form")
    val nested = panel.optBoolean("back")
    val motion = ui.motion()
    val rows = panel.optJSONArray("rows")
    val drafts = remember(panel.optString("key")) { if (form) HashMap<String, FieldDraft>() else null }
    val widget = route == "widgetHelp"
    // Keep the message scrollable on short screens. Reveal it on every result,
    // including two identical refresh responses, without a second live toast.
    if (widget) LaunchedEffect(list, ui.scene.widgetRevision) {
        if (list.canScrollBackward) list.scrollToItem(0)
    }
    val style = route == "gridStyle"
    val settings = route == "globalSettings"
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
            val width = when {
                title == "选择教学周" -> 664.dp
                panel.optBoolean("query") && maxWidth >= 860.dp -> 766.dp
                else -> 590.dp
            }
            val inset = if (tight) 2.dp else if (centered) 14.dp else 8.dp
            val edge = if (centered) Alignment.Center else Alignment.BottomCenter
            val pad = if (maxWidth < 360.dp) 12.dp else 16.dp
            val radius = if (tight) 20.dp else 30.dp
            val background = if (ui.night()) Color(0xeb17283d) else Color(0xecf3f7fd)
            val pull = remember { Animatable(0f) }
            val scope = rememberCoroutineScope()
            val surface = Modifier.align(edge).padding(horizontal = inset, vertical = inset)
                .widthIn(max = width).fillMaxWidth()
                .heightIn(max = CampusBounds.listLimit(maxHeight.value, inset.value).dp)
                .graphicsLayer { translationY = pull.value }
            MochiGlassSurface(modifier = surface, cornerRadius = radius, material = MochiTheme.materials.bar) {
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(radius))
                    .background(background).pointerInput(Unit) { detectTapGestures { } }
                    .padding(horizontal = pad, vertical = if (tight) 3.dp else 10.dp)) {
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
                                else scope.launch { pull.animateTo(0f, spring(stiffness = 530f)) }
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
                    val animateList = motion && !style && !form
                    LazyColumn(Modifier.fillMaxWidth().weight(1f, fill = false).mochiBackdropSource(live),
                        state = list, contentPadding = PaddingValues(top = 6.dp, bottom = 6.dp),
                        verticalArrangement = Arrangement.spacedBy(if (settings) 6.dp else 10.dp)) {
                        if (widget) item(key = "widget-live") {
                            IwText(deviceMessage, ui.blue, 14, true, Modifier.padding(5.dp)
                                .semantics { liveRegion = LiveRegionMode.Polite })
                        }
                        items(cards, key = { it.id }, contentType = { it.kind }) { cell ->
                            val entrance = if (animateList && cell.kind != "field")
                                Modifier.animateItem(fadeInSpec = tween(155), placementSpec = null, fadeOutSpec = null)
                            else Modifier
                            CompositionLocalProvider(LocalFieldDrafts provides drafts) {
                                Box(Modifier.fillMaxWidth().then(entrance)) { CampusRow(ui, cell) }
                            }
                        }
                    }
                    if (footer != null) {
                        Spacer(Modifier.height(6.dp))
                        CampusControls.Actions(ui, footer.records())
                    }
                }
            }
        }
    }
}

@Composable internal fun CampusPrompt(
    ui: NativeUI, insets: PaddingValues, title: String, dismiss: () -> Unit,
    content: @Composable ColumnScope.() -> Unit
) {
    Box(Modifier.fillMaxSize().semantics { paneTitle = title }) {
        Shade(ui, dismiss)
        MochiGlassSurface(Modifier.align(Alignment.Center).padding(insets).padding(14.dp)
            .widthIn(max = 462.dp).fillMaxWidth(), cornerRadius = 27.dp) {
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(27.dp))
                .background(if (ui.night()) Color(0xfa17283e) else Color(0xfaf6f9ff))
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
