package app.guanke.campus

import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Typeface
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.text.TextUtils
import androidx.compose.foundation.background
import androidx.compose.foundation.hoverable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsHoveredAsState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Popup
import kotlinx.coroutines.delay
import kotlin.math.*

/** Layout is cached in the draw node. A swipe moves a layer, not a text layout.
 * All sizes below are measured pixels, including the OS's actual fallback font.
 */
private class CardLayout(ui: NativeUI, s: ScheduleSpec, cell: ScheduleCell, thin: Boolean) {
    private val style = s.style
    private val card = cell.card
    private val w = cell.width
    private val h = cell.height
    private val anchor = style.optInt("anchor")
    private val alignment = when (style.optInt("align")) {
        1 -> Layout.Alignment.ALIGN_CENTER
        2 -> Layout.Alignment.ALIGN_OPPOSITE
        else -> Layout.Alignment.ALIGN_NORMAL
    }
    private val gap = if (cell.span == 1) 0 else s.px(1.5)
    private val details = mutableListOf<StaticLayout>()
    private val title: StaticLayout
    private val flag: StaticLayout?
    private val inset: Int
    private val top: Int
    private val slack: Int
    private val width: Int get() = (w - 2 * inset).coerceAtLeast(1)

    private fun text(value: String, paint: TextPaint, lines: Int = 1, center: Boolean = false): StaticLayout =
        StaticLayout.Builder.obtain(value, 0, value.length, paint, width)
            .setAlignment(if (center) Layout.Alignment.ALIGN_CENTER else alignment)
            .setIncludePad(false).setMaxLines(lines).setEllipsize(TextUtils.TruncateAt.END)
            .setBreakStrategy(if (lines > 1) Layout.BREAK_STRATEGY_BALANCED else Layout.BREAK_STRATEGY_SIMPLE)
            .setHyphenationFrequency(Layout.HYPHENATION_FREQUENCY_NONE).build()

    private fun TextPaint.fit(value: String, floor: Float): TextPaint {
        val length = measureText(value)
        if (length > width) textScaleX = ((width - 1f) / length).coerceIn(floor, 1f)
        return this
    }

    init {
        val tablet = s.tablet
        val one = cell.span == 1
        val event = cell.span == 0 || card.hasScheduleEvent()
        val many = card.optInt("count", 1).coerceAtLeast(1)
        val status = card.optString("flag")
        val ink = GridTheme.ink(ui, style, card.optInt("tone"), GridTheme.faded(style, card))
        val signal = if (status.contains("冲突")) ui.statusInk(card, ui.front(4)) else ui.statusInk(card, ink)
        val name = card.optString("title")
        val teacher = card.optString("teacher")
        val room = if (style.optInt("room", 1) != 0) card.optString("sub") else ""
        val time = card.optString("time")
        val begin = card.optString("begin", time.substringBefore(" – "))
        val end = card.optString("end", time.substringAfter(" – ", ""))
        val full = if (end.isBlank()) begin else "$begin–$end"
        fun font(size: Float, color: Int, bold: Boolean = false) = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            textSize = size * s.scale * s.density.density
            this.color = color
            typeface = if (bold) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
            fontFeatureSettings = "tnum"
        }
        val mainSize = (if (tablet) 15f else if (thin) 11.6f else 12.8f) + style.optInt("font")
        val metaSize = (if (one || thin) 10f else if (tablet) 12f else 10.8f) + style.optInt("meta")
        val mainInk = if (one && status.isNotBlank() && !event) signal else
            NativeUI.mix(ink, ui.ink, if (ui.night()) .46f else .42f)
        val heading = font(mainSize, mainInk, event || style.optBoolean("bold", style.optInt("bold", 1) > 0))
        val meta = font(metaSize, ink)
        val clock = font(max(9.5f, metaSize), signal, true)
        var minimum = max(heading.measureText("课程"), s.px(23).toFloat())
        if (event) minimum = max(minimum, clock.measureText(begin) + 1)
        if (!tablet && !event && room.length in 1..6) minimum = max(minimum, meta.measureText(room))
        val margin = style.optInt("inset", 5)
        inset = min(s.px(margin * (if (tablet) 1.6f else if (thin) .65f else 1f)),
            max(0, (w - ceil(minimum).toInt()) / 2))
        heading.fit("课程", .65f)
        val limit = (width / heading.measureText("课")).toInt()
        val balanced = when {
            event && many > 1 && cell.span >= 3 && !tablet ->
                name.split(" · ").joinToString("\n") { part ->
                    val short = part.replace(" 等", "等")
                    if (limit == 3 && short.length in 4..5 && short.all { it in '一'..'鿿' })
                        short.take(2) + "\n" + short.drop(2)
                    else short
                }
            !tablet && !event && limit in 2..5 ->
                card.optJSONArray("balanced")?.optString(limit - 2, name) ?: name
            else -> name
        }
        val firstLine = text(balanced, heading)
        val minimumHeading = firstLine.height
        if (event) {
            // A short appointment always keeps its start clock and at least a
            // line of its title. The kind and venue can use only spare space.
            val category = card.optString("kind")
            val summary = if (many > 1) "$many" + if (status.contains("冲突")) "项冲突" else "项安排"
                else listOf(category, room).filter { it.isNotBlank() }.joinToString(" · ")
            val detailFont = font(min(if (thin) 9.5f else 11f, metaSize), signal, many > 1)
            val safe = max(1, width - s.px(4))
            val summaryLine = when {
                many == 1 -> summary
                detailFont.measureText(summary) * .86f <= safe -> summary
                status.contains("冲突") -> "冲突"
                else -> "$many 项"
            }
            if (many > 1 && detailFont.measureText(summaryLine) > safe) {
                detailFont.textScaleX = (safe / detailFont.measureText(summaryLine)).coerceIn(.75f, 1f)
            }
            val reserve = if (many > 1) minimumHeading else text(balanced, heading, 2).height
            val info = text(summaryLine, detailFont)
            if (summary.isNotBlank() && text(begin, clock).height + reserve + info.height + 2 * gap <= h) {
                details += info
            }
            val suffix = if (many > 1 && (details.isEmpty() || summaryLine == "冲突")) "×$many" else ""
            val visible = (if (clock.measureText(full + suffix) <= width) full else begin) + suffix
            if (minimumHeading + text(visible, clock).height + gap > h) {
                clock.textSize *= .9f
                heading.textSize *= .9f
            }
            flag = text(visible, clock.fit(visible, .54f), center = true)
        } else {
            val statusPaint = font(if (tablet) 11f else 10f, signal, true)
            flag = if (status.isBlank()) null else {
                val word = if (status.endsWith("冲突") && statusPaint.measureText(status) > width) "冲突" else status
                text(word, statusPaint.fit(word, .75f), center = true)
            }
            var space = h - minimumHeading - (flag?.let { it.height + gap } ?: 0)
            if (card.optBoolean("shifted") && status.contains("冲突")) {
                val shifted = text("错峰", meta, center = true)
                if (shifted.height + gap <= space) {
                    details += shifted
                    space -= shifted.height + gap
                }
            }
            val location = if (room.isBlank()) null else {
                val place = font(metaSize, ink, tablet)
                if (!tablet && room.length <= 6 && place.measureText(room) > width) {
                    val natural = place.measureText(room)
                    place.textSize *= ((width - 1f) / (.85f * natural)).coerceIn(.92f, 1f)
                    place.fit(room, .85f)
                }
                text(room, place)
            }
            if (location != null && location.height + gap <= space) {
                details += location
                space -= location.height + gap
            }
            if (style.optInt("time") != 0 && begin.isNotEmpty()) {
                val range = style.optInt("time") == 2 && end.isNotEmpty()
                val visible = if (!range) begin else if (meta.measureText(full) <= width) full else "$begin\n$end"
                val period = text(visible, font(metaSize, ink).fit(begin, .65f), if (range) 2 else 1)
                if (period.height + gap <= space) {
                    details.add(0, period)
                    space -= period.height + gap
                }
            }
            if (teacher.isNotBlank() && style.showInstructor(cell.span, tablet, s.compact)) {
                val tutor = text(teacher, meta)
                if (tutor.height + gap <= space) {
                    val longer = text(teacher, meta, 2)
                    val roomForTwo = space >= longer.height + gap + text(balanced, heading, 6).height - minimumHeading
                    details.add(if (details.firstOrNull() === location) 0 else details.size.coerceAtMost(1),
                        if (roomForTwo) longer else tutor)
                }
            }
        }
        fun extras() = (flag?.let { it.height + gap } ?: 0) + details.sumOf { it.height + gap }
        val goal = s.px(if (event) 4 else if (one) min(2, margin) else min(if (tablet) 13 else 10, margin + if (tablet) 4 else 2))
        val budget = h - extras()
        // A six-character event often fits two full lines below the clock
        // once the optional outer padding yields a few pixels.
        val padding = if (event) 0 else min(goal, max(0, (budget - minimumHeading) / 2))
        var lines = 6
        var titleLayout = text(balanced, heading, lines)
        while (lines > 1 && titleLayout.height > budget - 2 * padding) {
            titleLayout = text(balanced, heading, --lines)
        }
        title = titleLayout
        // If a short building code is still clipped, preserve the final three
        // digits together on a second line without displacing the title.
        val last = details.lastOrNull()
        if (!event && room.length in 2..6 && last != null && last.text.toString() == room &&
            last.getEllipsisCount(0) > 0) {
            val at = if (room.length >= 5 && room.takeLast(3).all { it.isDigit() }) room.length - 3
                else (room.length + 1) / 2
            if (!room[at].isLowSurrogate()) {
                val both = text(room.take(at) + "\n" + room.drop(at), meta, 2)
                if (both.lineCount == 2 && both.getEllipsisCount(1) == 0 &&
                    both.height - last.height <= budget - title.height) details[details.lastIndex] = both
            }
        }
        val free = max(0, h - extras() - title.height)
        val pad = min(goal, free / 2)
        top = when (anchor) {
            2 -> free / 2
            3 -> free - pad
            else -> pad
        }
        slack = if (anchor == 0) free - 2 * pad else 0
    }

    fun draw(canvas: Canvas) {
        var y = top
        fun line(value: StaticLayout) {
            val saved = canvas.save()
            canvas.translate(inset.toFloat(), y.toFloat())
            value.draw(canvas)
            canvas.restoreToCount(saved)
            y += value.height + gap
        }
        flag?.let { line(it) }
        line(title)
        y += slack
        for (detail in details) line(detail)
    }
}

// A minute bar is never enlarged to make text fit. A very short interval
// also gets a full-width target below the grid, with the same primary data.
private fun minuteLabel(ui: NativeUI, s: ScheduleSpec, cell: ScheduleCell): (Canvas) -> Unit {
    val card = cell.card
    val status = card.optString("flag")
    val conflict = status.contains("冲突")
    val shifted = card.optBoolean("shifted")
    val width = max(1, cell.width - s.px(if (conflict) 6 else 2)).toFloat()
    val height = cell.height.toFloat()
    val ink = GridTheme.ink(ui, s.style, card.optInt("tone"), GridTheme.faded(s.style, card))
    val title = TextPaint(s.text(if (cell.summary) 13 else if (s.tablet) 14 else 11, true)).apply {
        color = NativeUI.mix(ink, ui.ink, .42f)
    }
    val clock = TextPaint(s.text(if (cell.summary) 12 else 10, true)).apply { color = ink }
    val badge = TextPaint(s.text(if (s.tablet) 10 else 9, true)).apply {
        color = ui.statusInk(card, ui.front(4))
    }
    val count = card.optInt("count", 1)
    val marker = if (count > 1) "${count}项冲突" else "冲突"
    val badgeWidth = badge.measureText(marker)
    if (badgeWidth > width) badge.textScaleX = (width / badgeWidth).coerceIn(.68f, 1f)
    val begin = card.optString("begin")
    val end = card.optString("end")
    val full = "$begin–$end"
    val day = "周" + "一二三四五六日"[card.optInt("day") - 1]
    val times = when {
        cell.summary -> listOf("$day  $full" + (if (shifted) "  错峰" else "") + (if (conflict) "  $marker" else ""))
        clock.measureText(full) <= width -> listOf(full)
        conflict && clock.measureText(full) * .76f <= width -> listOf(full)
        else -> listOf(begin, end)
    }
    val widest = times.maxOf { clock.measureText(it) }
    if (widest > width) clock.textScaleX = (width / widest).coerceAtLeast(.55f)
    val lines = mutableListOf<Pair<String, TextPaint>>()
    var used = 0f
    fun append(value: String, paint: TextPaint) {
        if (value.isBlank() || used + paint.fontSpacing > height) return
        lines += TextUtils.ellipsize(value, paint, width, TextUtils.TruncateAt.END).toString() to paint
        used += paint.fontSpacing
    }
    // Reserve the primary title before adding the end clock or room. The
    // coloured edge remains visible even in a one-minute interval.
    val showBadge = conflict && !cell.summary && title.fontSpacing + badge.fontSpacing + clock.fontSpacing <= height
    val reserve = title.fontSpacing + (if (showBadge) badge.fontSpacing else 0f)
    if (widest * clock.textScaleX <= width + .1f && times.size * clock.fontSpacing + reserve <= height) {
        times.forEach { append(it, clock) }
    } else if (clock.fontSpacing + reserve <= height) {
        append(begin, clock)
    }
    val room = if (s.style.optInt("room", 1) == 1) card.optString("sub") else ""
    val name = card.optString("title")
    append(if (cell.summary && room.isNotEmpty()) "$name  $room" else name, title)
    if (!cell.summary) {
        if (showBadge) append(marker, badge)
        if (shifted) append("错峰", clock)
        append(room, clock)
        if (!conflict && !shifted) append(status, clock)
    }
    return { canvas ->
        if (conflict && !cell.summary) {
            val stripe = min(cell.width.toFloat(), max(1f, s.px(2).toFloat()))
            canvas.drawRect(0f, 0f, stripe, height, badge)
        }
        var y = (height - used) / 2
        for ((line, paint) in lines) {
            canvas.drawText(line, cell.width * .5f, y - paint.ascent(), paint)
            y += paint.fontSpacing
        }
    }
}

@Composable
internal fun ScheduleTile(ui: NativeUI, spec: ScheduleSpec, cell: ScheduleCell,
                          thin: Boolean, active: Boolean, modifier: Modifier) {
    val card = cell.card
    val style = spec.style
    val action = card.optString("action")
    val interactive = active && action.isNotBlank()
    val description = buildList {
        if (card.hasScheduleEvent()) add(card.optString("kind").ifBlank { "含日程" })
        add(card.optString("title"))
        add(card.optString("flag"))
        if (card.optBoolean("shifted") && !card.optString("flag").contains("错峰")) add("错峰")
        if (action.startsWith("overlaps:")) add("点按查看全部安排")
        add(card.optString("time"))
        if (card.optBoolean("live")) add("进行中")
        if (style.optInt("room", 1) != 0) add(card.optString("place").ifBlank { card.optString("sub") })
        if (style.showInstructor(cell.span, spec.tablet, spec.compact)) add(card.optString("teacher"))
    }.filter { it.isNotBlank() }.joinToString("，")
    var target = modifier.clip(RoundedCornerShape(style.optInt("radius", 10).dp))
    if (cell.continuation) target = target.clearAndSetSemantics {}
    else target = target.semantics { contentDescription = description }
    val hover = remember { MutableInteractionSource() }
    val hovered by hover.collectIsHoveredAsState()
    var show by remember(card) { mutableStateOf(false) }
    if (interactive) {
        target = target.hoverable(hover).iwTap("查看详情", onLongClick = { show = true }) { ui.send(action) }
    }
    val ink = ui.ink
    val draftFill = LocalScheduleFill.current
    Box(target.drawWithCache {
        val maxRadius = min(cell.width, cell.height) / density / 2
        val fill = GridTheme.paint(ui, style, card.optInt("tone"), card.optBoolean("live"),
            GridTheme.faded(style, card), maxRadius)
        fill.setBounds(0, 0, cell.width, cell.height)
        val base = fill.color?.defaultColor
        val label: (Canvas) -> Unit = if (card.has("minute")) minuteLabel(ui, spec, cell)
            else CardLayout(ui, spec, cell, thin)::draw
        onDrawBehind {
            val c = drawContext.canvas.nativeCanvas
            if (draftFill != null && base != null) {
                val alpha = (draftFill.value * 2.55f).roundToInt()
                fill.setColor(NativeUI.alpha(base, alpha))
            }
            fill.draw(c)
            label(c)
        }
    }) {
        if (interactive && (show || hovered)) {
            if (show) LaunchedEffect(card) { delay(2600); show = false }
            Popup(alignment = Alignment.BottomCenter, onDismissRequest = { show = false }) {
                IwText(description, ink, 14, modifier = Modifier.widthIn(max = 280.dp)
                    .background(Color(ui.card).copy(alpha = 1f), RoundedCornerShape(14.dp)).padding(12.dp))
            }
        }
    }
}
