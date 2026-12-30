package app.guanke.campus

import androidx.compose.foundation.background
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.ui.geometry.Offset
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
import androidx.compose.ui.layout.LastBaseline
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import ui.feice.mochi.basic.MochiButton
import ui.feice.mochi.basic.MochiButtonDefaults
import ui.feice.mochi.basic.MochiButtonStyle
import ui.feice.mochi.anim.LocalMochiReduceMotion
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween

// Decide using the actual viewport and scaled glyphs. The two fields stay
// independent even if a real programme, place or name contains a middle dot.
@Composable internal fun DashPair(
    a: String, b: String, leftSize: Int, rightSize: Int,
    extra: Dp = 0.dp, spread: Boolean = true,
    first: @Composable () -> Unit, second: @Composable () -> Unit
) {
    if (a.isBlank() || b.isBlank()) {
        if (a.isNotBlank()) first()
        if (b.isNotBlank()) second()
        return
    }
    val measure = rememberTextMeasurer()
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        fun width(label: String, size: Int) = measure.measure(
            text = label, softWrap = false,
            style = TextStyle(fontSize = size.sp, fontWeight = FontWeight.SemiBold)
        ).size.width
        val space = with(LocalDensity.current) { (extra + 16.dp).roundToPx() }
        if (width(a, leftSize) + width(b, rightSize) + space <= constraints.maxWidth) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = if (spread) Arrangement.SpaceBetween else Arrangement.spacedBy(12.dp)) {
                Box(Modifier.alignByBaseline()) { first() }
                Box(Modifier.alignByBaseline()) { second() }
            }
        } else Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            first()
            second()
        }
    }
}

@Composable internal fun DashboardCenters(
    ui: NativeUI, tab: String, rows: List<JSONObject>, split: Boolean, width: Dp
) {
    fun find(key: String) = rows.firstOrNull { it.ds("rowKey") == key }
    val personal = tab == "me"
    val tailKeys = if (personal) setOf("profile-settings", "profile-links") else setOf("school-major", "school-services")
    val summary = find("profile-term")
    val report = find("profile-report")
    val main: @Composable () -> Unit = {
        Column(verticalArrangement = Arrangement.spacedBy(13.dp)) {
            rows.forEach { row ->
                when (row.ds("rowKey")) {
                    in tailKeys, "profile-brand" -> Unit
                    "profile-account" -> DashboardAccount(ui, row)
                    "profile-term" -> {
                        DashboardSemester(ui, row, find("profile-stats"))
                        val fallback = row.ds("reportAction")
                        if (report != null && report.ds("action").isNotEmpty()) {
                            CenterEntry(ui, report, Modifier.dashPanel(ui))
                        } else if (fallback.isNotEmpty()) {
                            IwAction(ui, "学期报告", "chart-column", Modifier.fillMaxWidth()) { ui.send(fallback) }
                        }
                    }
                    "profile-stats", "profile-report" -> if (summary == null) ServiceCell(ui, row)
                    "profile-tools" -> CenterGroup(ui, row, width, true)
                    "school-overview" -> SchoolOverview(ui, row, width)
                    "school-trend" -> SchoolTrend(ui, row)
                    "school-tasks" -> CenterGroup(ui, row, width, false)
                    else -> ServiceCell(ui, row)
                }
            }
        }
    }
    val rest: @Composable () -> Unit = {
        Column(verticalArrangement = Arrangement.spacedBy(15.dp)) {
            rows.filter { it.ds("rowKey") in tailKeys }.forEach { row ->
                when (row.ds("rowKey")) {
                    "school-major", "school-services" -> CenterGroup(ui, row, width, true)
                    else -> CenterGroup(ui, row, width, false)
                }
            }
        }
    }
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(15.dp)) {
        if (split) Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(22.dp)) {
            Box(Modifier.weight(1f)) { main() }
            Box(Modifier.weight(1f)) { rest() }
        } else {
            main()
            rest()
        }
        find("profile-brand")?.let { brand ->
            IwText(brand.ds("title"), ui.muted, 12, modifier = Modifier.fillMaxWidth().padding(vertical = 6.dp),
                align = TextAlign.Center)
        }
    }
}

@Composable private fun CenterGroup(ui: NativeUI, item: JSONObject, width: Dp, shortcuts: Boolean) {
    val choices = item.dRows()
    if (choices.isEmpty()) return
    val first = choices.first()
    val title = item.ds("title")
    val schoolTiles = item.ds("rowKey") in setOf("school-major", "school-services")
    val sync = first.ds("sub").takeIf {
        item.ds("rowKey") == "profile-tools" && first.ds("action") == "syncPanel" &&
            it !in listOf("同步课表和调停课", "已同步")
    }.orEmpty()
    Column(verticalArrangement = Arrangement.spacedBy(9.dp)) {
        DashPair(title, sync, 16, 12, first = {
            IwText(title, ui.ink, 16, true, Modifier.padding(start = 3.dp).semantics { heading() })
        }, second = { IwText(sync, ui.muted, 12) })
        Column(Modifier.fillMaxWidth().dashPanel(ui)) {
            if (shortcuts) {
                val room = width / LocalDensity.current.fontScale
                val columns = minOf(choices.size, DashboardRules.columns(room.value, true))
                choices.chunked(columns).forEach { group ->
                    Row(Modifier.fillMaxWidth().padding(3.dp)) {
                        group.forEach { entry ->
                            val label = entry.ds("title")
                            val sub = entry.ds("sub")
                            val value = entry.ds("value")
                            val action = entry.ds("action")
                            val icon = if (action == "syncPanel") "refresh-cw" else entry.ds("glyph")
                            Column(Modifier.weight(1f).clip(RoundedCornerShape(16.dp))
                                .dashTap(ui, action, dashJoin(label, sub, value))
                                .padding(horizontal = 2.dp, vertical = if (schoolTiles) 7.dp else 10.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                IwTile(ui, icon, entry.optInt("tone"), 37)
                                IwText(label, ui.ink, 12.5f, align = TextAlign.Center)
                                if (value.isNotEmpty() && value != sub) IwText(value, ui.blue, 12, true, align = TextAlign.Center)
                            }
                        }
                        repeat(columns - group.size) { Spacer(Modifier.weight(1f)) }
                    }
                }
            } else choices.forEachIndexed { i, entry ->
                if (i > 0) DashRule(ui, 54.dp)
                CenterEntry(ui, entry)
            }
        }
    }
}

@Composable private fun CenterEntry(ui: NativeUI, item: JSONObject, modifier: Modifier = Modifier) {
    val title = item.ds("title")
    val sub = item.ds("sub")
    val value = item.ds("value")
    val action = item.ds("action")
    Row(modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp))
        .dashTap(ui, action, dashJoin(title, sub, value)).heightIn(min = 54.dp)
        .padding(horizontal = 13.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        IwTile(ui, item.ds("glyph"), item.optInt("tone"), 31)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            DashPair(title, value, 15, 13, first = { IwText(title, ui.ink, 15, true) },
                second = { IwText(value, ui.statusInk(item, ui.muted), 13, true) })
            if (sub.isNotEmpty()) IwText(sub, ui.muted, 12.5f)
        }
        if (action.isNotEmpty()) IwIcon("chevron-right", ui.muted, 15)
    }
}

private val maskedAccount = Regex("•••• [0-9]{4}")

@Composable private fun DashboardAccount(ui: NativeUI, item: JSONObject) {
    val guest = item.optBoolean("guest")
    val name = item.ds("title")
    val status = item.ds("status")
    val number = item.ds("studentNumber").takeIf { !guest && it.length in 8..13 && it.all { ch -> ch in '0'..'9' } }.orEmpty()
    val tail = if (number.isNotEmpty()) "学号 $number" else item.ds("accountTail").takeIf { !guest && maskedAccount.matches(it) }.orEmpty()
    val sub = item.ds("sub")
    val action = item.ds("action")
    val caption = item.ds("value")
    val edit = item.ds("editAction")
    val fields = listOf("学院" to item.ds("college"), "专业" to item.ds("major"),
        "年级" to item.ds("yearLabel"), "班级" to item.ds("classLabel"))
    val measure = rememberTextMeasurer()
    val density = LocalDensity.current
    BoxWithConstraints(Modifier.fillMaxWidth().dashFocus(ui).padding(horizontal = 16.dp, vertical = 14.dp)) {
        val maxManageWidth = maxOf(48.dp, maxWidth - 78.dp)
        val canManage = action.isNotEmpty() && caption.isNotEmpty()
        val nameWidth = measure.measure(name, style = TextStyle(fontSize = 20.sp, fontWeight = FontWeight.Bold)).size.width
        val captionWidth = measure.measure(caption, style = TextStyle(fontSize = 13.sp, fontWeight = FontWeight.Bold)).size.width
        val room = constraints.maxWidth - with(density) { 66.dp.roundToPx() }
        val compact = canManage && !guest && room - captionWidth < maxOf(nameWidth, with(density) { 125.dp.roundToPx() }) +
            with(density) { 48.dp.roundToPx() }
        val manageWidth = with(density) { if (compact) 54.dp.roundToPx() else captionWidth + 48.dp.roundToPx() }
        val stack = room - (if (canManage) manageWidth else 0) < maxOf(nameWidth, with(density) { 92.dp.roundToPx() })
        val identity: @Composable () -> Unit = {
            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                IwText(name, -1, 20, true, Modifier.semantics { heading() })
                DashPair(status, tail, 13, 13, spread = false,
                    first = { IwText(status, 0xffedf5ff.toInt(), 12.5f) },
                    second = {
                        IwText(tail, 0xffedf5ff.toInt(), 12.5f,
                            modifier = Modifier.clearAndSetSemantics { contentDescription = if (number.isEmpty()) "教务账号尾号 " + tail.takeLast(4) else "学号 " + number.toList().joinToString(" ") },
                            numeric = true)
                    })
                if (sub.isNotEmpty()) IwText(sub, 0xffedf5ff.toInt(), 12.5f)
            }
        }
        Column(Modifier.fillMaxWidth()) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Box(Modifier.size(54.dp).clip(CircleShape)
                    .dashTap(ui, edit, if (guest) "自定义头像" else "编辑头像和个人信息")) {
                    val custom = item.optBoolean("customAvatar") && item.ds("glyph").isNotEmpty()
                    if (custom) Box(Modifier.size(50.dp).background(Color(ui.pale(item.optInt("tone"))), CircleShape),
                        contentAlignment = Alignment.Center) {
                        IwIcon(item.ds("glyph"), ui.front(item.optInt("tone")), 30)
                    } else Box(Modifier.size(50.dp).clip(CircleShape)) { BrandImage(50.dp) }
                    if (edit.isNotEmpty()) Box(Modifier.align(Alignment.BottomEnd).size(22.dp)
                        .background(Color.White, CircleShape), contentAlignment = Alignment.Center) {
                        IwIcon("pencil", 0xff1655af.toInt(), 13)
                    }
                }
                if (stack) Spacer(Modifier.weight(1f)) else Box(Modifier.weight(1f)) { identity() }
                if (canManage) {
                    val style = MochiButtonStyle.Glass
                    // Glass samples the page behind the card. Give both account states
                    // a light surface and dark ink, even over the dark-mode backdrop.
                    val tint = 0xff124da6.toInt()
                    MochiButton(onClick = { ui.send(action) }, style = style, minHeight = 44.dp, cornerRadius = 22.dp,
                        modifier = Modifier.widthIn(max = maxManageWidth)
                            .semantics { contentDescription = caption },
                        behavior = MochiButtonDefaults.behavior(yieldToScroll = true).campusPress(),
                        colors = MochiButtonDefaults.colors(style).copy(
                            container = Color.White.copy(alpha = .97f), content = Color(tint)),
                        contentPadding = PaddingValues(horizontal = if (compact) 12.dp else 11.dp, vertical = 8.dp)) {
                        if (compact) IwIcon("user-round", tint, 20)
                        else {
                            IwText(caption, tint, 13, true, Modifier.weight(1f, fill = false))
                            IwIcon("chevron-right", tint, 14)
                        }
                    }
                }
            }
            if (stack) {
                Spacer(Modifier.height(8.dp))
                identity()
            }
            if (!guest && fields.any { it.second.isNotEmpty() }) {
                Spacer(Modifier.height(10.dp))
                DashRule(ui, light = true)
                fields.chunked(2).forEach { pair ->
                    val (a, b) = pair
                    if (a.second.isNotEmpty() || b.second.isNotEmpty()) {
                        Spacer(Modifier.height(7.dp))
                        DashPair(a.second, b.second, 14, 14, extra = 70.dp * density.fontScale,
                            first = { IdentityField(a) }, second = { IdentityField(b) })
                    }
                }
            }
        }
    }
}

@Composable private fun IdentityField(field: Pair<String, String>) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        IwText(field.first, 0xffd9eaff.toInt(), 12, modifier = Modifier.alignByBaseline())
        IwText(field.second, -1, 13.5f, true, Modifier.alignByBaseline())
    }
}

internal fun dashboardSpoken(value: String): String = DashboardRules.spokenValue(value)

@Composable private fun SchoolOverview(ui: NativeUI, item: JSONObject, width: Dp) {
    val metrics = item.dRows()
    val hint = item.ds("sub")
    val progress = item.optDouble("progress", -1.0)
    val required = metrics.getOrNull(2)?.ds("required").orEmpty().takeUnless { it == "—" }.orEmpty()
    val measure = rememberTextMeasurer()
    val density = LocalDensity.current
    val room = with(density) { ((width - 50.dp) / 3).roundToPx() }
    val labelStyle = TextStyle(fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
    val valueStyle = TextStyle(fontSize = 22.sp, fontWeight = FontWeight.SemiBold, fontFeatureSettings = "tnum")
    val stack = metrics.any {
        measure.measure(it.ds("title"), style = labelStyle, softWrap = false).size.width > room ||
            measure.measure(it.ds("value"), style = valueStyle, softWrap = false).size.width > room
    }
    Column(Modifier.fillMaxWidth().dashFocus(ui).padding(horizontal = 17.dp, vertical = 13.dp),
        verticalArrangement = Arrangement.spacedBy(9.dp)) {
        DashPair(item.ds("title"), hint, 17, 12,
            first = { IwText(item.ds("title"), -1, 17, true, Modifier.semantics { heading() }) },
            second = { IwText(hint, 0xffeaf3ff.toInt(), 12) })
        if (stack) {
            metrics.forEach { SchoolMeasure(ui, it, true) }
        } else Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            metrics.forEach { metric ->
                Box(Modifier.weight(1f).alignBy(LastBaseline)) { SchoolMeasure(ui, metric, false) }
            }
        }
        if (required.isNotBlank()) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                if (progress.isFinite() && progress >= 0) Box(Modifier.weight(1f)) {
                    DashProgress(progress, 0xff93f4dc.toInt(), light = true)
                }
                IwText("毕业要求 $required 学分", 0xffeaf3ff.toInt(), 12, numeric = true)
            }
        }
    }
}

@Composable private fun SchoolMeasure(ui: NativeUI, item: JSONObject, stack: Boolean) {
    val title = item.ds("title")
    val amount = item.ds("value").ifBlank { "—" }
    val reduced = LocalMochiReduceMotion.current == true
    val reveal = remember { Animatable(1f) }
    var previous by remember { mutableStateOf(amount) }
    LaunchedEffect(amount, reduced) {
        if (!reduced && previous != amount) {
            previous = amount
            reveal.snapTo(.74f)
            reveal.animateTo(1f, tween(180))
        } else {
            previous = amount
            reveal.snapTo(1f)
        }
    }
    val number: @Composable () -> Unit = {
        Box(Modifier.graphicsLayer {
            alpha = reveal.value
            translationY = (1f - reveal.value) * 8.dp.toPx()
        }) { IwText(amount, -1, 22, true, numeric = true) }
    }
    Column(Modifier.fillMaxWidth().dashTap(ui, item.ds("action"), "查看$title").semantics(mergeDescendants = true) {
        contentDescription = dashJoin(title, dashboardSpoken(amount))
    }.heightIn(min = 48.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterVertically)) {
        val caption: @Composable () -> Unit = {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                IwText(title, 0xffedf5ff.toInt(), 13, false, Modifier.weight(1f, fill = false))
            }
        }
        if (stack) DashPair(title, amount, 13, 22, first = caption, second = number)
        else {
            caption()
            number()
        }
    }
}

@Composable private fun SchoolTrend(ui: NativeUI, item: JSONObject) {
    val points = item.dRows().mapNotNull { term ->
        term.ds("value").toFloatOrNull()?.takeIf { it.isFinite() }?.let { term to it }
    }
    if (points.size < 2) return
    val title = item.ds("title")
    val action = item.ds("action")
    val low = points.minOf { it.second }
    val high = points.maxOf { it.second }
    val middle = (low + high) / 2f
    val range = (high - low).coerceAtLeast(1f)
    val spoken = points.joinToString("，") { it.first.ds("title") + " " + it.first.ds("value") }
    Column(Modifier.fillMaxWidth().dashPanel(ui).dashTap(ui, action, "查看$title")
        .semantics(mergeDescendants = true) { contentDescription = dashJoin(title, spoken) }
        .padding(horizontal = 13.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IwText(title, ui.ink, 16, true, Modifier.weight(1f))
            if (action.isNotBlank()) IwIcon("chevron-right", ui.blue, 16)
        }
        BoxWithConstraints(Modifier.fillMaxWidth()) {
            val column = DashboardRules.chartColumn(maxWidth.value, 64f * LocalDensity.current.fontScale, points.size).dp
            val scroll = rememberScrollState(initial = Int.MAX_VALUE)
            Column(Modifier.horizontalScroll(scroll).width(column * points.size),
                verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row {
                    points.forEach { (term, _) ->
                        IwText(term.ds("value"), ui.blue, 13, true, Modifier.width(column), align = TextAlign.Center, numeric = true)
                    }
                }
                Canvas(Modifier.fillMaxWidth().height(42.dp)) {
                    val step = size.width / points.size
                    var previous: Offset? = null
                    points.forEachIndexed { index, (_, value) ->
                        val point = Offset((index + .5f) * step, size.height * (.5f - .74f * (value - middle) / range))
                        previous?.let { drawLine(Color(ui.blue), it, point, 2.dp.toPx()) }
                        drawCircle(Color(ui.blue), 3.5.dp.toPx(), point)
                        previous = point
                    }
                }
                Row {
                    points.forEach { (term, _) ->
                        IwText(term.ds("sub").ifBlank { term.ds("title") }, ui.muted, 12,
                            modifier = Modifier.width(column), align = TextAlign.Center)
                    }
                }
            }
        }
    }
}

// In a report the sheet's selected term, not the active profile term,
// owns both the dates and the totals. The statistics never open a report.
@Composable internal fun DashboardSemester(ui: NativeUI, item: JSONObject, stats: JSONObject?) {
    val title = item.ds("title")
    val sub = item.ds("sub")
    val action = item.ds("action")
    val label = item.ds("value")
    val week = item.ds("week")
    val remaining = item.ds("remaining")
    val choices = stats?.dRows().orEmpty()
    Column(Modifier.fillMaxWidth().dashPanel(ui).padding(horizontal = 15.dp, vertical = 13.dp),
        verticalArrangement = Arrangement.spacedBy(9.dp)) {
        val copy: @Composable () -> Unit = {
            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                IwText(title, ui.ink, 16, true, Modifier.semantics { heading() })
                if (sub.isNotEmpty()) IwText(sub, ui.muted, 12, numeric = true)
            }
        }
        if (action.isEmpty()) copy()
        else if (LocalDensity.current.fontScale >= 1.45f) {
            copy()
            IwAction(ui, label, "chevron-down") { ui.send(action) }
        } else Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Box(Modifier.weight(1f)) { copy() }
            IwAction(ui, label, "chevron-down") { ui.send(action) }
        }
        if (week.isNotEmpty() || remaining.isNotEmpty()) {
            DashPair(week, remaining, 14, 14, first = { IwText(week, ui.blue, 14, true, numeric = true) },
                second = { IwText(remaining, ui.muted, 14, true, numeric = true) })
        }
        DashProgress(item.optDouble("progress", -1.0), ui.blue)
        if (choices.isNotEmpty()) {
            BoxWithConstraints(Modifier.fillMaxWidth()) {
                val room = maxWidth / LocalDensity.current.fontScale
                val columns = minOf(choices.size, DashboardRules.columns(room.value, false))
                Column(verticalArrangement = Arrangement.spacedBy(7.dp)) {
                    choices.chunked(columns).forEach { group ->
                        ServiceStatsBand(ui, group, columns, false, false)
                    }
                }
            }
            val note = stats?.ds("sub").orEmpty().ifEmpty {
                if (item.ds("reportAction").isNotEmpty()) "按课表计划统计，不代表实际出勤" else ""
            }
            if (note.isNotEmpty()) IwText(note, ui.muted, 11.5f, modifier = Modifier.fillMaxWidth(), align = TextAlign.Center)
        }
    }
}
