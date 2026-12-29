package app.guanke.campus

import androidx.activity.compose.BackHandler
import androidx.compose.animation.*
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import kotlinx.collections.immutable.persistentListOf
import org.json.JSONObject
import ui.feice.mochi.basic.MochiSlider
import ui.feice.mochi.basic.MochiSliderDefaults
import ui.feice.mochi.basic.MochiTabBar
import ui.feice.mochi.basic.MochiTabBarDefaults
import ui.feice.mochi.basic.MochiTabItem
import ui.feice.mochi.effect.glass.LocalMochiBackdrop
import ui.feice.mochi.effect.glass.MochiGlassSurface
import ui.feice.mochi.effect.glass.mochiBackdropSource
import ui.feice.mochi.effect.glass.rememberMochiBarBackdrop
import ui.feice.mochi.theme.MochiTheme
import kotlin.math.roundToInt

/** Only read by card draw nodes. Updating alpha leaves text layout, the live
 * outline, adjacent breaks and the underlying local photograph intact. */
internal val LocalScheduleFill = staticCompositionLocalOf<State<Int>?> { null }

private fun JSONObject.paperStyle(veil: Int, fill: Int): JSONObject {
    val draft = JSONObject()
    for (name in keys()) draft.put(name, opt(name))
    return draft.put("veil", veil).put("fill", fill)
}

@Composable
internal fun SchedulePaperEditor(ui: NativeUI, panel: JSONObject, insets: PaddingValues, revision: Int) {
    val rows = panel.scheduleItems("rows")
    val sample = rows.firstOrNull()?.takeIf { it.optString("type") == "paperPreview" }
    val style = sample?.optJSONObject("style")
    if (sample == null || style == null) {
        LaunchedEffect(Unit) { if (!ui.applyingPaper()) ui.send("grid:paperCancel") }
        return
    }
    val week = sample.optJSONObject("week")
    val board = week?.optJSONArray("boards")?.optJSONObject(1)
    val wall = style.optInt("wall")
    val veil = remember { mutableIntStateOf(style.optInt("veil", 50).coerceIn(0, 100)) }
    val fill = remember { mutableIntStateOf(style.optInt("fill", 100).coerceIn(60, 100)) }
    val saving = panel.optBoolean("paperSaving")
    val missing = wall == 4 && ui.wallpaper.missing()
    var opened by remember { mutableStateOf(true) }
    var confirm by remember { mutableStateOf(false) }
    fun cancel() {
        if (!saving && !ui.applyingPaper()) ui.send("grid:paperCancel")
    }
    BackHandler {
        if (confirm) confirm = false else cancel()
    }
    val opaque by remember { derivedStateOf { fill.intValue == 100 } }
    // Ink contrast changes only at full opacity. Exact alpha is painted at
    // draw time, not by reparsing or laying out the board for every drag tick.
    val snapshot = remember(sample, opaque) {
        JSONObject().put("week", week).put("choices", sample.optJSONArray("choices"))
            .put("style", style.paperStyle(style.optInt("veil", 50), if (opaque) 100 else 99))
    }
    val paper = rememberMochiBarBackdrop(Color(ui.canvasBg))
    val wide = ui.landscapeTablet()
    val large = LocalDensity.current.fontScale > 1.25f
    val dock = if (large) 96.dp else 88.dp
    val top = if (wide) 82.dp else 62.dp
    val bottom = if (wide) 12.dp else dock
    val gutter = if (wide) 18.dp else 8.dp
    Box(Modifier.fillMaxSize().background(Color(ui.canvasBg))) {
        // The background and inert board form one source. No floating button
        // is inside its own backdrop, and the dashboard cannot receive a tap.
        Box(Modifier.fillMaxSize().mochiBackdropSource(paper)) {
            val live = remember(style, veil.intValue) { style.paperStyle(veil.intValue, style.optInt("fill", 100)) }
            CampusBackground(ui, live, revision, true, Modifier.fillMaxSize())
            Spacer(Modifier.matchParentSize().pointerInput(Unit) { detectTapGestures {} })
            CompositionLocalProvider(LocalScheduleFill provides fill) {
                SchedulePreview(ui, snapshot, Modifier.fillMaxSize().padding(insets)
                    .padding(start = gutter, end = gutter, top = top, bottom = bottom))
            }
        }
        CompositionLocalProvider(LocalMochiBackdrop provides paper) {
            BoxWithConstraints(Modifier.fillMaxSize().padding(insets)) {
                val toolsHeight = minOf(maxHeight * (if (wide) .68f else .46f),
                    (maxHeight - top - bottom - 6.dp).coerceAtLeast(60.dp))
                val compact = maxWidth < 380.dp || large
                Row(Modifier.fillMaxWidth().height(top).padding(horizontal = gutter),
                    verticalAlignment = Alignment.CenterVertically) {
                    IwAction(ui, "取消", "x", iconOnly = compact, enabled = !saving) { cancel() }
                    Column(Modifier.weight(1f).padding(horizontal = 6.dp)
                        .semantics { contentDescription = "课表壁纸，" + board?.optString("title").orEmpty() },
                        horizontalAlignment = if (wide) Alignment.Start else Alignment.CenterHorizontally) {
                        IwText(board?.optString("title") ?: "课表", ui.ink, if (large) 15 else 18, true, maxLines = 1)
                        if (!large || wide) IwText(board?.optString("sub") ?: "课表壁纸", ui.muted, 12,
                            maxLines = 1, numeric = true)
                    }
                    IwBar(ui) {
                        IwAction(ui, if (opened) "收起" else "调节", if (opened) "chevron-down" else "settings-2",
                            Modifier.semantics { contentDescription = if (opened) "收起调节面板" else "展开调节面板" },
                            iconOnly = compact) {
                            opened = !opened
                            confirm = false
                        }
                    }
                    Spacer(Modifier.width(6.dp))
                    IwAction(ui, "应用", "check", primary = true, enabled = !saving && !missing && !confirm) {
                        if (!ui.applyingPaper()) ui.send("grid:paperApply")
                    }
                }
                PaperDock(ui, wide, large, Modifier.align(if (wide) Alignment.TopCenter else Alignment.BottomCenter)
                    .padding(horizontal = 8.dp, vertical = 8.dp))
                val ms = if (ui.motion()) 185 else 0
                // Course colors and user photos can be arbitrarily light or dark.
                // Keep fixed-ink slider labels on a matching theme tint, even on
                // devices where the glass renderer uses its flat fallback.
                val coat = Color(ui.canvasBg)
                val tray = MochiTheme.materials.bar?.copy(
                    tint = coat.copy(alpha = if (ui.night()) .68f else .70f),
                    adaptive = false, fallback = coat.copy(alpha = .95f)
                )
                AnimatedVisibility(visible = opened,
                    modifier = Modifier.align(if (wide) Alignment.BottomEnd else Alignment.BottomCenter)
                        .padding(start = 12.dp, end = 12.dp, bottom = bottom)
                        .widthIn(max = if (wide) 394.dp else 486.dp).heightIn(max = toolsHeight),
                    enter = fadeIn(tween(ms)) + slideInVertically(tween(ms)) { it / 5 },
                    exit = fadeOut(tween(ms)) + slideOutVertically(tween(ms)) { it / 5 }) {
                    MochiGlassSurface(modifier = Modifier.fillMaxWidth(), material = tray,
                        cornerRadius = 28.dp) {
                        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            if (confirm) {
                                IwText("移除本机壁纸？", ui.ink, 17, true)
                                IwText("点「应用」后移除本机壁纸，相册里的原图会保留。", ui.ink, 14)
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    IwAction(ui, "取消", "x", Modifier.weight(1f)) { confirm = false }
                                    IwAction(ui, "移除", "trash-2", Modifier.weight(1f), danger = true) {
                                        if (!ui.applyingPaper()) ui.wallpaper.remove()
                                        confirm = false
                                    }
                                }
                            } else {
                                for (item in rows) {
                                    if (item.optString("rowKey") == "paper-actions") continue
                                    when (item.optString("type")) {
                                        "strip" -> ServiceChoices(ui, item)
                                        "wallpaper" -> PaperPhotos(ui, wall, missing, saving, revision) { confirm = true }
                                        "slider" -> {
                                            val value = when (item.optString("action")) {
                                                "grid:veil:" -> veil
                                                "grid:fill:" -> fill
                                                else -> continue
                                            }
                                            PaperAdjustment(ui, item, value, saving)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PaperPhotos(ui: NativeUI, wall: Int, missing: Boolean, saving: Boolean, revision: Int, remove: () -> Unit) {
    val photo = remember(revision) { ui.wallpaper.preview() }
    if (missing) IwText("本机壁纸无法读取，请重新选择照片或切回默认背景。", ui.ink, 13)
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val stacked = photo != null && maxWidth < ((if (wall == 4) 205 else 325) * LocalDensity.current.fontScale).dp
        val select: @Composable () -> Unit = {
            IwAction(ui, if (photo == null) "选择本机照片" else "更换照片", "file-up", enabled = !saving) {
                if (!ui.applyingPaper()) ui.wallpaper.pick()
            }
        }
        val actions: @Composable () -> Unit = {
            if (photo != null) {
                if (wall != 4) IwAction(ui, "使用照片", "check", enabled = !saving) { ui.send("grid:wall:4") }
                IwAction(ui, "移除", "trash-2", danger = true, enabled = !saving, onClick = remove)
            }
        }
        val space = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally)
        if (stacked) Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(4.dp)) {
            select()
            Row(Modifier.fillMaxWidth(), horizontalArrangement = space) { actions() }
        } else Row(Modifier.fillMaxWidth(), horizontalArrangement = space) { select(); actions() }
    }
}

@Composable
private fun PaperAdjustment(ui: NativeUI, item: JSONObject, state: MutableIntState, saving: Boolean) {
    val action = item.optString("action")
    val title = item.optString("title")
    val low = item.optInt("min")
    val high = item.optInt("max", 100)
    if (low >= high) return
    val stacked = LocalDensity.current.fontScale > 1.3f
    val slider: @Composable (Modifier) -> Unit = { mod ->
        MochiSlider(value = state.intValue.toFloat(),
            onValueChange = { state.intValue = it.roundToInt().coerceIn(low, high) },
            modifier = mod.semantics { contentDescription = title },
            enabled = !saving, valueRange = low.toFloat()..high.toFloat(),
            onValueChangeFinished = {
                // A rapid return to the initial value can precede the first
                // bridge echo. Commit each release in order, never a drag tick.
                if (!ui.applyingPaper()) ui.send(action + state.intValue)
            },
            colors = MochiSliderDefaults.colors(activeTrack = Color(ui.blue)))
    }
    Row(Modifier.fillMaxWidth().padding(horizontal = 5.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        IwText(title, ui.ink, 14, true, if (stacked) Modifier.weight(1f) else Modifier)
        if (!stacked) slider(Modifier.weight(1f))
        IwText(state.intValue.toString() + "%", ui.ink, 13, true, numeric = true)
    }
    if (stacked) slider(Modifier.fillMaxWidth())
}

/** An inert copy of the production dock, for visual comparison only. */
@Composable
private fun PaperDock(ui: NativeUI, wide: Boolean, large: Boolean, modifier: Modifier) {
    val items = remember {
        persistentListOf(
            MochiTabItem(label = "首页") { tint -> IwIcon("calendar-clock", tint.toArgb(), 23) },
            MochiTabItem(label = "课表") { tint -> IwIcon("calendar-days", tint.toArgb(), 23) },
            MochiTabItem(label = "教务") { tint -> IwIcon("graduation-cap", tint.toArgb(), 23) },
            MochiTabItem(label = "我的") { tint -> IwIcon("user-round", tint.toArgb(), 23) }
        )
    }
    BoxWithConstraints(modifier.widthIn(max = if (wide) 384.dp else 432.dp).clearAndSetSemantics {}) {
        MochiTabBar(selectedIndex = 1, items = items, enabled = false, onSelect = {},
            colors = MochiTabBarDefaults.colors(selectedContent = Color(ui.blue)),
            behavior = MochiTabBarDefaults.behavior(height = if (large) 69.dp else 62.dp,
                itemWidth = (maxWidth / 4).coerceIn(48.dp, 100.dp), gel = .72f),
            windowInsets = WindowInsets(0, 0, 0, 0))
    }
}
