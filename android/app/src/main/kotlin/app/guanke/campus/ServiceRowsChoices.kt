package app.guanke.campus

import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import ui.feice.mochi.basic.MochiTabItem
import ui.feice.mochi.basic.MochiTabBar
import ui.feice.mochi.basic.MochiTabBarDefaults
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.collections.immutable.toImmutableList
import kotlinx.coroutines.delay
import org.json.JSONObject
import ui.feice.mochi.basic.MochiSegmentedControl
import ui.feice.mochi.basic.MochiSegmentedDefaults
import ui.feice.mochi.theme.MochiTheme

internal val serviceChoiceKinds = setOf("tools", "tiles", "commands", "picks", "strip")

private fun segmentIndex(entries: List<JSONObject>): Int {
    if (entries.any { it.optBoolean("disabled") || '\n' in it.serviceText("title") || it.serviceText("title").isBlank() }) return -1
    if (!ServiceRowRules.group(entries.map { it.serviceText("action") })) return -1
    return entries.indices.singleOrNull { entries[it].optBoolean("on") } ?: -1
}

// Observe in the initial pass so even a release just beyond the thumb cannot
// commit a selection. Never consume input or shadow Mochi's semantics.
private fun Modifier.guardSelection(gesture: ServiceRowRules.Gesture) = pointerInput(gesture) {
    awaitEachGesture {
        val down = awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
        gesture.start(down.position.x, down.position.y)
        gesture.observe(down.position.x, down.position.y, currentEvent.changes.size,
            size.width, size.height, viewConfiguration.touchSlop)
        try {
            do {
                val event = awaitPointerEvent(PointerEventPass.Initial)
                val first = event.changes.first()
                gesture.observe(first.position.x, first.position.y, event.changes.size,
                    size.width, size.height, viewConfiguration.touchSlop)
                awaitPointerEvent(PointerEventPass.Final)
            } while (event.changes.any { it.pressed })
        } finally { gesture.finish() }
    }
}

@Composable
private fun ServiceSegments(ui: NativeUI, entries: List<JSONObject>, checked: Int) {
    val actions = entries.map { it.serviceText("action") }
    val captions = entries.map { it.serviceText("title") }.toImmutableList()
    val dark = ui.night()
    val active = if (dark) 0xffd8ebff.toInt() else 0xff003679.toInt()
    val icons = entries.any { it.serviceText("glyph").isNotEmpty() }
    val decorated = icons || entries.any { it.optInt("signal", -1) >= 0 }
    var selected by remember(actions) { mutableIntStateOf(checked) }
    LaunchedEffect(actions, checked) { selected = checked }
    // Revert a refused action. Never notify the bridge on an external echo.
    LaunchedEffect(actions, selected, checked) {
        if (selected != checked) {
            delay(650)
            selected = checked
        }
    }
    val target = selected.coerceIn(0, entries.lastIndex)
    val gesture = remember(actions) { ServiceRowRules.Gesture() }
    var reset by remember(actions) { mutableIntStateOf(0) }
    // Icon-based navigation uses exactly the same live glass and travelling
    // lens as the root dock. Plain, short settings keep their text control.
    val useDock = icons && entries.all { it.serviceText("glyph").isNotBlank() }
    val select: (Int) -> Unit = { index ->
        if (!gesture.allowed()) reset++
        else if (index in actions.indices && selected != index) {
            selected = index
            ui.send(actions[index])
        }
    }
    if (useDock) {
        val tabs = entries.mapIndexed { index, entry ->
            val glyph = entry.serviceText("glyph")
            MochiTabItem(label = captions[index]) { tint ->
                IwIcon(glyph, ui.statusInk(entry, tint.toArgb()), 19)
            }
        }.toImmutableList()
        BoxWithConstraints(Modifier.fillMaxWidth().guardSelection(gesture), contentAlignment = Alignment.Center) {
            val cell = (maxWidth / tabs.size).coerceIn(48.dp, 118.dp)
            val scale = LocalDensity.current.fontScale
            // A sheet has a fixed backing. Window samples above it can flip
            // the glass to a light plate without changing our selected blue.
            val bar = MochiTheme.materials.bar
            val material = if (dark) bar?.copy(adaptive = false, tint = Color(0x80101e34)) else bar
            val colors = if (dark) MochiTabBarDefaults.colors(
                content = Color(0xffedf4ff), selectedContent = Color(ui.blue),
                indicator = Color(0xb3103159)
            ) else MochiTabBarDefaults.colors(selectedContent = Color(ui.blue))
            key(actions, reset) {
                MochiTabBar(selectedIndex = target, items = tabs, onSelect = select,
                    material = material, colors = colors,
                    behavior = MochiTabBarDefaults.behavior(
                        height = if (scale > 1.25f) 69.dp else 62.dp,
                        itemWidth = cell, gel = .72f
                    ), windowInsets = WindowInsets(0, 0, 0, 0))
            }
        }
        return
    }
    Box(Modifier.fillMaxWidth().guardSelection(gesture)) {
        key(actions, reset) {
            MochiSegmentedControl(
                selectedIndex = target,
                onSelect = select,
                items = captions, modifier = Modifier.fillMaxWidth(),
                colors = MochiSegmentedDefaults.colors(
                    track = if (dark) Color(0x9f1b2c43) else Color(0x92eaf1fa),
                    thumb = if (dark) Color(0xff285187) else Color(0xffcbe3ff),
                    selectedContent = if (decorated) Color.Transparent else Color(active),
                    content = if (decorated) Color.Transparent else Color(ui.muted)
                ),
                behavior = MochiSegmentedDefaults.behavior(height = if (icons) 62.dp else 48.dp, pressScale = 1.018f)
            )
        }
        // Mochi owns input, drag and accessibility. The optional foreground
        // supplies category colours and glyphs only, with no extra hit target.
        if (decorated) Row(Modifier.matchParentSize().padding(horizontal = 2.dp).clearAndSetSemantics {}) {
            entries.forEachIndexed { index, entry ->
                val ink = ui.statusInk(entry, if (index == target) active else ui.muted)
                val icon = entry.serviceText("glyph")
                Column(Modifier.weight(1f).fillMaxHeight(), horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(3.dp, Alignment.CenterVertically)) {
                    if (icon.isNotBlank()) IwIcon(icon, ink, 17)
                    IwText(captions[index], ink, 13, index == target, align = TextAlign.Center)
                }
            }
        }
    }
}

@Composable
internal fun ServiceChoices(ui: NativeUI, item: JSONObject) {
    val entries = item.serviceEntries()
    if (entries.isEmpty()) return
    val type = item.serviceText("type")
    val checked = if (type == "strip") segmentIndex(entries) else -1
    val density = LocalDensity.current
    val scale = density.fontScale.coerceAtLeast(1f)
    val measurer = rememberTextMeasurer()
    val pair = type == "strip" && entries.size == 2
    val longestPixels = if (checked >= 0 || type == "commands" || pair) {
        val style = TextStyle(fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
        entries.maxOf { measurer.measure(it.serviceText("title"), style, softWrap = false).size.width }
    } else 0
    val longest = longestPixels / density.density
    val colors = type == "picks" && entries.all { it.serviceText("action").startsWith("color:") }
    val weeks = type == "picks" && entries.all { it.serviceText("action").startsWith("toggleWeek:") }
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val width = maxWidth.value
        val count = entries.size
        if (ServiceRowRules.fits(count, checked, width, longest + 18f, scale)) {
            ServiceSegments(ui, entries, checked)
            return@BoxWithConstraints
        }
        // A long label or an enlarged accessibility font uses complete
        // wrapping captions. Add rows instead of clipping a segment.
        val capacity = when {
            pair -> if (ServiceRowRules.paired(constraints.maxWidth, with(density) { 6.dp.roundToPx() },
                    with(density) { 9.dp.roundToPx() }, longestPixels)) 2 else 1
            colors -> if (width >= 8 * 48f + 7 * 6f) 8 else 4
            weeks -> if (scale > 1.3f) 4 else if (width >= 400f) 7 else 5
            type == "commands" -> if (width >= 285f && scale <= 1.22f && longest + 55 <= (width - 8) / 2) 2 else 1
            type == "tiles" -> if (width / scale >= 720f) 4 else if (width / scale >= 256f) 2 else 1
            type == "tools" -> if (width / scale < 305f) 2 else if (count == 6) 3 else 4
            type == "picks" -> if (scale > 1.22f) 3 else 5
            checked >= 0 -> (width / (longest + 20f)).toInt().coerceIn(1, 4)
            else -> if (width / scale >= 245f) 2 else 1
        }
        val columns = ServiceRowRules.columns(count, capacity, width)
        Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(7.dp)) {
            entries.chunked(columns).forEach { row ->
                val equal = (type == "commands" || type == "tiles" || type == "tools") && columns > 1
                Row(Modifier.fillMaxWidth().then(if (equal) Modifier.height(IntrinsicSize.Max) else Modifier),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    row.forEach { option ->
                        val modifier = Modifier.weight(1f).then(if (equal) Modifier.fillMaxHeight() else Modifier)
                        if (colors) ServiceSwatch(ui, option, modifier)
                        else ServiceOption(ui, option, type, weeks, modifier)
                    }
                    repeat(columns - row.size) { Spacer(Modifier.weight(1f)) }
                }
            }
        }
    }
}

@Composable
private fun ServiceSwatch(ui: NativeUI, item: JSONObject, modifier: Modifier) {
    val tone = Math.floorMod(item.optInt("tone"), 8)
    val label = listOf("蓝色", "青绿", "橙色", "紫色", "粉色", "湖蓝", "草绿", "金色")[tone]
    val action = item.serviceText("action")
    val on = item.optBoolean("on")
    val enabled = action.isNotBlank() && !item.optBoolean("disabled")
    val slot = modifier.heightIn(min = 48.dp).clip(CircleShape).semantics {
        contentDescription = label
        selected = on
        if (!enabled) disabled()
    }
    Box(if (enabled) slot.iwTap(label) { ui.send(action) } else slot, contentAlignment = Alignment.Center) {
        Box(Modifier.size(33.dp).background(Color(ui.tint(tone)), CircleShape), contentAlignment = Alignment.Center) {
            if (on) IwIcon("check", 0xffffffff.toInt(), 19)
        }
    }
}

@Composable
private fun ServiceOption(ui: NativeUI, item: JSONObject, type: String, week: Boolean, modifier: Modifier) {
    val on = item.optBoolean("on")
    val title = item.serviceText("title")
    val sub = item.serviceText("sub")
    val value = item.serviceText("value")
    val action = item.serviceText("action")
    val glyph = item.serviceText("glyph")
    val tone = item.optInt("tone")
    val ink = ui.statusInk(item, if (on) ui.blue else ui.ink)
    val compact = week || type == "picks" || type == "tools" || type == "strip"
    val label = if (week) "第 " + title + " 周" else serviceLabel(title, sub, value)
    val small = type == "tools" || type == "picks"
    val padding = PaddingValues(horizontal = if (small) 3.dp else 9.dp, vertical = if (week) 6.dp else 10.dp)
    ServiceButton(ui, item, modifier, on, label, padding) {
        if (compact) {
            Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(4.dp)) {
                if (glyph.isNotBlank() && !week && !action.startsWith("preset:")) {
                    if (type == "tools") IwTile(ui, glyph, tone, 29)
                    else IwIcon(glyph, ui.statusInk(item, ui.blue), 17)
                }
                IwText(title, ink, if (type == "tools") 13 else 14, on, align = TextAlign.Center, numeric = week)
                if (type != "tools" && sub.isNotBlank() && sub != title) IwText(sub, ui.muted, 12, align = TextAlign.Center)
            }
        } else Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(7.dp),
            verticalAlignment = Alignment.CenterVertically) {
            if (glyph.isNotBlank()) {
                if (type == "tiles") IwTile(ui, glyph, tone, 32)
                else IwIcon(glyph, ui.front(tone), 18)
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                IwText(title, ink, 14, true)
                if (sub.isNotBlank() && sub != title) IwText(sub, ui.muted, 12)
                if (value.isNotBlank() && value != sub && value != title) IwText(value, ui.statusInk(item, ui.blue), 13)
            }
        }
    }
}
