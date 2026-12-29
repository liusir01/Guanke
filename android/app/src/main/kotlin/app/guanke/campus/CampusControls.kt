package app.guanke.campus

import android.view.View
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
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.*
import org.json.JSONArray
import org.json.JSONObject
import ui.feice.mochi.anim.LocalMochiReduceMotion
import ui.feice.mochi.basic.MochiButton
import ui.feice.mochi.basic.MochiButtonDefaults
import ui.feice.mochi.basic.MochiButtonStyle
import ui.feice.mochi.basic.MochiSwitch
import ui.feice.mochi.basic.MochiSwitchDefaults
import ui.feice.mochi.ios.MochiIosTheme

/** An entire action or filter group shares a composition. The records are the
 * same ones as the native binding; use their original keys, never the caption. */
internal object CampusControls {
    private fun surface(ui: NativeUI, content: @Composable (View) -> Unit): View =
        ComposeView(ui.context).apply {
            val anchor = this
            setContent {
                MochiIosTheme(isDark = ui.night(), pureBlackDark = false) {
                    CompositionLocalProvider(LocalMochiReduceMotion provides !ui.motion()) {
                        content(anchor)
                    }
                }
            }
        }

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

    @JvmStatic fun actions(ui: NativeUI, rows: JSONArray): View = surface(ui) {
        val groups = remember { records(rows).chunked(2) }
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(8.dp)) {
            groups.forEach { pair ->
                val single = pair.size == 1
                Row(Modifier.widthIn(max = if (single) 292.dp else 428.dp)
                    .then(if (single) Modifier else Modifier.fillMaxWidth().height(IntrinsicSize.Max)),
                    horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.CenterHorizontally),
                    verticalAlignment = Alignment.CenterVertically) {
                    pair.forEach { item ->
                        val code = item.optString("action")
                        val label = item.optString("title")
                        val danger = item.optString("type") == "danger"
                        val primary = item.optString("type") == "primary"
                        val glyph = when (code) {
                            "pinWidget" -> "plus"
                            "refreshWidget" -> "refresh-cw"
                            "shareSemester" -> "share-2"
                            "cancelDelete" -> "x"
                            else -> item.optString("glyph").takeUnless {
                                it.isEmpty() || it == "grid-2x2" || (danger && it == "x")
                            } ?: when { danger -> "calendar-minus-2"; primary -> "check"; else -> "x" }
                        }
                        val style = if (primary) MochiButtonStyle.ProminentGlass else MochiButtonStyle.Glass
                        val tint = when {
                            primary -> Color.White
                            danger -> if (ui.night()) Color(0xFFFFB5B2) else Color(0xFFA61D36)
                            else -> Color(ui.blue)
                        }
                        val surface = when {
                            primary -> if (ui.night()) Color(0xFF235DBB) else Color(0xFF195AC6)
                            danger -> tint.copy(alpha = .09f)
                            else -> tint.copy(alpha = .095f)
                        }
                        val slot = if (single) Modifier.widthIn(min = 118.dp)
                            else Modifier.weight(1f).fillMaxHeight()
                        MochiButton(onClick = { ui.send(code) }, modifier = slot,
                            enabled = code.isNotBlank() && !item.optBoolean("disabled"),
                            style = style, minHeight = 48.dp, cornerRadius = 24.dp,
                            behavior = MochiButtonDefaults.behavior(yieldToScroll = true),
                            colors = MochiButtonDefaults.colors(style).copy(container = surface, content = tint),
                            contentPadding = PaddingValues(horizontal = if (single) 19.dp else 9.dp, vertical = 10.dp)) {
                            Symbol(glyph, tint, 18.dp)
                            Spacer(Modifier.width(6.dp))
                            BasicText(label, Modifier.weight(1f, fill = false),
                                style = TextStyle(color = tint, fontSize = 14.sp, lineHeight = 20.sp,
                                    fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center))
                        }
                    }
                }
            }
        }
    }


    /** Moving lists share a single composition. Mochi's control glass uses
     * its own base colour, rather than blurring the list into itself. */
    @Composable private fun Choice(
        container: Color, modifier: Modifier, height: Dp, onClick: () -> Unit,
        content: @Composable RowScope.() -> Unit
    ) {
        val style = MochiButtonStyle.Glass
        MochiButton(onClick = onClick, modifier = modifier, style = style,
            minHeight = height, cornerRadius = 16.dp,
            colors = MochiButtonDefaults.colors(style).copy(container = container),
            behavior = MochiButtonDefaults.behavior(yieldToScroll = true),
            contentPadding = PaddingValues(0.dp), content = content)
    }

    @JvmStatic fun widgetLinks(ui: NativeUI): View = surface(ui) {
        val links = listOf(
            Triple("widgetHome", "layout-grid", "回到桌面"),
            Triple("widgetLauncher", "monitor-smartphone", "默认桌面"),
            Triple("widgetApp", "badge-info", "应用信息")
        )
        Row(Modifier.fillMaxWidth().padding(vertical = 5.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            links.forEachIndexed { i, (action, icon, title) ->
                Choice(Color(ui.card), Modifier.weight(1f), 71.dp, { ui.send(action) }) {
                    Column(Modifier.fillMaxWidth().heightIn(min = 71.dp)
                        .padding(horizontal = 2.dp, vertical = 7.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(5.dp, Alignment.CenterVertically)) {
                        Tile(ui, icon, when (i) { 0 -> 0; 1 -> 1; else -> 3 })
                        BasicText(title, style = TextStyle(color = Color(ui.ink), fontSize = 13.sp,
                            lineHeight = 19.sp, fontWeight = FontWeight.Medium, textAlign = TextAlign.Center))
                    }
                }
            }
        }
    }

    fun interface Change { fun apply(checked: Boolean) }

    @JvmStatic fun toggle(ui: NativeUI, row: JSONObject, setting: Boolean, tone: Int, change: Change): View =
        surface(ui) {
            var checked by remember { mutableStateOf(row.optBoolean("on")) }
            val update: (Boolean) -> Unit = { value ->
                if (checked != value) {
                    checked = value
                    change.apply(value)
                }
            }
            val grouped = tone >= 0
            val ink = Color(ui.ink)
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(if (grouped) 8.dp else 18.dp))
                .background(if (setting && !grouped) Color(ui.card) else Color.Transparent)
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

    @JvmStatic fun current(field: JSONObject): String {
        val options = field.optJSONArray("choices")
        if (options != null) for (i in 0 until options.length()) {
            val option = options.optJSONObject(i) ?: continue
            if (option.optBoolean("on")) return option.optString("title").ifEmpty { option.optString("value") }
        }
        return field.optString("value")
    }

    @JvmStatic fun selected(ui: NativeUI, field: JSONObject, listener: View.OnClickListener): View =
        surface(ui) { anchor ->
            val label = current(field).ifBlank { field.optString("sub").ifBlank { "请选择" } }
            val caption = field.optString("title")
            Choice(Color(ui.fieldBg), Modifier.fillMaxWidth(), 48.dp, { listener.onClick(anchor) }) {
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

    @JvmStatic fun filters(ui: NativeUI, fields: JSONArray): View = surface(ui) { anchor ->
        val options = remember { records(fields) }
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
                    60.dp, { ui.scene.choose(anchor, field) }) {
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
}
