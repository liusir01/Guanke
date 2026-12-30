package app.guanke.campus

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.AlignmentLine
import androidx.compose.ui.layout.FirstBaseline
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import org.json.JSONObject

internal fun serviceGradeColumns(widthDp: Float, scale: Float): Int =
    ServiceRowRules.gradeColumns(widthDp, scale)

/** The enclosing lazy list calls ServiceGradePair for each visible row.
 * This entry point also accepts a complete, short embedded group. */
@Composable
internal fun ServiceGrades(ui: NativeUI, entries: List<JSONObject>) {
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val columns = serviceGradeColumns(maxWidth.value, LocalDensity.current.fontScale)
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            entries.chunked(columns).forEach { GradeBands(ui, it, columns) }
        }
    }
}

@Composable
internal fun ServiceGradePair(ui: NativeUI, entries: List<JSONObject>) {
    if (entries.isEmpty()) return
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val columns = serviceGradeColumns(maxWidth.value, LocalDensity.current.fontScale)
        if (entries.size <= columns) GradeBands(ui, entries, columns)
        else Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            entries.chunked(columns).forEach { GradeBands(ui, it, columns) }
        }
    }
}

/** Category and exam outcome are independent. Keep the school-supplied
 * category word visible even for a failed course or an unknown category. */
@Composable
internal fun ServiceCourseBadge(ui: NativeUI, title: String, kind: String) {
    if (title.isBlank()) return
    val night = ui.night()
    val (ink, wash) = when (kind) {
        "required" -> if (night) 0xffb9d7ff to 0xff203f67 else 0xff1550a4 to 0xffe3efff
        "major" -> if (night) 0xffe1cbff to 0xff483364 else 0xff672ca5 to 0xfff0e7ff
        "general" -> if (night) 0xffa1edda to 0xff164c47 else 0xff006653 to 0xffd9f6ed
        "limited" -> if (night) 0xffffd4a0 to 0xff57391d else 0xff8d4605 to 0xffffecd4
        "elective" -> if (night) 0xffffc2dd to 0xff592e47 else 0xff982b60 to 0xfffce4ef
        else -> if (night) 0xffd1dae8 to 0xff344459 else 0xff47596e to 0xffecf0f6
    }
    IwText(title, ink.toInt(), 11.5f, true, Modifier.background(Color(wash), RoundedCornerShape(7.dp))
        .padding(horizontal = 7.dp, vertical = 3.dp))
}

private class GradeData(val row: JSONObject) {
    val placeholder = row.optBoolean("placeholder")
    val preview = placeholder || row.optBoolean("preview") || row.serviceText("action").isBlank()
    val id = row.optInt("id", -1)
    val selectable = !preview && row.optBoolean("selectable") && id >= 0
    val name = row.serviceText("title")
    val score = row.serviceText("value")
    val hint = row.serviceText("termHint")
    val term = row.serviceText("term").ifBlank { hint }
    val category = row.serviceText("attribute").ifBlank { row.serviceText("category") }
        .ifBlank { row.serviceText("courseAttribute") }
    val badge = category.ifBlank { if (preview) "核对中" else "" }
    val credit = row.serviceText("credit")
    val point = row.serviceText("point")
    val flag = row.serviceText("flag").takeUnless {
        it == score || it == category || hint.endsWith(it)
    }.orEmpty()
    val details = buildList {
        if (credit.isNotBlank()) add(credit + " 学分")
        if (point.isNotBlank()) add("绩点 " + point)
        if (flag.isNotBlank()) add(flag)
    }.joinToString(" · ")
    val spokenTerm = if (hint != term && " · " in hint && !hint.endsWith("学期"))
        serviceLabel(term, hint.substringAfterLast(" · ")) else term
    val label = serviceLabel(name, spokenTerm, "成绩 " + score, category, details,
        row.serviceText("creditPoint").let { if (it.isEmpty()) "" else "学分绩点 " + it },
        if (preview) "正在核对" else "查看分项得分")
}

@Composable
private fun GradeSurface(ui: NativeUI, grade: GradeData) {
    when {
        grade.placeholder -> Canvas(Modifier.fillMaxSize().clearAndSetSemantics {}) {
            val ink = Color(ui.muted).copy(alpha = if (ui.night()) .19f else .13f)
            val inset = 12.dp.toPx()
            val width = (size.width - inset * 2).coerceAtLeast(0f)
            for ((i, fraction) in listOf(.92f, .61f, .39f, .76f).withIndex()) {
                drawRoundRect(ink, Offset(inset, inset + i * 26.dp.toPx()),
                    Size(width * fraction, if (i == 2) 19.dp.toPx() else 12.dp.toPx()), CornerRadius(5.dp.toPx()))
            }
        }
        grade.preview -> Box(Modifier.fillMaxSize().semantics { contentDescription = grade.label })
        else -> ServiceButton(ui, grade.row, Modifier.fillMaxSize().semantics { contentDescription = grade.label },
            padding = PaddingValues(0.dp)) { Spacer(Modifier.fillMaxSize()) }
    }
}

@Composable
private fun GradeCheck(ui: NativeUI, grade: GradeData) {
    val on = grade.row.optBoolean("on")
    val ink = if (on) ui.blue else ui.muted
    val label = serviceLabel("绩点试算计入" + grade.name, grade.spokenTerm, "成绩 " + grade.score)
    // The checkbox and the details button are siblings. A model echo can
    // update the check visually but can never submit a second field event.
    Box(Modifier.size(48.dp).clip(CircleShape).semantics { contentDescription = label }
        .toggleable(value = on, enabled = !grade.row.optBoolean("disabled"), role = Role.Checkbox,
            onValueChange = { checked -> ui.field(grade.id, if (checked) "1" else "0") }),
        contentAlignment = Alignment.Center) {
        Box(Modifier.size(23.dp).border(1.5.dp, Color(ink), CircleShape)
            .background(if (on) Color(ink) else Color.Transparent, CircleShape), contentAlignment = Alignment.Center) {
            if (on) IwIcon("check", if (ui.night()) 0xff102442.toInt() else 0xffffffff.toInt(), 16)
        }
    }
}

private const val TITLE = 0
private const val SCORE = 1
private const val META = 2
private const val BADGE = 3
private const val FLAG = 4
private const val TERM = 5
private const val BANDS = 6
private const val SLOTS = BANDS + 2

/** A single measure pass establishes both baselines, including the actual
 * ascent of different scripts and the height of wrapped titles. Backgrounds
 * are measured last and placed first. The check target is above the card. */
@Composable
private fun GradeBands(ui: NativeUI, entries: List<JSONObject>, columns: Int) {
    val grades = entries.map(::GradeData)
    Layout(modifier = Modifier.fillMaxWidth(), content = {
        grades.forEach { grade ->
            Box(Modifier.fillMaxSize()) { GradeSurface(ui, grade) }
            repeat(BANDS) { band ->
                Box(Modifier.clearAndSetSemantics {}) {
                    if (!grade.placeholder) when (band) {
                        TITLE -> Row(horizontalArrangement = Arrangement.spacedBy(3.dp), verticalAlignment = Alignment.CenterVertically) {
                            IwText(grade.name, ui.ink, 14.5f, true, Modifier.weight(1f))
                            if (!grade.preview) IwIcon("chevron-right", ui.muted, 14)
                        }
                        TERM -> if (grade.hint.isNotBlank() || grade.term.isNotBlank()) {
                            val term = grade.hint.ifBlank { grade.term }.replace("第 ", "第\u00a0").replace(" 学期", "\u00a0学期")
                            IwText(term, ui.muted, 11.5f, numeric = true)
                        }
                        SCORE -> IwText(grade.score, ui.statusInk(grade.row, ui.ink), 25, true, numeric = true)
                        BADGE -> ServiceCourseBadge(ui, grade.badge, grade.row.serviceText("gradeKind"))
                        META -> if (grade.credit.isNotBlank() || grade.point.isNotBlank()) {
                            val credit = grade.credit.takeIf { it.isNotBlank() }?.let { "$it 学分" }
                            val points = grade.point.takeIf { it.isNotBlank() }?.let { "绩点 $it" }
                            BoxWithConstraints(Modifier.fillMaxWidth()) {
                                val fields = listOfNotNull(credit, points)
                                if (maxWidth.value < 124f * LocalDensity.current.fontScale) {
                                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                        fields.forEach { IwText(it, ui.muted, 12, numeric = true) }
                                    }
                                } else IwText(fields.joinToString(" · "), ui.muted, 12, numeric = true)
                            }
                        }
                        FLAG -> if (grade.flag.isNotBlank()) IwText(grade.flag, ui.statusInk(grade.row, ui.muted), 12, true)
                    }
                }
            }
            if (grade.selectable) GradeCheck(ui, grade) else Spacer(Modifier.size(0.dp))
        }
    }) { children, constraints ->
        val gap = 10.dp.roundToPx()
        val inset = 11.dp.roundToPx()
        val touch = 48.dp.roundToPx()
        val width = (constraints.maxWidth - (columns - 1) * gap) / columns
        val bands = Array(BANDS) { ServiceRowRules.Band() }
        val spacing = intArrayOf(0, 5.dp.roundToPx(), 4.dp.roundToPx(), 6.dp.roundToPx(),
            4.dp.roundToPx(), 4.dp.roundToPx())
        val baselines = Array(grades.size) { IntArray(BANDS) }
        val texts = grades.mapIndexed { index, grade ->
            List(BANDS) { band ->
                val reserve = if (band == SCORE && grade.selectable) touch else 0
                val limit = ServiceRowRules.textWidth(width, inset, reserve)
                val text = children[index * SLOTS + 1 + band].measure(Constraints(maxWidth = limit))
                val baseline = text[FirstBaseline].takeUnless { it == AlignmentLine.Unspecified } ?: 0
                baselines[index][band] = baseline
                bands[band].include(text.height, baseline)
                text
            }
        }
        if (grades.any { it.selectable }) bands[SCORE].minimum(touch)
        var cursor = inset
        repeat(BANDS) { band ->
            cursor = bands[band].place(cursor, spacing[band])
        }
        val height = maxOf(cursor + inset, 117.dp.roundToPx(), constraints.minHeight).coerceAtMost(constraints.maxHeight)
        val surfaces = grades.indices.map { children[it * SLOTS].measure(Constraints.fixed(width, height)) }
        val checks = grades.indices.map { children[it * SLOTS + SLOTS - 1].measure(Constraints(maxWidth = width)) }
        layout(constraints.maxWidth, height) {
            grades.indices.forEach { i ->
                val x = i * (width + gap)
                surfaces[i].placeRelative(x, 0)
                texts[i].forEachIndexed { band, text -> text.placeRelative(x + inset, bands[band].baseline - baselines[i][band]) }
                if (grades[i].selectable) {
                    val y = bands[SCORE].center(checks[i].height)
                    checks[i].placeRelative(x + width - checks[i].width, y)
                }
            }
        }
    }
}
