package app.guanke.campus

import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.AlignmentLine
import androidx.compose.ui.layout.FirstBaseline
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONArray
import org.json.JSONObject
import ui.feice.mochi.basic.MochiButton
import ui.feice.mochi.basic.MochiButtonDefaults
import ui.feice.mochi.basic.MochiButtonStyle

/** Text and identifiers are already sanitized by the school bridge. Do not
 * derive actions from displayed captions or synthesize missing marks. */
internal fun JSONObject.serviceText(key: String): String = if (isNull(key)) "" else optString(key)
internal fun JSONObject.serviceEntries(): List<JSONObject> {
    val rows = optJSONArray("choices") ?: return emptyList()
    return List(rows.length()) { rows.optJSONObject(it) }.filterNotNull()
}

internal fun serviceLabel(vararg parts: String) = parts.filter(String::isNotBlank).joinToString("，")

/** Use a light tint on actionable content. Plain text inherits the sheet. */
@Composable
internal fun ServiceButton(
    ui: NativeUI, item: JSONObject, modifier: Modifier = Modifier,
    isSelected: Boolean = false, label: String = "", padding: PaddingValues = PaddingValues(12.dp),
    content: @Composable () -> Unit
) {
    val action = item.serviceText("action")
    if (action.isBlank()) {
        Box(modifier.padding(horizontal = 4.dp, vertical = 6.dp)) { content() }
        return
    }
    val style = MochiButtonStyle.Glass
    val tint = if (isSelected) Color(ui.blue).copy(alpha = if (ui.night()) .23f else .12f)
        else Color(ui.card).copy(alpha = if (ui.night()) .54f else .44f)
    val state = Modifier.semantics {
        if (item.has("on")) selected = isSelected
        if (item.has("open")) stateDescription = if (item.optBoolean("open")) "已展开" else "已收起"
    }
    MochiButton(
        onClick = { ui.send(action) }, enabled = !item.optBoolean("disabled"),
        modifier = modifier.then(state), style = style, minHeight = 48.dp, cornerRadius = 17.dp,
        behavior = MochiButtonDefaults.behavior(yieldToScroll = true).campusPress(),
        colors = MochiButtonDefaults.colors(style).copy(container = tint), contentPadding = padding
    ) {
        val description = if (label.isEmpty()) Modifier else Modifier.clearAndSetSemantics { contentDescription = label }
        Box(Modifier.weight(1f).then(description), contentAlignment = Alignment.Center) { content() }
    }
}

@Composable
internal fun ServiceCell(ui: NativeUI, item: JSONObject) {
    val type = item.serviceText("type")
    when {
        item.optBoolean("credit") || item.optBoolean("course") -> ServiceCredit(ui, item)
        type == "heading" -> Row(
            Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 5.dp)
                .semantics(mergeDescendants = true) { heading() },
            horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically
        ) {
            IwIcon(item.serviceText("glyph").ifBlank { "bookmark" }, ui.blue, 18)
            IwText(item.serviceText("title"), ui.ink, 16, true, Modifier.weight(1f))
        }
        type == "loading" -> ServiceLoading(ui, item.serviceText("title"))
        type == "classHero" -> ServiceClass(ui, item)
        type == "facts" -> ServiceFacts(ui, item, null)
        type == "stats" && item.serviceText("rowKey") == "analysis-summary" -> DashboardSummary(ui, item, null)
        type == "stats" && item.serviceText("rowKey") == "credit-overview" -> ServiceCreditOverview(ui, item)
        type == "stats" -> ServiceStats(ui, item)
        type == "meter" -> ServiceMeter(ui, item)
        (type == "note" || type == "warning") && item.serviceText("action").isBlank() -> ServiceNote(ui, item)
        type == "grade" -> ServiceGradePair(ui, listOf(item))
        type in serviceChoiceKinds -> ServiceChoices(ui, item)
        // Includes regular items, records, awards, teaching weeks, score
        // components, inline actions, syllabus links and disclosures.
        else -> ServiceEntry(ui, item)
    }
}

@Composable
internal fun ServiceConflictSlots(ui: NativeUI, slots: List<JSONObject>) {
    Column(Modifier.fillMaxWidth()) {
        slots.forEachIndexed { index, slot ->
            if (index > 0) Spacer(Modifier.fillMaxWidth().height(.5.dp).background(Color(ui.ink).copy(alpha = .14f)))
            val tone = slot.optInt("tone")
            val style = slot.optJSONObject("style")
            val color = if (style != null && style.optString("palette") == "custom")
                GridTheme.custom(ui, style, tone) else ui.tint(tone)
            val title = slot.serviceText("title")
            val action = slot.serviceText("action")
            val meta = slot.serviceText("meta")
            val target = if (action.isBlank()) Modifier else Modifier.iwTap("查看详情") { ui.send(action) }
            Row(Modifier.fillMaxWidth().then(target).heightIn(min = 48.dp)
                .padding(horizontal = 5.dp, vertical = 12.dp).height(IntrinsicSize.Min),
                horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    IwText(slot.serviceText("begin"), ui.ink, 14, true, numeric = true)
                    IwText(slot.serviceText("end"), ui.muted, 14, numeric = true)
                }
                Spacer(Modifier.width(2.dp).fillMaxHeight().background(Color(color)))
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    IwText(title, ui.ink, 16, true)
                    if (meta.isNotBlank()) IwText(meta, ui.muted, 14)
                }
            }
        }
    }
}

@Composable
private fun ServiceNote(ui: NativeUI, item: JSONObject) {
    val title = item.serviceText("title")
    val sub = item.serviceText("sub")
    if (title.isBlank() && sub.isBlank()) return
    val warning = item.serviceText("type") == "warning"
    val body = sub.ifBlank { title }
    val long = body.length >= 44 || '\n' in body
    val accent = ui.statusInk(item, if (warning) ui.front(2) else ui.blue)
    Row(Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 6.dp)
        .semantics { if (warning) liveRegion = LiveRegionMode.Polite },
        horizontalArrangement = Arrangement.spacedBy(9.dp)) {
        if (!long || warning) IwIcon(item.serviceText("glyph").ifBlank { if (warning) "badge-info" else "info" }, accent, 18)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
            if (title.isNotBlank() && sub.isNotBlank()) {
                IwText(title, if (warning) accent else ui.ink, 15, true, Modifier.semantics { heading() })
            }
            SelectionContainer {
                IwText(body, when { warning -> accent; long -> ui.ink; else -> ui.muted }, 14)
            }
        }
    }
}

@Composable
private fun ServiceLoading(ui: NativeUI, title: String) {
    val turn = if (ui.motion()) {
        rememberInfiniteTransition(label = "query").animateFloat(0f, 360f,
            infiniteRepeatable(tween(950, easing = LinearEasing)), label = "query-progress")
    } else null
    Row(Modifier.fillMaxWidth().padding(10.dp).semantics(mergeDescendants = true) {
        progressBarRangeInfo = ProgressBarRangeInfo.Indeterminate
        liveRegion = LiveRegionMode.Polite
    }, horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
        Canvas(Modifier.size(21.dp).padding(2.dp)) {
            drawArc(Color(ui.blue), turn?.value ?: -90f, 255f, false, style = Stroke(2.dp.toPx(), cap = StrokeCap.Round))
        }
        IwText(title, ui.blue, 14, modifier = Modifier.weight(1f))
    }
}

@Composable
private fun ServiceMeter(ui: NativeUI, item: JSONObject, tone: Int = item.optInt("tone"), thickness: Int = 6) {
    val fraction = item.optDouble("progress", -1.0)
    if (!fraction.isFinite() || fraction < 0) return
    val ratio = fraction.coerceAtMost(1.0).toFloat()
    Box(Modifier.fillMaxWidth().height(thickness.dp).semantics {
        progressBarRangeInfo = ProgressBarRangeInfo(ratio, 0f..1f)
    }.background(Color(ui.muted).copy(alpha = .14f), RoundedCornerShape(3.dp))) {
        if (ratio > 0f) Box(Modifier.fillMaxWidth(ratio).fillMaxHeight()
            .background(Color(ui.tint(tone)), RoundedCornerShape(3.dp)))
    }
}

@Composable
private fun ServiceClass(ui: NativeUI, item: JSONObject) {
    // Share the timetable palette and contrast rules. A detail always uses the
    // course's own colour, even if the original tile was dimmed as past.
    val tone = item.optInt("tone")
    val style = item.optJSONObject("style") ?: JSONObject()
    val ink = GridTheme.ink(ui, style, tone, false)
    val base = GridTheme.baseColor(ui, style, tone, false, false)
    val date = item.serviceText("sub")
    val kind = item.serviceText("value")
    Column(Modifier.fillMaxWidth().background(Color(base), RoundedCornerShape(19.dp)).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(7.dp)) {
        DashPair(date, kind, 14, 14,
            first = { IwText(date, ink, 14) },
            second = { IwText(kind, ink, 14, true) })
        IwText(item.serviceText("title"), ink, 25, true, numeric = true)
        val period = item.serviceText("period")
        val place = item.serviceText("place")
        DashPair(period, place, 15, 15, extra = 25.dp, spread = false,
            first = { IwText(period, ink, 15, numeric = true) },
            second = {
                Row(verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    IwIcon("map-pin", ink, 18)
                    SelectionContainer { IwText(place, ink, 15, true) }
                }
            })
    }
}

internal fun serviceComparisonMatch(item: JSONObject, edits: JSONArray): Boolean {
    val fields = item.optJSONArray("choices")
    return edits.length() in 1..3 && fields != null &&
        ServiceRowRules.validEdits(fields.length(), List(edits.length()) { index ->
            if (fields.optJSONObject(index) == null) "" else edits.optJSONObject(index)?.serviceText("action").orEmpty()
        })
}

@Composable
internal fun ServiceComparison(ui: NativeUI, item: JSONObject, edits: JSONArray) {
    // Reject positional joins on a changed or incomplete edit list. Keep
    // any unmatched commands accessible in their original order.
    if (serviceComparisonMatch(item, edits)) ServiceFacts(ui, item, edits)
    else {
        ServiceFacts(ui, item, null)
        ServiceChoices(ui, JSONObject().put("type", "strip").put("choices", edits))
    }
}

@Composable
private fun ServiceFacts(ui: NativeUI, item: JSONObject, edits: JSONArray?) {
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val stacked = maxWidth.value < 292f * LocalDensity.current.fontScale
        Column(verticalArrangement = Arrangement.spacedBy(if (edits == null) 1.dp else 7.dp)) {
            item.serviceEntries().forEachIndexed { index, entry ->
                val edit = edits?.optJSONObject(index)
                val value = entry.serviceText("value")
                val title = entry.serviceText("title")
                val text: @Composable () -> Unit = {
                    if (stacked) Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        IwText(title, ui.muted, 13)
                        IwText(value, ui.ink, 15)
                    } else Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        IwText(title, ui.muted, 14, modifier = Modifier.weight(1f))
                        IwText(value, ui.ink, 15, modifier = Modifier.weight(2.1f))
                    }
                }
                if (edit == null) {
                    if (index != 0) Spacer(Modifier.fillMaxWidth().height(1.dp).background(Color(ui.muted).copy(alpha = .12f)))
                    SelectionContainer(Modifier.fillMaxWidth().padding(horizontal = 5.dp, vertical = 10.dp)) { text() }
                } else ServiceButton(ui, edit, Modifier.fillMaxWidth(), label = serviceLabel(edit.serviceText("title"), value)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.weight(1f)) { text() }
                        IwIcon("chevron-down", ui.blue, 17)
                    }
                }
            }
        }
    }
}

@Composable
internal fun ServiceStats(ui: NativeUI, item: JSONObject) {
    val entries = item.serviceEntries()
    if (entries.isEmpty()) return
    val lead = item.optBoolean("emphasis")
    val credit = item.optBoolean("credit")
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val pixels = constraints.maxWidth
        val units = maxWidth.value / LocalDensity.current.fontScale.coerceAtLeast(1f)
        val columns = minOf(entries.size, when {
            units < 196f -> 1
            entries.size == 4 && units < 365f -> 2
            units < 272f -> 2
            entries.size == 6 || units < 365f -> 3
            else -> 4
        })
        Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            val title = item.serviceText("title")
            val sub = item.serviceText("sub")
            if (!credit && title.isNotBlank()) IwText(title, ui.ink, 16, true)
            if (!credit && sub.isNotBlank()) IwText(sub, ui.muted, 13)
            if (entries.size == 3) ServiceStatsTriple(ui, entries, lead, pixels)
            else entries.chunked(columns).forEachIndexed { row, fields ->
                ServiceStatsBand(ui, fields, columns, lead, row == 0)
            }
        }
    }
}

private fun statSize(lead: Boolean) = if (lead) 21 else 18

@Composable
private fun ServiceStatsTriple(ui: NativeUI, fields: List<JSONObject>, lead: Boolean, width: Int) {
    val density = LocalDensity.current
    val measurer = rememberTextMeasurer()
    val valueStyle = TextStyle(fontSize = statSize(lead).sp, fontWeight = FontWeight.SemiBold,
        fontFeatureSettings = "tnum")
    val captionStyle = TextStyle(fontSize = 12.sp)
    fun measured(label: String, style: TextStyle) =
        measurer.measure(label, style, softWrap = false).size.width
    val spacing = with(density) { 5.dp.roundToPx() }
    val padding = with(density) { 4.dp.roundToPx() }
    val smallest = with(density) { 48.dp.roundToPx() }
    val minimum = IntArray(fields.size) { index ->
        maxOf(smallest, padding + measured(fields[index].serviceText("value"), valueStyle))
    }
    val ideal = IntArray(fields.size) { index ->
        maxOf(minimum[index], padding + measured(fields[index].serviceText("title"), captionStyle))
    }
    val widths = ServiceRowRules.statWidths(width - spacing * (fields.size - 1), minimum, ideal)
    if (widths.isNotEmpty()) {
        ServiceStatsBand(ui, fields, fields.size, lead, true, widths)
        return
    }
    // If the numbers themselves need more room, align a single value
    // column across all three rows. Keep font sizes and the full labels.
    val valueWidth = with(density) { minOf(minimum.maxOrNull() ?: smallest, width * 3 / 5).toDp() }
    fields.forEachIndexed { index, field ->
        val label = field.serviceText("title")
        val value = field.serviceText("value")
        val accent = ui.statusInk(field, if (index == 0 && lead) ui.blue else ui.ink)
        ServiceButton(ui, field, Modifier.fillMaxWidth(), label = serviceLabel(label, value),
            padding = PaddingValues(horizontal = 4.dp, vertical = 6.dp)) {
            Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {},
                horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                IwText(label, ui.statusInk(field, ui.muted), 12, modifier = Modifier.weight(1f).alignByBaseline())
                IwText(value, accent, statSize(lead), true, Modifier.width(valueWidth).alignByBaseline(),
                    align = TextAlign.End, numeric = true)
            }
        }
    }
}

/** Values share a baseline and labels share a second one. A wrapped value
 * moves every label down together. Each hit area and spoken label still
 * spans its own column, including actionless credit and grade summaries. */
@Composable
internal fun ServiceStatsBand(ui: NativeUI, fields: List<JSONObject>, columns: Int, lead: Boolean, first: Boolean,
                              widths: IntArray? = null) {
    if (fields.isEmpty()) return
    val count = maxOf(columns, fields.size)
    val size = statSize(lead)
    Layout(modifier = Modifier.fillMaxWidth(), content = {
        fields.forEachIndexed { index, field ->
            val label = field.serviceText("title")
            val value = field.serviceText("value")
            val accent = ui.statusInk(field, if (first && index == 0 && lead) ui.blue else ui.ink)
            val spoken = serviceLabel(label, value)
            Box(Modifier.fillMaxSize()) {
                if (field.serviceText("action").isEmpty()) {
                    Box(Modifier.fillMaxSize().semantics { contentDescription = spoken })
                } else ServiceButton(ui, field, Modifier.fillMaxSize(), label = spoken, padding = PaddingValues(0.dp)) {
                    Spacer(Modifier.fillMaxSize())
                }
            }
            val visual = Modifier.fillMaxWidth().clearAndSetSemantics {}
            IwText(value, accent, size, true, visual, align = TextAlign.Center, numeric = true)
            IwText(label, ui.statusInk(field, ui.muted), 12, modifier = visual, align = TextAlign.Center)
        }
    }) { children, constraints ->
        val gap = 5.dp.roundToPx()
        val room = constraints.maxWidth - (count - 1) * gap
        val cells = widths?.takeIf { it.size == count && it.sum() == room }
            ?: IntArray(count) { (room / count).coerceAtLeast(1) }
        val bands = Array(2) { ServiceRowRules.Band() }
        val baselines = Array(fields.size) { IntArray(2) }
        val texts = fields.indices.map { i ->
            val limit = Constraints(maxWidth = (cells[i] - 4.dp.roundToPx()).coerceAtLeast(1))
            List(2) { band ->
                val text = children[i * 3 + 1 + band].measure(limit)
                val baseline = text[FirstBaseline].takeUnless { it == AlignmentLine.Unspecified } ?: 0
                baselines[i][band] = baseline
                bands[band].include(text.height, baseline)
                text
            }
        }
        val inset = 6.dp.roundToPx()
        val valuesEnd = bands[0].place(inset, 0)
        val labelsEnd = bands[1].place(valuesEnd, 3.dp.roundToPx())
        val height = maxOf(labelsEnd + inset, 48.dp.roundToPx(), constraints.minHeight).coerceAtMost(constraints.maxHeight)
        val surfaces = fields.indices.map { children[it * 3].measure(Constraints.fixed(cells[it], height)) }
        layout(constraints.maxWidth, height) {
            var x = 0
            fields.indices.forEach { i ->
                val width = cells[i]
                surfaces[i].placeRelative(x, 0)
                texts[i].forEachIndexed { band, text ->
                    text.placeRelative(x + (width - text.width) / 2, bands[band].baseline - baselines[i][band])
                }
                x += width + gap
            }
        }
    }
}

@Composable
private fun ServiceCreditOverview(ui: NativeUI, item: JSONObject) {
    val fields = item.serviceEntries()
    // A search may return group and match counts instead of the school total.
    // These must never appear as a fraction of the credits required.
    val values = fields.associate { it.serviceText("title") to it.serviceText("value") }
    val need = values["要求"]
    val got = values["已修"]
    Column(Modifier.fillMaxWidth().background(Color(ui.blue).copy(alpha = if (ui.night()) .09f else .055f),
        RoundedCornerShape(18.dp)).padding(horizontal = 15.dp, vertical = 13.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)) {
        if (need == null || got == null || fields.size != 4) {
            ServiceStats(ui, item)
        } else {
            val amount = "$got / $need"
            DashPair("已修 / 要求学分", amount, 14, 23,
                first = { IwText("已修 / 要求学分", ui.muted, 14, true) },
                second = { IwText(amount, ui.ink, 23, true, numeric = true) })
            val target = need.toDoubleOrNull()
            val earned = got.toDoubleOrNull()
            if (target != null && target > 0 && earned != null) DashProgress(earned / target, ui.tint(1))
            CreditBalance(ui, values["正修读"] ?: values["修读中"].orEmpty(), values["未修"].orEmpty(), 14)
        }
    }
}

@Composable
private fun CreditBalance(ui: NativeUI, taking: String, left: String, size: Int) {
    val active = if (taking.isBlank()) "" else "修读中  $taking"
    val remaining = if (left.isBlank()) "" else "未修  $left"
    if (active.isBlank() && remaining.isBlank()) return
    DashPair(active, remaining, size, size,
        first = { IwText(active, ui.blue, size, numeric = true) },
        second = { IwText(remaining, ui.front(2), size, numeric = true) })
}

@Composable
private fun ServiceCredit(ui: NativeUI, item: JSONObject) {
    val title = item.serviceText("title")
    val state = item.serviceText("value")
    val sub = item.serviceText("sub")
    val accent = ui.statusInk(item, ui.muted)
    if (item.optBoolean("course")) {
        // Keep disclosed courses subordinate to their parent, without a
        // button surface or any action that could toggle the group again.
        Column(Modifier.fillMaxWidth().padding(start = 18.dp, end = 5.dp, top = 3.dp, bottom = 3.dp)
            .semantics(mergeDescendants = true) {}, verticalArrangement = Arrangement.spacedBy(3.dp)) {
            DashPair(title, state, 15, 13,
                first = { IwText(title, ui.ink, 15, true) },
                second = { IwText(state, accent, 13, true) })
            if (sub.isNotBlank()) IwText(sub, ui.muted, 13)
        }
        return
    }
    val action = item.serviceText("action")
    val open = item.optBoolean("open")
    val active = action.isNotBlank() && !item.optBoolean("disabled")
    val target = if (!active) Modifier else Modifier.iwTap(if (open) "收起课程明细" else "展开课程明细") {
        ui.send(action)
    }.semantics { stateDescription = if (open) "已展开" else "已收起" }
    val fields = item.serviceEntries()
    fun read(key: String, signal: Int) = item.serviceText(key).ifBlank {
        fields.firstOrNull { it.optInt("signal", -1) == signal }?.serviceText("value").orEmpty()
    }
    val got = read("got", 1)
    val need = item.serviceText("need")
    val taking = read("taking", 0)
    val left = read("left", 2)
    val amount = when {
        got.isNotBlank() && need.isNotBlank() -> "$got / $need"
        got.isNotBlank() -> "已修 $got"
        need.isNotBlank() -> "要求 $need"
        else -> ""
    }
    // Without summary fields a standalone detail group can still expand.
    val count = item.serviceText("count")
    val meta = when {
        need.isBlank() -> sub
        count.isBlank() -> ""
        sub.contains("匹配课程") -> "$count 门匹配课程"
        else -> "$count 门课程"
    }
    // A positive in-progress amount already carries this exact label.
    // Keep warnings and all other school statuses, including zero-credit ones.
    val status = if (state == "修读中" && (taking.toDoubleOrNull() ?: 0.0) > 0) "" else state
    Column(Modifier.fillMaxWidth().then(target).heightIn(min = 48.dp)
        .padding(horizontal = 5.dp, vertical = 5.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
        DashRule(ui)
        Row(Modifier.fillMaxWidth().padding(top = 5.dp), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Box(Modifier.weight(1f)) {
                DashPair(title, amount, 16, 16,
                    first = { IwText(title, ui.ink, 16, true) },
                    second = { IwText(amount, ui.ink, 16, true, numeric = true) })
            }
            if (active) IwIcon(if (open) "chevron-up" else "chevron-down", ui.blue, 16)
        }
        if (meta.isNotBlank() || status.isNotBlank()) DashPair(meta, status, 13, 13,
            first = { IwText(meta, ui.muted, 13) },
            second = { IwText(status, accent, 13) })
        ServiceMeter(ui, item, 1, 4)
        CreditBalance(ui, taking, left, 13)
    }
}

@Composable
private fun ServiceEntry(ui: NativeUI, item: JSONObject) {
    val type = item.serviceText("type")
    val title = item.serviceText("title")
    val sub = item.serviceText("sub")
    val action = item.serviceText("action")
    val edit = item.serviceText("editAction")
    val expanded = action.startsWith("nativeExpand:")
    val metric = type == "metric" || type == "part"
    val value = item.serviceText("value").ifBlank { if (action.startsWith("studyWeek:")) "看课表" else "" }
    val icon = item.serviceText("glyph").ifBlank {
        when (type) {
            "part" -> "chart-column"
            "award" -> "award"
            "record" -> "file-text"
            "outlineLink" -> "book-open"
            else -> "grid-2x2"
        }
    }
    val accent = ui.statusInk(item, ui.blue)
    val category = item.serviceText("attribute")
    val glyphVisible = metric || type == "award" || type == "record" ||
        action.isNotBlank() && (type != "inline" || item.serviceText("glyph").isNotBlank())
    val showEdit = edit.isNotBlank() && edit != action
    val scale = LocalDensity.current.fontScale
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val available = maxWidth.value - (if (showEdit) 57 else 0) - (if (glyphVisible) 40 else 0)
        val stack = available < maxOf(226f, 134f + value.length * 14f) * scale.coerceAtLeast(1f)
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically) {
            ServiceButton(ui, item, Modifier.weight(1f)) {
                Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (glyphVisible) {
                            if (metric || expanded || type == "award" || type == "record" || type == "inline") IwIcon(icon, accent, 19)
                            else IwTile(ui, icon, item.optInt("tone"), 34)
                        }
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            if (title.isNotBlank()) IwText(title, if (item.optBoolean("destructive")) accent else ui.ink, if (metric) 16 else 15, true)
                            if (category.isNotBlank()) ServiceCourseBadge(ui, category, item.serviceText("gradeKind"))
                            if (sub.isNotBlank()) IwText(sub, ui.muted, 13)
                            if (stack && value.isNotBlank()) IwText(value, accent, if (metric) 18 else 14, true, numeric = metric)
                        }
                        if (!stack && value.isNotBlank()) {
                            IwText(value, accent, if (metric) 18 else 14, true, Modifier.widthIn(max = (available * .44f).dp),
                                align = TextAlign.End, numeric = metric)
                        }
                        if (action.isNotBlank() && !showEdit && type != "part") {
                            val arrow = when {
                                !expanded -> "chevron-right"
                                item.optBoolean("open") -> "chevron-up"
                                else -> "chevron-down"
                            }
                            IwIcon(arrow, if (expanded) ui.blue else ui.muted, 16)
                        }
                    }
                    if (type == "part") ServiceMeter(ui, item, 3)
                }
            }
            if (showEdit) {
                IwAction(ui, "编辑日程，" + title, "square-pen", Modifier.size(48.dp),
                    iconOnly = true, enabled = !item.optBoolean("disabled")) { ui.send(edit) }
            }
        }
    }
}
