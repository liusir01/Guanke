package app.guanke.campus

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.*
import org.json.JSONArray
import org.json.JSONObject
import ui.feice.mochi.basic.MochiButton
import ui.feice.mochi.basic.MochiButtonDefaults
import ui.feice.mochi.basic.MochiButtonStyle
import ui.feice.mochi.basic.MochiSwitch
import ui.feice.mochi.basic.MochiSwitchDefaults

import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import ui.feice.mochi.basic.MochiSlider
import ui.feice.mochi.basic.MochiTextField
import kotlin.math.roundToInt
import kotlinx.coroutines.delay

/** Only retained while a specific editor sheet exists. Never save student
 * input to an Activity bundle, another account or a subsequent editing session. */
internal data class FieldDraft(val base: String, val text: String)
internal val LocalFieldDrafts = staticCompositionLocalOf<MutableMap<String, FieldDraft>?> { null }

/** Shared form controls consume typed values and return the original field id. */
internal object CampusControls {
    @Composable private fun Symbol(name: String, color: Color, side: Dp) {
        val context = LocalContext.current
        val id = remember(name) { Glyph.id(context, name) }
        Image(painterResource(id), null, Modifier.size(side), colorFilter = ColorFilter.tint(color))
    }

    @Composable private fun Tile(ui: NativeUI, icon: String, tone: Int) {
        Box(Modifier.size(32.dp).background(Color(ui.pale(tone)), RoundedCornerShape(10.dp)),
            contentAlignment = Alignment.Center) {
            Symbol(icon, Color(if (ui.night()) ui.front(tone)
                else NativeUI.mix(ui.tint(tone), 0xff071935.toInt(), .24f)), 18.dp)
        }
    }

    private fun records(rows: JSONArray) = (0 until rows.length()).mapNotNull { rows.optJSONObject(it) }

    @Composable fun Actions(ui: NativeUI, items: List<JSONObject>) {
        val scale = LocalDensity.current.fontScale
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items.chunked(2).forEach { pair ->
                val single = pair.size == 1
                Row(Modifier.widthIn(max = if (single) 300.dp else (438 * scale.coerceIn(1f, 1.35f)).dp)
                    .then(if (single) Modifier else Modifier.fillMaxWidth().height(IntrinsicSize.Max)),
                    horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.CenterHorizontally),
                    verticalAlignment = Alignment.CenterVertically) {
                    pair.forEach { item ->
                        val code = item.optString("action")
                        val label = item.optString("title")
                        val danger = item.optString("type") == "danger"
                        val glyph = when (code) {
                            "pinWidget" -> "plus"
                            "refreshWidget" -> "refresh-cw"
                            "shareSemester" -> "share-2"
                            "cancelDelete" -> "x"
                            "grid:reset" -> "rotate-ccw"
                            else -> item.optString("glyph").takeUnless {
                                it.isBlank() || it == "grid-2x2" || (danger && it == "x")
                            } ?: when { danger -> "calendar-minus-2"; code == "close" -> "x"; else -> "check" }
                        }
                        IwAction(ui, label, glyph, if (single) Modifier.widthIn(min = 118.dp)
                            else Modifier.weight(1f).fillMaxHeight(),
                            primary = item.optString("type") == "primary", danger = danger,
                            enabled = code.isNotBlank() && !item.optBoolean("disabled")) { ui.send(code) }
                    }
                }
            }
        }
    }

    @Composable private fun Choice(
        container: Color, modifier: Modifier, height: Dp, onClick: () -> Unit,
        content: @Composable RowScope.() -> Unit
    ) {
        val style = MochiButtonStyle.Glass
        MochiButton(onClick = onClick, modifier = modifier, style = style,
            minHeight = height, cornerRadius = 16.dp,
            colors = MochiButtonDefaults.colors(style).copy(container = container.copy(alpha = minOf(container.alpha, .48f))),
            behavior = MochiButtonDefaults.behavior(yieldToScroll = true).campusPress(),
            contentPadding = PaddingValues(0.dp), content = content)
    }

    @Composable fun WidgetLinks(ui: NativeUI) {
        val links = buildList {
            if (!NativeUI.xiaomiWidget()) add(Triple("widgetHome", "layout-grid", "回到桌面"))
            add(Triple("widgetLauncher", "monitor-smartphone", "默认桌面"))
            add(Triple("widgetApp", "badge-info", "应用信息"))
        }
        Row(Modifier.fillMaxWidth().padding(vertical = 5.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            links.forEach { (action, icon, title) ->
                Choice(Color(ui.card), Modifier.weight(1f), 71.dp, { ui.send(action) }) {
                    Column(Modifier.fillMaxWidth().heightIn(min = 71.dp)
                        .padding(horizontal = 2.dp, vertical = 7.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(5.dp, Alignment.CenterVertically)) {
                        Tile(ui, icon, when (action) { "widgetHome" -> 0; "widgetLauncher" -> 1; else -> 3 })
                        BasicText(title, style = TextStyle(color = Color(ui.ink), fontSize = 13.sp,
                            lineHeight = 19.sp, fontWeight = FontWeight.Medium, textAlign = TextAlign.Center))
                    }
                }
            }
        }
    }
    @Composable fun WidgetGuideLink(ui: NativeUI) {
        Row(Modifier.fillMaxWidth().heightIn(min = 48.dp).clip(RoundedCornerShape(14.dp))
            .iwTap("手动添加指引") { ui.manualWidgetGuide() }.padding(horizontal = 5.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(9.dp), verticalAlignment = Alignment.CenterVertically) {
            IwIcon("layout-grid", ui.blue, 18)
            IwText("手动添加指引", ui.blue, 15, true, Modifier.weight(1f))
            IwIcon("chevron-right", ui.muted, 17)
        }
    }
    @Composable fun Toggle(ui: NativeUI, row: JSONObject, setting: Boolean,
                          tone: Int = -1, change: (Boolean) -> Unit) {
            // The system navigation preference has no bridge echo. All other
            // rows are controlled, especially when permission can be refused.
            val device = if (row.optString("rowKey") == "device-immersive") {
                remember(ui) { mutableStateOf(ui.displayMode.previewImmersive()) }
            } else null
            val checked = device?.value ?: row.optBoolean("on")
            val update: (Boolean) -> Unit = { value ->
                if (checked != value) {
                    device?.value = value
                    change(value)
                }
            }
            val grouped = tone >= 0
            val ink = Color(ui.ink)
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(if (grouped) 8.dp else 18.dp))
                .background(if (setting && !grouped) Color(ui.card).copy(alpha = .5f) else Color.Transparent)
                .toggleable(checked, role = Role.Switch, onValueChange = update,
                    interactionSource = remember { MutableInteractionSource() }, indication = null)
                .heightIn(min = if (grouped) 58.dp else 52.dp)
                .padding(horizontal = if (setting) 14.dp else 8.dp, vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically) {
                val icon = row.optString("glyph", "check")
                if (grouped) Tile(ui, icon, tone) else Symbol(icon, Color(ui.blue), if (setting) 20.dp else 17.dp)
                BasicText(row.optString("title"),
                    Modifier.weight(1f).padding(start = if (grouped) 12.dp else 9.dp, end = 8.dp),
                    style = TextStyle(color = ink, fontSize = if (setting) 15.sp else 14.sp,
                        fontWeight = if (setting) FontWeight.Medium else FontWeight.Normal, lineHeight = 22.sp))
                // Allow a drag on the switch, but present a single accessible target.
                Box(Modifier.clearAndSetSemantics {}) {
                    MochiSwitch(checked, update, colors = MochiSwitchDefaults.colors(
                        checkedTrack = if (ui.night()) Color(0xFF3889EF) else Color(0xFF1C65D7)))
                }
            }
        }

    fun current(field: JSONObject): String {
        val options = field.optJSONArray("choices")
        if (options != null) for (i in 0 until options.length()) {
            val option = options.optJSONObject(i) ?: continue
            if (option.optBoolean("on")) return option.optString("title").ifEmpty { option.optString("value") }
        }
        return field.optString("value")
    }

    @Composable fun Selected(ui: NativeUI, field: JSONObject) {
            val label = current(field).ifBlank { field.optString("sub").ifBlank { "请选择" } }
            val caption = field.optString("title")
            Choice(Color(ui.fieldBg), Modifier.fillMaxWidth(), 48.dp, { ui.scene.choose(field) }) {
                Row(Modifier.fillMaxWidth()
                    .heightIn(min = 48.dp)
                    .padding(horizontal = if (field.optString("pair").isBlank()) 14.dp else 10.dp, vertical = 11.dp)
                    .clearAndSetSemantics {
                        contentDescription = listOf(caption, label).filter(String::isNotBlank).joinToString("，")
                    },
                    verticalAlignment = Alignment.CenterVertically) {
                    BasicText(label, Modifier.weight(1f).padding(end = 6.dp),
                        style = TextStyle(color = Color(ui.ink), fontSize = 15.sp, lineHeight = 22.sp))
                    Symbol("chevron-down", Color(ui.muted), 18.dp)
                }
            }
        }

    @Composable fun Filters(ui: NativeUI, fields: JSONArray) {
        val options = remember(fields) { records(fields) }
        // Let a semester name ask for its real width before distributing the spare
        // space. A wide value gets a line of its own, never a smaller text size.
        Layout(content = {
            options.forEach { field ->
                val label = field.optString("title")
                val caption = field.optString("caption").ifBlank { label }
                val value = current(field)
                val display = field.optString("display").ifBlank { value.ifBlank { "请选择" } }
                val active = field.optBoolean("applied")
                val tint = Color(if (active) ui.blue else ui.ink)
                Choice(if (active) tint.copy(alpha = .11f) else Color(ui.card), Modifier,
                    60.dp, { ui.scene.choose(field) }) {
                    Column(
                        Modifier.fillMaxWidth()
                            .heightIn(min = 60.dp).padding(horizontal = 9.dp, vertical = 8.dp)
                            .clearAndSetSemantics { contentDescription = "$label，$value"; selected = active },
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(3.dp, Alignment.CenterVertically)
                    ) {
                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp),
                            verticalAlignment = Alignment.CenterVertically) {
                            Symbol(field.optString("glyph", "list-filter"), Color(ui.muted), 14.dp)
                            BasicText(caption, style = TextStyle(color = Color(ui.muted), fontSize = 12.sp,
                                lineHeight = 17.sp, textAlign = TextAlign.Center))
                        }
                        BasicText(display, style = TextStyle(color = tint, fontWeight = FontWeight.SemiBold,
                            fontSize = 14.sp, lineHeight = 20.sp, textAlign = TextAlign.Center, fontFeatureSettings = "tnum"))
                    }
                }
            }
        }, modifier = Modifier.fillMaxWidth()) { children, constraints ->
            val gap = 7.dp.roundToPx()
            val minCell = 64.dp.roundToPx()
            val widths = IntArray(children.size) {
                children[it].maxIntrinsicWidth(Constraints.Infinity).coerceAtLeast(minCell)
            }
            val room = if (constraints.hasBoundedWidth) constraints.maxWidth
                else (widths.sum() + gap * (widths.size - 1)).coerceAtLeast(0)
            val left = IntArray(children.size)
            val top = IntArray(children.size)
            val slots = ArrayList<androidx.compose.ui.layout.Placeable>(children.size)
            var first = 0
            var y = 0
            while (first < children.size) {
                val end = FilterRow.end(widths, first, room, gap)
                val n = end - first
                val extra = room - gap * (n - 1) - (first until end).sumOf { widths[it] }
                var x = 0
                var height = 0
                for (i in first until end) {
                    val width = if (i + 1 == end) room - x else widths[i] + extra / n
                    val place = children[i].measure(Constraints.fixedWidth(width.coerceAtLeast(0)))
                    slots.add(place)
                    left[i] = x
                    top[i] = y
                    height = maxOf(height, place.height)
                    x += width + gap
                }
                y += height + if (end < children.size) gap else 0
                first = end
            }
            layout(room, constraints.constrainHeight(y)) {
                slots.forEachIndexed { index, item -> item.placeRelative(left[index], top[index]) }
            }
        }
    }

    @Composable fun Field(ui: NativeUI, row: JSONObject) {
        val title = row.optString("title")
        val kind = row.optString("input")
        val id = row.optInt("id")
        if (kind == "checkbox") {
            Toggle(ui, row, false) { ui.field(id, if (it) "1" else "0") }
            return
        }
        Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            if (title.isNotBlank() && kind != "search") {
                val glyph = when (row.optString("name")) {
                    "name" -> "pencil-line"
                    "kind" -> "shapes"
                    "day" -> "calendar-range"
                    "date" -> "calendar-days"
                    "first", "begin" -> "clock-3"
                    "last", "end" -> "alarm-clock-check"
                    "short" -> "notebook-tabs"
                    "teacher" -> "user-round"
                    "room" -> "map-pin"
                    "note" -> "notebook-text"
                    else -> row.optString("glyph", "pencil-line")
                }
                Row(Modifier.padding(horizontal = 5.dp), verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    IwIcon(glyph, ui.muted, 16)
                    IwText(title, ui.muted, 13, true)
                }
            }
            if (kind == "select" || kind == "date" || kind == "time") Selected(ui, row)
            else key(row.optString("name", id.toString()), kind) { Editor(ui, row, kind, id) }
        }
    }

    @Composable private fun Editor(ui: NativeUI, row: JSONObject, kind: String, id: Int) {
        val incoming = row.optString("value")
        val drafts = LocalFieldDrafts.current
        val draftKey = kind + ":" + row.optString("name", id.toString())
        val restored = remember(drafts, draftKey) { drafts?.get(draftKey)?.takeIf { it.base == incoming }?.text }
        var value by remember { mutableStateOf(restored ?: incoming) }
        var focused by remember { mutableStateOf(false) }
        // A filter may return an earlier query while the IME is composing the next one.
        // Keep the input node and selection until the bridge acknowledges the last edit.
        var pending by remember { mutableStateOf(restored) }
        LaunchedEffect(incoming) {
            if (pending == incoming || pending == null || !focused && drafts?.get(draftKey)?.base != incoming) {
                drafts?.remove(draftKey)
                value = incoming
                pending = null
            }
        }
        val limit = row.optInt("limit", 6000).coerceIn(1, 1_000_000)
        val name = row.optString("title")
        val lookup = kind == "search" && row.optString("action") == "studyLookup"
        val multi = kind == "textarea"
        val manager = LocalFocusManager.current
        fun submit() { manager.clearFocus(); if (lookup) ui.send("studyLookup") }
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            MochiTextField(value, { raw ->
                val text = CampusBounds.limit(raw, limit)
                if (text != value) {
                    value = text
                    drafts?.set(draftKey, FieldDraft(incoming, text))
                    pending = text
                    ui.field(id, text)
                }
            }, Modifier.weight(1f).semantics { if (name.isNotEmpty()) contentDescription = name },
                placeholder = row.optString("sub"), singleLine = !multi, maxLines = if (multi) 7 else 1,
                textStyle = TextStyle(fontSize = 15.sp, lineHeight = 22.sp, color = Color(ui.ink)),
                onFocusChange = { focused = it },
                keyboardOptions = KeyboardOptions(
                    keyboardType = when {
                        kind != "number" -> KeyboardType.Text
                        row.optBoolean("decimal") -> KeyboardType.Decimal
                        else -> KeyboardType.Number
                    },
                    imeAction = if (lookup) ImeAction.Search else if (multi) ImeAction.Default else ImeAction.Done
                ), keyboardActions = KeyboardActions(onSearch = { submit() }, onDone = { manager.clearFocus() }),
                leading = if (kind == "search" && !lookup) ({ IwIcon("search", ui.muted, 18) }) else null)
            if (lookup) IwAction(ui, row.optString("actionLabel", "查询"), "search",
                Modifier.widthIn(max = 128.dp).semantics { contentDescription = "查询学校课程" }, primary = true) { submit() }
        }
    }

    @Composable fun Slider(ui: NativeUI, row: JSONObject) {
        val low = row.optInt("min")
        val high = row.optInt("max").coerceAtLeast(low + 1)
        val original = row.optInt("value").coerceIn(low, high)
        val action = row.optString("action")
        // A late reply from the previous drag must not overwrite this gesture.
        var drag by remember(action) { mutableStateOf<Int?>(null) }
        var pending by remember(action) { mutableStateOf<Int?>(null) }
        val live = drag ?: pending ?: original
        LaunchedEffect(action, pending, original) {
            if (pending != null) {
                if (pending != original) delay(900) // Restore the model if saving failed.
                pending = null
            }
        }
        val title = row.optString("title")
        Column(Modifier.fillMaxWidth().padding(horizontal = 6.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                IwIcon(row.optString("glyph", "settings-2"), ui.muted, 17)
                IwText(title, ui.ink, 15, true, Modifier.weight(1f))
                IwText(live.toString(), ui.blue, 15, true, numeric = true)
            }
            MochiSlider(live.toFloat(), { drag = it.roundToInt().coerceIn(low, high) },
                Modifier.fillMaxWidth().heightIn(min = 44.dp).semantics { contentDescription = title },
                valueRange = low.toFloat()..high.toFloat(), steps = high - low - 1,
                onValueChangeFinished = {
                    drag?.let { value ->
                        pending = value
                        drag = null
                        ui.send(action + value)
                    }
                })
        }
    }
}
