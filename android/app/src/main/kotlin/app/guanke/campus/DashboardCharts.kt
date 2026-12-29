package app.guanke.campus

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.*
import org.json.JSONObject
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer

@Composable internal fun DashboardSummary(ui: NativeUI, item: JSONObject, meta: String?) {
    val lead = item.optBoolean("emphasis") || item.ds("rowKey") == "analysis-summary"
    val backdrop = if (lead) {
        val ramp = if (ui.night()) listOf(Color(0xff213f62), Color(0xff21344f))
            else listOf(Color(0xffdeecff), Color(0xffeff5ff))
        Modifier.clip(RoundedCornerShape(20.dp)).background(Brush.horizontalGradient(ramp))
    } else Modifier.dashPanel(ui)
    Column(Modifier.fillMaxWidth().then(backdrop).padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)) {
        ServiceStats(ui, item)
        if (!meta.isNullOrBlank()) {
            DashRule(ui)
            val parts = meta.split('　', limit = 2)
            val right = parts.getOrNull(1).orEmpty()
            DashPair(parts.first(), right, 12, 12, first = { IwText(parts.first(), ui.muted, 12) },
                second = { IwText(right, ui.muted, 12) })
        }
    }
}

@Composable internal fun DashboardFigure(ui: NativeUI, item: JSONObject) {
    val rows = item.dRows()
    val id = item.ds("rowKey")
    val sub = item.ds("sub")
    Column(Modifier.fillMaxWidth().dashPanel(ui).padding(horizontal = 13.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(9.dp)) {
        IwText(item.ds("title"), ui.ink, 16, true, Modifier.semantics { heading() })
        if (sub.isNotEmpty()) IwText(sub, ui.muted, 12)
        if (rows.isNotEmpty()) key(id, rows.map { it.ds("title") }) {
            when (id) {
                "report-heat", "report-free" -> ReportHeat(ui, rows, id == "report-free")
                "report-weeks", "report-days" -> ReportBars(ui, rows, id == "report-weeks")
                "report-courses", "report-history", "academic-gpa", "academic-average" ->
                    rows.forEach { ReportLine(ui, it) }
                else -> rows.forEach { ReportLine(ui, it) }
            }
        }
    }
}

@Composable private fun ReportLine(ui: NativeUI, item: JSONObject) {
    val name = item.ds("title")
    val amount = item.ds("value")
    val note = item.ds("sub")
    val color = ui.front(item.optInt("tone"))
    val action = item.ds("action")
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp))
        .dashTap(ui, action, dashJoin(name, dashboardSpoken(amount), note))
        .heightIn(min = if (action.isBlank()) 0.dp else 48.dp).padding(vertical = 4.dp)
        .semantics(mergeDescendants = true) {},
        verticalArrangement = Arrangement.spacedBy(5.dp)) {
        DashPair(name, amount, 14, 14, extra = if (action.isEmpty()) 0.dp else 22.dp,
            first = { IwText(name, ui.ink, 14, true) },
            second = {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                    IwText(amount, color, 14, true, numeric = true)
                    if (action.isNotEmpty()) IwIcon("chevron-right", ui.muted, 14)
                }
            })
        if (amount.isNotEmpty() && amount != "—") DashProgress(item.optDouble("progress", -1.0), ui.tint(item.optInt("tone")))
        if (note.isNotEmpty()) IwText(note, ui.muted, 12)
    }
}

private val weekNumber = Regex("^第\\s*([0-9]+)\\s*周$")

@Composable private fun ReportBars(ui: NativeUI, rows: List<JSONObject>, weeks: Boolean) {
    var chosen by remember { mutableIntStateOf(0) }
    val measure = rememberTextMeasurer()
    val density = LocalDensity.current
    val labels = rows.map { row ->
        val title = row.ds("title")
        if (weeks) weekNumber.matchEntire(title)?.groupValues?.get(1) ?: title else title
    }
    val spoken = rows.map { dashJoin(it.ds("title"), it.ds("value"), it.ds("sub")) }
    val style = TextStyle(fontSize = 12.sp, fontWeight = FontWeight.SemiBold, fontFeatureSettings = "tnum")
    val widest = (labels + rows.map { it.ds("count") }).maxOf { measure.measure(it, style = style).size.width }
    val minimum = maxOf(if (weeks) 28.dp else 39.dp, with(density) { widest.toDp() } + 8.dp)
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        // A whole number of columns fits in the viewport at any text scale.
        val column = DashboardRules.chartColumn(maxWidth.value, minimum.value, rows.size).dp
        Row(Modifier.horizontalScroll(rememberScrollState()).selectableGroup()) {
            rows.forEachIndexed { index, row ->
                val current = chosen == index
                val tone = row.optInt("tone")
                val number = row.ds("count")
                val ratio = row.optDouble("progress", 0.0)
                val color = Color(ui.tint(tone))
                val background = if (current) Color(ui.pale(0)) else Color.Transparent
                Column(Modifier.width(column).clip(RoundedCornerShape(9.dp)).background(background)
                    .semantics { selected = current; contentDescription = spoken[index] }
                    .iwTap(spoken[index]) { chosen = index }.padding(vertical = 6.dp),
                    verticalArrangement = Arrangement.spacedBy(5.dp),
                    horizontalAlignment = Alignment.CenterHorizontally) {
                    IwText(number, ui.ink, 12, true, numeric = true)
                    Canvas(Modifier.width(if (weeks) 13.dp else 16.dp).height(90.dp)) {
                        val height = DashboardRules.barHeight(ratio, size.height)
                        if (height > 0f) {
                            drawRoundRect(color, Offset(0f, size.height - height), Size(size.width, height),
                                CornerRadius(4.dp.toPx()))
                        }
                    }
                    IwText(labels[index], if (current) ui.blue else ui.muted, 11.5f, current, numeric = true)
                }
            }
        }
    }
    IwText(spoken[chosen], ui.blue, 13, true, Modifier.semantics { liveRegion = LiveRegionMode.Polite })
}

// Keep absence distinct from a real zero. The totals are precomputed for
// the selected term, so drawing does not need any active-account lookup.
@Composable private fun ReportHeat(ui: NativeUI, rows: List<JSONObject>, free: Boolean) {
    val days = "一二三四五六日"
    val values = rows.map { row ->
        val load = row.optJSONArray("load")
        List(7) { day ->
            val n = load?.optDouble(day, Double.NaN) ?: Double.NaN
            DashboardRules.load(n)
        }
    }
    val peak = values.maxOf { it.maxOrNull() ?: 0 }.coerceAtLeast(1)
    val measure = rememberTextMeasurer()
    val density = LocalDensity.current
    val style = TextStyle(fontSize = 12.sp, fontFeatureSettings = "tnum")
    val labelPx = rows.maxOf { measure.measure(it.ds("title"), style = style).size.width }
    val countPx = measure.measure(peak.toString(), style = style).size.width
    val axis = with(density) { labelPx.toDp() } + 9.dp
    val minimum = maxOf(26.dp * density.fontScale, with(density) { countPx.toDp() } + 10.dp)
    val base = if (ui.night()) 0xff2b4059.toInt() else 0xffedf2fa.toInt()
    val peakColor = if (ui.night()) {
        if (free) 0xff59dbc1.toInt() else 0xff80bcff.toInt()
    } else if (free) 0xff00715e.toInt() else 0xff1a56ac.toInt()
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val step = maxOf(minimum, (maxWidth - axis) / 7)
        Column(Modifier.horizontalScroll(rememberScrollState())) {
            Row(Modifier.clearAndSetSemantics {}) {
                IwText("周", ui.muted, 12, modifier = Modifier.width(axis))
                days.forEach { IwText(it.toString(), ui.muted, 12, modifier = Modifier.width(step), align = TextAlign.Center) }
            }
            rows.forEachIndexed { index, row ->
                val title = row.ds("title")
                val counts = values[index]
                val summary = counts.mapIndexed { i, n ->
                    "周" + days[i] + if (n < 0) "暂无数据" else "$n" + if (free) "周" else "次"
                }.joinToString("，")
                Row(Modifier.clearAndSetSemantics { contentDescription = dashJoin(title, summary) },
                    verticalAlignment = Alignment.CenterVertically) {
                    IwText(title, ui.muted, 12, modifier = Modifier.width(axis))
                    counts.forEach { n ->
                        val fill = if (n < 0) 0 else NativeUI.mix(base, peakColor, n.toFloat() / peak)
                        val lum = android.graphics.Color.luminance(fill)
                        val ink = when {
                            n < 0 -> ui.muted
                            lum < .179f -> -1
                            lum < .27f -> 0xff000000.toInt()
                            else -> 0xff10243d.toInt()
                        }
                        IwText(if (n < 0) "—" else n.toString(), ink, 12, modifier = Modifier.width(step)
                            .padding(1.5.dp).background(Color(fill), RoundedCornerShape(6.dp)).padding(vertical = 5.dp),
                            align = TextAlign.Center, numeric = true)
                    }
                }
            }
        }
    }
}
