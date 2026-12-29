package app.guanke.campus

import ui.feice.mochi.picker.MochiDate
import ui.feice.mochi.picker.MochiTime
import ui.feice.mochi.picker.MochiDatePicker
import ui.feice.mochi.picker.MochiTimePicker
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.text.Normalizer
import java.util.Locale
import org.json.JSONObject
import ui.feice.mochi.basic.MochiButtonStyle
import ui.feice.mochi.basic.MochiIconButton
import ui.feice.mochi.basic.MochiTextField
import ui.feice.mochi.effect.glass.MochiGlassSurface

/** Values stay attached to their original record, including after filtering. */
internal class PickerRequest(val panelKey: String, val field: JSONObject) {
    val title = field.optString("title").ifBlank { field.optString("caption").ifBlank { "请选择" } }
    data class Item(val index: Int, val json: JSONObject) {
        val label = json.optString("title").ifBlank { json.optString("value") }
        val key = searchKey(label)
        val selected = json.optBoolean("on")
    }
    val items = field.optJSONArray("choices")?.let { array ->
        (0 until array.length()).mapNotNull { index -> array.optJSONObject(index)?.let { Item(index, it) } }
    }.orEmpty()
    val hint = "搜索" + title.removePrefix("选择").removePrefix("查看").removePrefix("筛选").ifBlank { "选项" }
    val selected = items.indexOfFirst { it.selected }.coerceAtLeast(0)
}

private fun searchKey(text: String) = Normalizer.normalize(text, Normalizer.Form.NFKC)
    .lowercase(Locale.ROOT).filterNot { it.isWhitespace() || it in "-–—" }

@Composable internal fun CampusPicker(
    ui: NativeUI, request: PickerRequest, insets: PaddingValues, dismiss: () -> Unit, choose: (JSONObject) -> Unit
) {
    var query by remember { mutableStateOf("") }
    val source = request.items
    val results = remember(query, request) {
        val key = searchKey(query)
        if (key.isEmpty()) source else source.filter { key in it.key }
    }
    val state = rememberLazyListState(initialFirstVisibleItemIndex = (request.selected - 2).coerceAtLeast(0))
    LaunchedEffect(query) {
        if (results.isNotEmpty()) state.scrollToItem(if (query.isBlank()) (request.selected - 2).coerceAtLeast(0) else 0)
    }
    val ink = Color(ui.ink)
    val blue = Color(ui.blue)
    val scrim = if (ui.night()) Color(0x80020814) else Color(0x48102243)
    val base = if (ui.night()) Color(0xE51A2B40) else Color(0xEBF6F9FF)
    Box(Modifier.fillMaxSize().background(scrim).semantics { paneTitle = request.title }) {
        Box(Modifier.matchParentSize().clickable(
            interactionSource = remember { MutableInteractionSource() },
            indication = null, onClickLabel = "收起选项", onClick = dismiss
        ).clearAndSetSemantics {})
        BoxWithConstraints(Modifier.fillMaxSize().padding(insets)) {
            val center = maxWidth >= 600.dp || maxHeight < 400.dp
            val slim = maxHeight < 226.dp
            val searchable = source.size > 8
            val margin = if (slim) 3.dp else 10.dp
            val limit = (maxHeight - margin * 2).coerceAtLeast(48.dp)
            val cap = if (maxWidth >= 840.dp) 640.dp else 540.dp
            val edge = if (center) Alignment.Center else Alignment.BottomCenter
            MochiGlassSurface(modifier = Modifier.align(edge).padding(horizontal = 12.dp, vertical = margin)
                .widthIn(max = cap).fillMaxWidth().heightIn(max = limit), cornerRadius = 27.dp) {
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(27.dp))
                    .background(base).padding(horizontal = 12.dp, vertical = margin)) {
                    if (!slim || !searchable) Row(Modifier.fillMaxWidth().padding(start = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                        BasicText(request.title, Modifier.weight(1f).semantics { heading() },
                            style = TextStyle(color = ink, fontSize = 18.sp, lineHeight = 25.sp, fontWeight = FontWeight.SemiBold))
                        MochiIconButton(onClick = dismiss, size = 44.dp, style = MochiButtonStyle.Glass) {
                            Image(painterResource(R.drawable.gk_x), "关闭", Modifier.size(18.dp),
                                colorFilter = ColorFilter.tint(ink))
                        }
                    }
                    if (searchable) Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        // Keep one text field and the same focus node while the IME changes height.
                        MochiTextField(value = query, onValueChange = { query = it },
                            placeholder = request.hint,
                            modifier = Modifier.weight(1f).padding(vertical = if (slim) 0.dp else 6.dp))
                        if (slim) MochiIconButton(onClick = dismiss, size = 44.dp, style = MochiButtonStyle.Glass) {
                            Image(painterResource(R.drawable.gk_x), "关闭", Modifier.size(18.dp),
                                colorFilter = ColorFilter.tint(ink))
                        }
                    }
                    LazyColumn(Modifier.weight(1f, fill = false).fillMaxWidth(), state = state,
                        contentPadding = PaddingValues(vertical = 4.dp),
                        verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        if (results.isEmpty()) item {
                            BasicText("没有匹配的选项", Modifier.padding(18.dp),
                                style = TextStyle(color = Color(ui.muted), fontSize = 15.sp))
                        }
                        items(results, key = { it.index }) { option ->
                            val chosen = option.selected
                            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp))
                                .background(if (chosen) blue.copy(alpha = .12f) else Color.Transparent)
                                .selectable(chosen, role = Role.RadioButton, onClick = { choose(option.json) })
                                .heightIn(min = 52.dp).padding(horizontal = 14.dp, vertical = 11.dp),
                                verticalAlignment = Alignment.CenterVertically) {
                                BasicText(option.label, Modifier.weight(1f),
                                    style = TextStyle(color = if (chosen) blue else ink, fontSize = 16.sp,
                                        lineHeight = 23.sp, fontWeight = if (chosen) FontWeight.SemiBold else FontWeight.Normal))
                                if (chosen) Image(painterResource(R.drawable.gk_check), null,
                                    Modifier.padding(start = 10.dp).size(21.dp), colorFilter = ColorFilter.tint(blue))
                            }
                        }
                    }
                }
            }
        }
    }
}

/** Wheels keep a local draft. Dismissing or pressing back never edits a school form. */
@Composable internal fun ClockPicker(
    ui: NativeUI, request: PickerRequest, insets: PaddingValues, result: (String?) -> Unit
) {
    val field = request.field
    val time = field.optString("input") == "time"
    val now = remember { java.util.Calendar.getInstance() }
    val raw = field.optString("value")
    val low = remember(field) { campusDate(field.optString("min")) ?: MochiDate(1900, 1, 1) }
    val high = remember(field) { maxOf(low, campusDate(field.optString("max")) ?: MochiDate(2100, 12, 31)) }
    var selected by remember(field) {
        mutableStateOf((campusDate(raw) ?: MochiDate(now.get(java.util.Calendar.YEAR), now.get(java.util.Calendar.MONTH) + 1, now.get(java.util.Calendar.DAY_OF_MONTH))).coerceIn(low, high))
    }
    var clock by remember(field) {
        val h = raw.substringBefore(':').toIntOrNull()?.takeIf { it in 0..23 } ?: now.get(java.util.Calendar.HOUR_OF_DAY)
        val m = raw.substringAfter(':', "").take(2).toIntOrNull()?.takeIf { it in 0..59 } ?: now.get(java.util.Calendar.MINUTE)
        mutableStateOf(MochiTime(h, m))
    }
    CampusPrompt(ui, insets, request.title, { result(null) }) {
        if (time) MochiTimePicker(clock, { clock = it }, Modifier.fillMaxWidth(), is24Hour = true)
        else MochiDatePicker(selected, { selected = it }, Modifier.fillMaxWidth(), min = low, max = high)
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            IwAction(ui, "取消", "x", Modifier.weight(1f)) { result(null) }
            IwAction(ui, "确定", "check", Modifier.weight(1f), primary = true) {
                result(if (time) String.format(Locale.ROOT, "%02d:%02d", clock.hour, clock.minute)
                else String.format(Locale.ROOT, "%04d-%02d-%02d", selected.year, selected.month, selected.day))
            }
        }
    }
}

private fun campusDate(text: String): MochiDate? {
    val parts = text.split('-').mapNotNull { it.toIntOrNull() }
    if (parts.size != 3 || parts[0] !in 1..9999 || parts[1] !in 1..12 || parts[2] !in 1..31) return null
    return runCatching {
        val cal = java.util.GregorianCalendar(parts[0], parts[1] - 1, parts[2])
        cal.isLenient = false
        cal.timeInMillis
        MochiDate(parts[0], parts[1], parts[2])
    }.getOrNull()
}
