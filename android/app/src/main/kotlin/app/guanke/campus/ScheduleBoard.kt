package app.guanke.campus

import android.graphics.Paint
import android.graphics.Typeface
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.*
import org.json.JSONObject
import kotlin.math.*

internal fun JSONObject.hasScheduleEvent() = optBoolean("event") || optBoolean("hasEvent")
internal fun JSONObject.showInstructor(span: Int, tablet: Boolean, compact: Boolean): Boolean {
    val mode = optInt("teacher")
    return mode == 1 || mode == 0 && (span >= 3 || tablet && span >= 2 && !compact)
}

internal fun JSONObject.detailHeight(span: Int, tablet: Boolean, compact: Boolean): Int {
    val lines = optInt("time") + (if (optInt("room", 1) == 1) 1 else 0) +
        (if (showInstructor(span, tablet, compact)) 1 else 0)
    return lines * ((if (tablet) 18 else 16) + 2 * optInt("meta").coerceAtLeast(0))
}

internal class ScheduleSpec(val week: JSONObject, val style: JSONObject, val density: Density,
                            available: Dp, val tablet: Boolean) {
    val daily = week.optBoolean("daily")
    val compact = week.optBoolean("short")
    val scale = density.fontScale.coerceIn(1f, if (tablet) 1.38f else 1.24f)
    val paper = style.optInt("wall") > 0
    fun px(value: Number) = (value.toFloat() * density.density).roundToInt()
    fun text(size: Number, bold: Boolean) = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textSize = size.toFloat() * scale * density.density
        typeface = if (bold) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
        textAlign = Paint.Align.CENTER
        fontFeatureSettings = "tnum"
    }
    val number = text(if (tablet) 13f else 11.5f, true)
    val clock = text(if (tablet) 10.5f else 9.5f, false)
    val axis = max(px(if (tablet) 52 else 38),
        ceil(max(number.measureText("11"), clock.measureText("08:30"))).toInt() + px(9))
    val header = px(if (tablet) 63 + (scale - 1) * 45 else 54 + (scale - 1) * 34)
    val gapHeight = px((if (tablet) 54 else 49) * scale + 4)
    val line: Int
    init {
        val spare = with(density) { available.roundToPx() } - header - px(6)
        val preferred = if (compact) px(if (tablet) 50 else 46)
            else (spare / 11).coerceIn(px(if (tablet) 53 else 48), px(if (tablet) 91 else 63))
        val axisHeight = ceil(number.fontSpacing + 2 * clock.fontSpacing).toInt() + px(8)
        var minimum = max(preferred, axisHeight)
        // Course details can raise the common baseline; arbitrary event clocks cannot.
        if (!daily) for (board in week.scheduleItems("boards")) {
            for (c in board.scheduleItems("courses")) {
                if (c.hasScheduleEvent()) continue
                val span = (c.optInt("last") - c.optInt("first") + 1).coerceIn(1, 11)
                val base = if (span == 1) 28 else 44
                val flag = if (c.optString("flag").isBlank()) 0 else 20
                val details = style.detailHeight(span, tablet, compact)
                minimum = max(minimum, px(((base + flag + details) * scale + style.optInt("vertical", 5)) / span))
            }
        }
        line = GridTheme.stretched(minimum, style.optInt("stretch"))
    }
}

internal data class ScheduleCell(val card: JSONObject, val left: Int, val top: Int, val width: Int,
                                 val height: Int, val span: Int, val continuation: Boolean,
                                 val summary: Boolean = false)

internal class ScheduleGrid(val board: JSONObject, val spec: ScheduleSpec, val width: Int) {
    val days = board.scheduleItems("days")
    val cols = board.optInt("cols", 5).coerceIn(1, 7)
    private val boardWidth = max(spec.axis + cols, width - spec.px(3))
    val bands = TimetableBands(cols, spec.header, spec.line, spec.gapHeight)
    private val cards = board.scheduleItems("courses")
    val cells = mutableListOf<ScheduleCell>()
    val rules: List<TimetableBands.Rule>
    val height: Int
    fun edge(i: Int) = TimetableMetrics.edge(boardWidth, spec.axis, cols, i)
    fun dayAt(x: Float) = TimetableMetrics.dayAt(x, boardWidth, spec.axis, cols)
    fun slot(day: Int, period: Int): String? {
        if (spec.daily || day !in 1..cols || period !in 1..11) return null
        if (cards.any { it.optInt("day") == day && period in it.optInt("first")..it.optInt("last") }) return null
        return "addSlot:" + board.optInt("week") + ":$day:$period"
    }
    init {
        var footer = 0
        if (!spec.daily) {
            val timed = mutableListOf<JSONObject>()
            for (band in board.scheduleItems("minuteBands")) {
                bands.reserve(band.optInt("after", -1), max(1, (spec.line * band.optDouble("scale", 0.0)).roundToInt()))
            }
            // Input is sorted by weekday, so a later item may insert an earlier band.
            // Finish all insertions before resolving a single y-coordinate.
            val gaps = board.scheduleItems("gaps").filter { gap ->
                if (gap.has("minute")) { timed.add(gap); false }
                else bands.insert(gap.optInt("day"), gap.optInt("after", -1))
            }
            for (gap in gaps) {
                val day = gap.optInt("day")
                val after = gap.optInt("after", -1)
                add(gap, day, after, 0, false)
            }
            // A card may span another day's break. Only split it on its own occupied date.
            for (card in cards) {
                val day = card.optInt("day")
                val first = card.optInt("first")
                val last = card.optInt("last")
                if (day !in 1..cols || first !in 1..11 || last !in first..11) continue
                if (card.has("minute")) { timed.add(card); continue }
                var start = first
                while (start <= last) {
                    val end = bands.segmentEnd(day, start, last)
                    add(card, day, start, end - start + 1, start != first)
                    start = end + 1
                }
            }
            for (card in timed.sortedWith(compareBy({ it.optInt("day") }, { it.optString("begin") }))) {
                val minute = card.optJSONObject("minute") ?: continue
                val day = card.optInt("day")
                if (day !in 1..cols) continue
                val top = bands.position(minute.optDouble("from"))
                val bottom = bands.position(minute.optDouble("to"))
                val column = edge(day) - edge(day - 1)
                // A collision has one primary interval. The bridge keeps the
                // other records behind the overlaps action, never in lanes.
                val gutter = TimetableMetrics.cardInset(column, spec.px(min(8, spec.style.optInt("gap", 5)) * .5f))
                val span = max(1, card.optInt("last") - card.optInt("first") + 1)
                cells += ScheduleCell(card, edge(day - 1) + gutter, top, column - 2 * gutter,
                    max(1, bottom - top), span, false)
                if (minute.optBoolean("summary")) {
                    val h = spec.px(48 * spec.scale)
                    cells += ScheduleCell(card, spec.px(3), bands.bottom() + footer + spec.px(4),
                        max(1, boardWidth - spec.px(6)), h, span, false, summary = true)
                    footer += h + spec.px(4)
                }
            }
        }
        height = if (spec.daily) spec.header else bands.bottom() + footer + spec.px(4)
        // Resolve line masks only after the last band and cell are in place.
        // Translucent tiles must never reveal a divider behind their text.
        rules = if (spec.daily) emptyList() else bands.rules()
        for (cell in cells) if (!cell.summary) {
            val day = cell.card.optInt("day")
            for (rule in rules) rule.cover(day, cell.top, cell.top + cell.height)
        }
    }
    private fun add(card: JSONObject, day: Int, start: Int, span: Int, continuation: Boolean) {
        val gap = spec.style.optInt("gap", 5)
        val margin = spec.px((if (cols == 7 && !spec.tablet) min(8, gap) else gap) * .5f)
        val space = spec.px(spec.style.optInt("vertical", 5))
        val vertical = if (span == 0 || card.hasScheduleEvent()) min(space, spec.px(4)) else space
        val top = if (span == 0) bands.gapTop(start) else bands.periodTop(start)
        val size = if (span == 0) bands.gapSize(start) else bands.height(start, start + span - 1)
        cells += ScheduleCell(card, edge(day - 1) + margin, top + vertical / 2,
            max(1, edge(day) - edge(day - 1) - margin * 2), max(1, size - vertical), span, continuation)
    }
}

private fun JSONObject.restDay() = optBoolean("off") || optString("campus").endsWith("假")
private fun NativeUI.axisColor(spec: ScheduleSpec) = if (!spec.paper) muted else if (night()) -1 else 0xff09172b.toInt()

private fun Paint.halo(ui: NativeUI, spec: ScheduleSpec) {
    if (spec.paper) setShadowLayer(max(1f, spec.density.density * .86f), 0f, 0f,
        if (ui.night()) 0xff020916.toInt() else -1)
}

@Composable
internal fun ScheduleBoard(ui: NativeUI, grid: ScheduleGrid, split: Boolean, active: Boolean, modifier: Modifier) {
    val s = grid.spec
    val b = grid.board
    val theme = remember(s, ui.ink) { GridTheme(ui, s.style) }
    val panel = when {
        s.paper -> Color.Transparent
        ui.night() -> Color(0x941B2A40)
        else -> Color(0xA1FFFFFF)
    }
    val haptic = LocalHapticFeedback.current
    val emptySlots = if (!s.daily && active) Modifier.pointerInput(grid) {
        detectTapGestures(onLongPress = { point ->
            grid.slot(grid.dayAt(point.x), grid.bands.periodAt(point.y))?.let {
                haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                ui.send(it)
            }
        })
    } else Modifier
    Box(modifier.clip(RoundedCornerShape(if (s.tablet) 25.dp else 21.dp)).background(panel)) {
        // Keep the hit surface underneath actual cards; their own taps always win.
        if (!s.daily) Canvas(Modifier.matchParentSize().then(emptySlots)) {
            val c = drawContext.canvas.nativeCanvas
            val bands = grid.bands
            val pad = .75.dp.toPx()
            for ((i, day) in grid.days.take(grid.cols).withIndex()) {
                val today = day.optBoolean("today")
                val selected = split && i + 1 == b.optInt("day")
                val ink = when {
                    today -> NativeUI.alpha(ui.blue, if (ui.night()) 47 else 27)
                    selected -> NativeUI.alpha(ui.blue, 15)
                    day.restDay() -> NativeUI.alpha(ui.muted, if (ui.night()) 29 else 17)
                    else -> continue
                }
                drawRoundRect(Color(ink), Offset(grid.edge(i) + pad, 4.dp.toPx()),
                    Size(grid.edge(i + 1) - grid.edge(i) - 2 * pad, bands.bottom() - 8.dp.toPx()),
                    CornerRadius(14.dp.toPx()))
            }
            val checkpoint = c.save()
            c.clipRect(s.axis, s.header, grid.edge(grid.cols), bands.bottom())
            for (i in 1 until grid.cols) theme.divider(c, false, grid.edge(i).toFloat(),
                s.header.toFloat(), bands.bottom().toFloat(), false)
            for (rule in grid.rules) {
                var start = 0
                for (day in 1..grid.cols + 1) {
                    if (day <= grid.cols && rule.visible(day)) continue
                    if (day - 1 > start) theme.divider(c, true, grid.edge(start).toFloat(),
                        rule.y.toFloat(), grid.edge(day - 1).toFloat(), rule.cut)
                    start = day
                }
            }
            c.restoreToCount(checkpoint)
        }
        fun rect(x: Int, y: Int, width: Int, height: Int) = with(s.density) {
            Modifier.absoluteOffset { IntOffset(x, y) }.size(width.coerceAtLeast(1).toDp(), height.toDp())
        }
        val ink = ui.axisColor(s)
        val number = remember(s, ink) { Paint(s.number).apply { color = ink; halo(ui, s) } }
        val clock = remember(s, ink) { Paint(s.clock).apply { color = ink; halo(ui, s) } }
        @Composable fun stamp(label: String, paint: Paint, y: Int, h: Int, description: String = label) {
            Canvas(rect(0, y, s.axis, h).semantics { contentDescription = description }) {
                drawContext.canvas.nativeCanvas.drawText(label, size.width / 2,
                    (size.height - paint.ascent() - paint.descent()) / 2, paint)
            }
        }
        stamp(b.optString("month"), number, 0, s.header)
        for ((i, day) in grid.days.take(grid.cols).withIndex()) {
            val margin = s.px(2)
            val width = grid.edge(i + 1) - grid.edge(i) - 2 * margin
            ScheduleDayTab(ui, grid, day, i + 1, split, active,
                rect(grid.edge(i) + margin, s.px(4), width, s.header - s.px(8)))
        }
        if (!s.daily) {
            for (after in 0..11) if (grid.bands.hasGap(after)) {
                val label = when (after) {
                    0 -> "课前"
                    4 -> "午间"
                    8 -> "傍晚"
                    11 -> "课后"
                    else -> "课间"
                }
                if (grid.bands.gapSize(after) < clock.fontSpacing) continue
                stamp(label, clock, grid.bands.gapTop(after), grid.bands.gapSize(after),
                    if (after == 0) "第一节前" else "第 $after 节后，$label")
            }
            val times = s.week.optJSONArray("times")
            for (n in 1..11) {
                val pair = times?.optJSONArray(n - 1)
                val start = pair?.optString(0).orEmpty()
                val end = pair?.optString(1).orEmpty()
                Canvas(rect(0, grid.bands.periodTop(n), s.axis, s.line)
                    .semantics { contentDescription = "第 $n 节 $start 到 $end" }) {
                    val center = size.width / 2
                    val c = drawContext.canvas.nativeCanvas
                    val top = (size.height - number.fontSpacing - clock.fontSpacing * 2 - 4.dp.toPx()) / 2
                    val baseline = top + number.fontSpacing + 3.dp.toPx() - clock.ascent()
                    c.drawText("$n", center, top - number.ascent(), number)
                    c.drawText(start, center, baseline, clock)
                    c.drawText(end, center, baseline + clock.fontSpacing + 1.dp.toPx(), clock)
                }
            }
            for (cell in grid.cells) {
                val tile = rect(cell.left, cell.top, cell.width, cell.height)
                ScheduleTile(ui, s, cell, !s.tablet && grid.cols == 7, active, tile)
            }
        }
    }
}

@Composable
private fun ScheduleDayTab(ui: NativeUI, grid: ScheduleGrid, day: JSONObject, index: Int, split: Boolean,
                           active: Boolean, modifier: Modifier) {
    val s = grid.spec
    val today = day.optBoolean("today")
    val chosen = day.optBoolean("selected") || split && index == grid.board.optInt("day")
    val label = day.optString("title")
    val date = day.optString("date")
    val mark = day.optString("badge")
    val summary = (if (today) "今天，" else "") + "$label，$date 日 " + day.optString("caption", mark)
    val bg = when {
        today -> Color(0xFF135AC2)
        chosen -> if (ui.night()) Color(0xFF304B71) else Color(0xFFD5E9FF)
        day.restDay() -> Color(NativeUI.alpha(ui.muted, 18))
        else -> Color.Transparent
    }
    val accent = when {
        today -> -1
        chosen -> ui.blue
        else -> ui.axisColor(s)
    }
    val action = if (split) "sideDay:$index" else day.optString("action")
    val press = if (active && action.isNotEmpty()) Modifier.semantics {
        contentDescription = summary
        selected = chosen || today && !split && !s.daily
        if (!s.daily) customActions = (1..11).mapNotNull { period ->
            grid.slot(index, period)?.let { slot ->
                CustomAccessibilityAction("第 $period 节添加安排") { ui.send(slot); true }
            }
        }
    }.iwTap(if (split) "查看当天安排" else "查看日课表") { ui.send(action) }
    else Modifier.semantics { contentDescription = summary }
    Canvas(modifier.clip(RoundedCornerShape(14.dp)).background(bg).then(press)) {
        val weekday = s.text(if (s.tablet) 13 else 11, today)
        weekday.textSize = min(weekday.textSize, size.width * .455f)
        val value = s.text(if (s.tablet) 19 else 16, true)
        val badge = s.text(if (s.tablet) 11 else 9, true)
        weekday.color = accent
        value.color = if (today || chosen || s.paper) accent else ui.ink
        badge.color = when {
            today -> -1
            day.optBoolean("work") -> if (ui.night()) 0xffffca82.toInt() else 0xff9e4302.toInt()
            else -> accent
        }
        if (!today && !chosen) {
            weekday.halo(ui, s)
            value.halo(ui, s)
            badge.halo(ui, s)
        }
        val fit = min(1f, size.width / (value.measureText("88") + 2 * (badge.measureText("补") + 1.5.dp.toPx())))
        value.textSize *= fit
        badge.textSize *= fit
        val leading = weekday.descent() - weekday.ascent()
        val y = (size.height - leading - value.descent() + value.ascent() - 2.dp.toPx()) / 2
        val baseline = y + leading + 2.dp.toPx() - value.ascent()
        val c = drawContext.canvas.nativeCanvas
        c.drawText(if (today) "今天" else label, size.width / 2, y - weekday.ascent(), weekday)
        c.drawText(date, size.width / 2, baseline, value)
        badge.textAlign = Paint.Align.LEFT
        c.drawText(mark, (size.width + value.measureText(date)) / 2 + 1.dp.toPx(), baseline, badge)
    }
}
