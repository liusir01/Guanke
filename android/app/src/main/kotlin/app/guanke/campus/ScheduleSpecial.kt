package app.guanke.campus

import android.graphics.Paint
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.*

@Composable
internal fun ScheduleSpecial(ui: NativeUI, item: JSONObject) {
    when (item.optString("type")) {
        "weekPicker" -> ScheduleWeekPicker(ui, item)
        "freeChart" -> ScheduleFreeChart(ui, item)
        "freeRanges" -> ScheduleRanges(ui, item)
        "preview", "paperPreview" -> SchedulePreview(ui, item)
        "weekPreview" -> ScheduleSharedImage(ui, item)
        "figure" -> {
            val load = dailyCourseLoad(item)
            if (load == null) DashboardFigure(ui, item)
            else Column(Modifier.fillMaxWidth().background(Color(ui.card), RoundedCornerShape(22.dp)).padding(16.dp)) {
                IwText(item.optString("title"), ui.ink, 16, true, Modifier.semantics { heading() })
                if (item.optString("sub").isNotEmpty()) IwText(item.optString("sub"), ui.muted, 13)
                ScheduleLoad(ui, load)
            }
        }
    }
}

// Grades, attendance and credits also use the bridge's generic figure type.
// Seven integral values alone do not imply Monday through Sunday.
private fun dailyCourseLoad(item: JSONObject): JSONArray? {
    if (item.optString("title") != "每天的上课节数") return null
    val days = item.optJSONArray("choices") ?: return null
    if (days.length() != 7) return null
    val load = JSONArray()
    for (i in 0..6) {
        val value = days.optJSONObject(i)?.optString("value") ?: return null
        val count = value.removeSuffix("节").trim().toIntOrNull() ?: return null
        load.put(count)
    }
    return load
}

private const val WEEKDAYS = "一二三四五六日"

@Composable
internal fun ScheduleLoad(ui: NativeUI, load: JSONArray?, compact: Boolean = false, active: Boolean = false,
                          modifier: Modifier = Modifier) {
    if (load == null || load.length() != 7) return
    val description = (0..6).joinToString("，") { "周" + WEEKDAYS[it] + load.optInt(it) + "节" }
    Row(modifier.fillMaxWidth().padding(top = if (compact) 3.dp else 12.dp)
        .clearAndSetSemantics { contentDescription = description },
        horizontalArrangement = Arrangement.spacedBy(3.dp), verticalAlignment = Alignment.Bottom) {
        for (i in 0..6) {
            val n = load.optInt(i).coerceAtLeast(0)
            val tint = when {
                active -> if (n > 0) Color.White else Color.White.copy(alpha = .36f)
                n == 0 -> Color(ui.muted).copy(alpha = .22f)
                ui.night() -> Color(0xFF86C6FF)
                else -> Color(NativeUI.mix(0xff629eed.toInt(), 0xff1751ae.toInt(), min(n, 10) / 10f))
            }
            Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                if (!compact) IwText("$n", ui.ink, 12, true, numeric = true)
                val bar = if (compact) Modifier.fillMaxWidth().height((2 + min(8, n)).dp)
                    else Modifier.width(18.dp).height((4 + 4 * min(11, n)).dp)
                Spacer(bar.background(tint, RoundedCornerShape(if (compact) 2.dp else 5.dp)))
                if (!compact) IwText(WEEKDAYS[i].toString(), ui.muted, 12, modifier = Modifier.padding(top = 4.dp))
            }
        }
    }
}

@Composable
private fun ScheduleChoiceGrid(items: List<JSONObject>, minimum: Int, content: @Composable (JSONObject) -> Unit) {
    val density = LocalDensity.current
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val columns = with(density) {
            TimetableMetrics.columns(constraints.maxWidth,
                (minimum * fontScale.coerceAtLeast(1f)).dp.roundToPx(), 8.dp.roundToPx())
        }
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            for (line in items.chunked(columns)) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    for (item in line) Box(Modifier.weight(1f)) { content(item) }
                    repeat(columns - line.size) { Spacer(Modifier.weight(1f)) }
                }
            }
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun ScheduleWeekPicker(ui: NativeUI, item: JSONObject) {
    val current = item.optInt("current")
    val name = item.optString("title")
    val request = remember { BringIntoViewRequester() }
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        BoxWithConstraints(Modifier.fillMaxWidth()) {
            val stacked = maxWidth < (250 * LocalDensity.current.fontScale).dp
            val term: @Composable (Modifier) -> Unit = { mod ->
                Column(mod.clip(RoundedCornerShape(14.dp)).iwTap("切换学期") { ui.send("terms") }
                    .heightIn(min = 48.dp).padding(5.dp), verticalArrangement = Arrangement.Center) {
                    IwText(name, ui.ink, 15, true)
                    IwText(item.optString("sub") + " · 切换学期", ui.blue, 13)
                }
            }
            val today: @Composable () -> Unit = {
                if (current > 0) IwAction(ui, "回到本周", "calendar-clock",
                    Modifier.semantics { contentDescription = "回到本周，第 $current 周" }) { ui.send("today") }
            }
            if (stacked) Column { term(Modifier.fillMaxWidth()); today() }
            else Row(verticalAlignment = Alignment.CenterVertically) { term(Modifier.weight(1f)); today() }
        }
        ScheduleChoiceGrid(item.scheduleItems("choices"), 104) { week ->
            val active = week.optBoolean("on")
            val today = week.optBoolean("today")
            val label = week.optString("title")
            val action = week.optString("action")
            val foreground = if (active) -1 else ui.ink
            val secondary = if (active) 0xffe2efff.toInt() else ui.muted
            val target = if (active) Modifier.bringIntoViewRequester(request) else Modifier
            Column(target.fillMaxWidth().clip(RoundedCornerShape(18.dp))
                .background(if (active) Color(0xFF135AC2) else Color(ui.card))
                .semantics { selected = active }
                .iwTap("选择$label") { ui.send(action) }.padding(horizontal = 9.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    IwText(label, foreground, 14, true, Modifier.weight(1f), numeric = true)
                    if (today) IwText("本周", if (active) -1 else ui.blue, 10, true)
                }
                IwText(week.optString("sub"), secondary, 11.5, numeric = true)
                IwText(week.optString("value"), if (active) -1 else ui.blue, 12, true, numeric = true)
                ScheduleLoad(ui, week.optJSONArray("load"), compact = true, active = active)
            }
            if (active) LaunchedEffect(action) {
                withFrameNanos { }
                request.bringIntoView()
            }
        }
    }
}

@Composable
private fun ScheduleRanges(ui: NativeUI, item: JSONObject) {
    ScheduleChoiceGrid(item.scheduleItems("choices"), 105) { slot ->
        val active = slot.optBoolean("on")
        val label = slot.optString("title")
        val ink = if (active) ui.front(1) else ui.ink
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(17.dp))
            .background(Color(if (active) ui.pale(1) else ui.card))
            .semantics { selected = active }
            .iwTap("选择$label") { ui.send(slot.optString("action")) }
            .heightIn(min = 58.dp).padding(5.dp),
            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                IwIcon(if (active) "check" else "clock", ink, 14)
                IwText(label, ink, 13, true, Modifier.padding(start = 4.dp), numeric = true)
            }
            IwText(slot.optString("sub"), if (active) ink else ui.muted, 11.5,
                align = TextAlign.Center, numeric = true)
        }
    }
}

@Composable
private fun ScheduleFreeChart(ui: NativeUI, item: JSONObject) {
    val scale = LocalDensity.current.fontScale.coerceIn(1f, 1.45f)
    val dayWidth = (46 * scale).dp
    val totalWidth = (26 * scale).dp
    val free = ui.tint(1)
    val taken = NativeUI.alpha(ui.muted, 48)
    Column(Modifier.fillMaxWidth().background(Color(ui.card), RoundedCornerShape(22.dp)).padding(10.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            val prev = item.optString("prev")
            val next = item.optString("next")
            IwAction(ui, "上一周", "chevron-left", iconOnly = true, enabled = prev.isNotBlank()) { ui.send(prev) }
            Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                IwText(item.optString("title"), ui.ink, 17, true)
                IwText(item.optString("sub"), ui.muted, 12, numeric = true)
            }
            IwAction(ui, "下一周", "chevron-right", iconOnly = true, enabled = next.isNotBlank()) { ui.send(next) }
        }
        @Composable fun RowScope.Bands(cells: JSONArray?, active: Boolean) {
            Canvas(Modifier.weight(1f).height(if (cells == null) 22.dp else 46.dp)) {
                val width = (size.width - 10.dp.toPx()) / 11
                if (width <= 0f) return@Canvas
                val text = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    color = ui.muted
                    textSize = min(11.dp.toPx(), width * .78f)
                    textAlign = Paint.Align.CENTER
                }
                for (n in 0..10) {
                    val x = n * width + (when { n >= 8 -> 10; n >= 4 -> 5; else -> 0 }).dp.toPx()
                    if (cells == null) {
                        drawContext.canvas.nativeCanvas.drawText((n + 1).toString(), x + width / 2,
                            (size.height - text.ascent() - text.descent()) / 2, text)
                    } else {
                        val open = cells.optBoolean(n)
                        val height = (if (open) if (active) 23 else 18 else 5).dp.toPx()
                        val inset = min(width * .2f, 2.dp.toPx())
                        drawRoundRect(Color(if (open) free else taken),
                            Offset(x + inset, (size.height - height) / 2),
                            Size(width - 2 * inset, height), CornerRadius(4.dp.toPx()))
                    }
                }
            }
        }
        Row(Modifier.padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            IwText("节次", ui.muted, 11, modifier = Modifier.width(dayWidth), align = TextAlign.Center)
            Bands(null, false)
            IwText("空", ui.muted, 11, modifier = Modifier.width(totalWidth), align = TextAlign.Center)
        }
        for (day in item.scheduleItems("choices")) {
            val active = day.optBoolean("on")
            val name = day.optString("title")
            val date = day.optString("sub")
            val count = day.optString("count")
            val cells = day.optJSONArray("cells") ?: continue
            val periods = (1..11).filter { cells.optBoolean(it - 1) }.joinToString("、")
            val description = "$name $date，空闲 $count 节" + if (periods.isBlank()) "" else "，第 $periods 节"
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(13.dp))
                .background(if (active) Color(ui.blue).copy(alpha = .11f) else Color.Transparent)
                .semantics { selected = active; contentDescription = description }
                .iwTap("查看$name") { ui.send(day.optString("action")) },
                verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.width(dayWidth).padding(vertical = 4.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    IwText(name, if (day.optBoolean("today")) ui.blue else ui.ink, 13, true)
                    IwText(date, ui.muted, 10.5, numeric = true)
                }
                Bands(cells, active)
                IwText(count, ui.ink, 13, true, Modifier.width(totalWidth), align = TextAlign.Center, numeric = true)
            }
        }
        Row(Modifier.fillMaxWidth().padding(top = 10.dp, start = 6.dp, end = 6.dp),
            verticalAlignment = Alignment.CenterVertically) {
            for ((label, tint) in listOf("空闲" to free, "已占用" to taken)) {
                Spacer(Modifier.size(11.dp, if (tint == free) 14.dp else 6.dp)
                    .background(Color(tint), RoundedCornerShape(3.dp)))
                IwText(label, ui.muted, 11, modifier = Modifier.padding(start = 4.dp, end = 8.dp))
            }
            IwText("含课程和日程", ui.muted, 11, modifier = Modifier.weight(1f), align = TextAlign.End)
        }
    }
}
