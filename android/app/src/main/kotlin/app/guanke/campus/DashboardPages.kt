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
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.*
import org.json.JSONObject
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.tween
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.CubicBezierEasing
import ui.feice.mochi.anim.LocalMochiReduceMotion
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.lazy.*
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.StrokeCap

internal fun JSONObject.ds(key: String) = if (isNull(key)) "" else optString(key).trim()
internal fun JSONObject.dRows(key: String = "choices"): List<JSONObject> {
    val array = optJSONArray(key) ?: return emptyList()
    return (0 until array.length()).mapNotNull { array.optJSONObject(it) }
}

internal fun dashJoin(vararg values: String) = values.filter { it.isNotBlank() }.joinToString("，")

@Composable internal fun Modifier.dashTap(ui: NativeUI, action: String, spoken: String): Modifier =
    if (action.isBlank()) this else iwTap(spoken) { ui.send(action) }

internal fun Modifier.dashPanel(ui: NativeUI, radius: Dp = 20.dp): Modifier =
    clip(RoundedCornerShape(radius)).background(Color(ui.card))

internal fun Modifier.dashFocus(ui: NativeUI): Modifier =
    clip(RoundedCornerShape(24.dp)).background(Brush.linearGradient(
        if (ui.night()) listOf(Color(0xff144987), Color(0xff293e8c), Color(0xff42356f))
        else listOf(Color(0xff1162c8), Color(0xff2455c2), Color(0xff4b44af))
    ))

@Composable internal fun DashRule(ui: NativeUI, indent: Dp = 0.dp, light: Boolean = false) {
    val tint = if (light) Color.White.copy(alpha = .24f) else Color(ui.muted).copy(alpha = .18f)
    Spacer(Modifier.padding(start = indent).fillMaxWidth().height(1.dp).background(tint))
}

@Composable internal fun DashProgress(value: Double, color: Int, light: Boolean = false) {
    if (!value.isFinite() || value < 0) return
    val share = value.coerceAtMost(1.0).toFloat()
    val reduced = LocalMochiReduceMotion.current == true
    val painted by animateFloatAsState(share, tween(if (reduced) 0 else 200,
        easing = CubicBezierEasing(.22f, .72f, .2f, 1f)), label = "semester progress")
    val tint = Color(color)
    Canvas(Modifier.fillMaxWidth().height(6.dp).semantics {
        progressBarRangeInfo = ProgressBarRangeInfo(share, 0f..1f)
    }) {
        val track = if (light) Color.White.copy(alpha = .22f) else tint.copy(alpha = .13f)
        val end = (size.width - size.height).coerceAtLeast(0f)
        val start = Offset(size.height / 2, size.height / 2)
        drawLine(track, start, start.copy(x = start.x + end), size.height, StrokeCap.Round)
        if (painted > 0f) drawLine(tint, start, start.copy(x = start.x + end * painted), size.height, StrokeCap.Round)
    }
}

// Header buttons own the side lanes only. With a narrow split window the
// whole title moves below the dock, never underneath its centre controls.
@Composable internal fun DashboardPage(ui: NativeUI, model: JSONObject, modifier: Modifier, bottom: Dp, wide: Boolean) {
    val tab = model.ds("tab")
    val home = model.optJSONObject("home")
    val rows = model.dRows("rows")
    val scale = LocalDensity.current.fontScale
    val overview = tab == "agenda" && home != null
    val primary = rememberLazyListState()
    val secondary = rememberLazyListState()
    BoxWithConstraints(modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
        val split = DashboardRules.split(maxWidth.value, scale)
        val limit = if (split) 1230.dp else 760.dp
        val inset = if (split) 24.dp else if (maxWidth < 362.dp) 12.dp else 16.dp
        val width = minOf(limit, maxWidth) - inset * 2
        val dockSpace = 420.dp
        val side = (width - dockSpace) / 2
        val beside = DashboardRules.besideDock(wide, side.value, scale)
        val dockHeight = if (wide) 72.dp else 0.dp
        val gap = if (split) 22.dp else 0.dp
        val contentWidth = if (split) (width - gap) / 2 else width
        val compact = contentWidth < 306.dp * scale
        val padding = PaddingValues(top = 8.dp, bottom = bottom + 20.dp)
        val listSpace = Arrangement.spacedBy(12.dp)
        val syncLabel = home?.ds("sync").orEmpty().ifBlank { "同步课表" }
        val toolbarWidth = if (beside) side else width - 130.dp * scale
        val iconMode = toolbarWidth < (115 + syncLabel.length * 15).dp * scale
        val title: @Composable () -> Unit = {
            DashboardHeader(ui, model, rows, home, beside, iconMode, syncLabel)
        }
        Column(Modifier.widthIn(max = limit).fillMaxSize().padding(horizontal = inset)) {
            if (beside) title() else if (wide) Spacer(Modifier.height(dockHeight))
            if (overview) {
                val warnings = rows.filter { it.ds("type") == "warning" }
                val body = rows.filterNot { it.ds("type") == "warning" }
                val expanded = home.optBoolean("expanded")
                val timeline = if (split) secondary else primary
                var expanding by remember { mutableStateOf(false) }
                // Keep scroll offsets on countdown ticks, grade refresh and pagination.
                // Only the user's open action should reveal the filters.
                LaunchedEffect(expanded) {
                    if (expanded && expanding) {
                        expanding = false
                        withFrameNanos { }
                        val index = timeline.layoutInfo.visibleItemsInfo.firstOrNull { it.key == "plans" }?.index
                        if (index != null) {
                            val offset = -timeline.layoutInfo.viewportSize.height / 5
                            if (ui.motion()) timeline.animateScrollToItem(index, offset)
                            else timeline.scrollToItem(index, offset)
                        }
                    }
                }
                val plans: LazyListScope.() -> Unit = {
                    item("today") { DashboardToday(ui, home, compact) }
                    item("plans") {
                        DashboardPlanActions(ui, model, expanded, compact) {
                            expanding = !expanded
                            ui.send("homePlans")
                        }
                    }
                    if (expanded) {
                        itemsIndexed(body, key = { i, row -> "agenda:$i:" + row.ds("action") }) { _, row ->
                            val motion = if (ui.motion()) Modifier.animateItem() else Modifier
                            Box(motion.fillMaxWidth()) { DashboardAgendaRow(ui, row, compact) }
                        }
                    }
                }
                Row(Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(gap)) {
                    LazyColumn(Modifier.weight(1f).fillMaxHeight(), state = primary,
                        contentPadding = padding, verticalArrangement = listSpace) {
                        item("intro") {
                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                if (!beside) title()
                                DashboardDate(ui, home, iconMode, syncLabel)
                            }
                        }
                        items(warnings) { ServiceCell(ui, it) }
                        home.optJSONObject("notice")?.takeIf {
                            it.ds("title").isNotEmpty() && it.ds("action").isNotEmpty()
                        }?.let { notice -> item("notice") { DashboardNotice(ui, notice) } }
                        home.optJSONObject("hero")?.let { hero ->
                            item("hero") { DashboardFocus(ui, hero, compact) }
                        }
                        item("metrics") { DashboardMetrics(ui, home.dRows("metrics"), compact, contentWidth) }
                        if (!split) plans()
                    }
                    if (split) LazyColumn(Modifier.weight(1f).fillMaxHeight(), state = secondary,
                        contentPadding = padding, verticalArrangement = listSpace, content = plans)
                }
            } else {
                LazyColumn(Modifier.fillMaxSize(), state = primary, contentPadding = padding,
                    verticalArrangement = listSpace) {
                    if (!beside) item("title") { title() }
                    item("centers") { DashboardCenters(ui, tab, rows, split, contentWidth) }
                }
            }
        }
    }
}

@Composable private fun DashboardHeader(
    ui: NativeUI, model: JSONObject, rows: List<JSONObject>, home: JSONObject?,
    beside: Boolean, iconMode: Boolean, syncLabel: String
) {
    val title = home?.ds("greeting").orEmpty().ifBlank { model.ds("title") }
    val sync = home?.ds("syncAction").orEmpty()
    val action = model.ds("action")
    val directory = rows.any { it.ds("rowKey") == "school-services" && it.ds("action") == action }
    Row(Modifier.fillMaxWidth().heightIn(min = if (beside) 72.dp else 48.dp),
        verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            IwText(title, ui.ink, if (beside) 26 else 23, true, Modifier.semantics { heading() })
            if (home == null && model.ds("sub").isNotBlank()) IwText(model.ds("sub"), ui.muted, 12)
        }
        if (beside) Spacer(Modifier.width(420.dp))
        val lane = if (beside) Modifier.weight(1f) else Modifier
        Box(lane, contentAlignment = Alignment.CenterEnd) {
            if (home != null) {
                IwBar(ui) {
                    if (sync.isNotEmpty() && sync != home.optJSONObject("hero")?.ds("action")) {
                        IwAction(ui, syncLabel, if (home.optBoolean("busy")) "hourglass" else "refresh-cw",
                            iconOnly = iconMode || home.ds("sync").isEmpty()) { ui.send(sync) }
                    }
                    IwAction(ui, "设置", "settings-2", iconOnly = true) { ui.send("settings") }
                }
            } else if (action.isNotEmpty() && !directory) {
                IwAction(ui, model.ds("actionLabel"), "search", iconOnly = iconMode) { ui.send(action) }
            }
        }
    }
}

@Composable private fun DashboardDate(ui: NativeUI, home: JSONObject, iconMode: Boolean, sync: String) {
    val day = home.ds("dateLabel")
    val week = home.ds("weekLabel")
    val term = home.ds("term")
    val showState = iconMode && home.ds("sync").isNotEmpty() && home.ds("syncAction") != home.optJSONObject("hero")?.ds("action")
    DashPair(day, week, 14, 13, spread = false,
        first = { IwText(day, ui.muted, 14, numeric = true) },
        second = { IwText(week, ui.blue, 13, true) })
    if (term.isNotEmpty() || showState) DashPair(term, if (showState) sync else "", 12, 12,
        first = { IwText(term, ui.muted, 12) },
        second = { IwText(sync, ui.blue, 12, true) })
}

@Composable private fun DashboardNotice(ui: NativeUI, notice: JSONObject) {
    val source = notice.ds("source")
    val headline = notice.ds("title")
    val date = notice.ds("date")
    Row(Modifier.fillMaxWidth().dashPanel(ui, 16.dp)
        .dashTap(ui, notice.ds("action"), dashJoin(source, date, headline, "查看全部通知"))
        .heightIn(min = 52.dp).padding(horizontal = 12.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                IwIcon("bell", ui.blue, 15)
                DashPair(source, date, 12, 12, spread = false,
                    first = { IwText(source, ui.blue, 12, true) },
                    second = { IwText(date, ui.muted, 12, numeric = true) })
            }
            IwText(headline, ui.ink, 14)
        }
        IwIcon("chevron-right", ui.muted, 15)
    }
}

@Composable private fun DashboardFocus(ui: NativeUI, hero: JSONObject, compact: Boolean) {
    val phase = hero.ds("label")
    val title = hero.ds("name")
    val countdown = hero.ds("countdown")
    val whenText = hero.ds("time")
    val where = listOf(hero.ds("room"), hero.ds("campus")).filter { it.isNotEmpty() }.joinToString(" · ")
    val kind = if (hero.optBoolean("event")) hero.ds("kind") else hero.ds("teacher")
    val hint = hero.ds("hint")
    val login = hero.ds("state") == "login"
    val motion = if (ui.motion()) Modifier.animateContentSize(tween(190)) else Modifier
    Box(Modifier.fillMaxWidth().dashFocus(ui)
        .dashTap(ui, hero.ds("action"), dashJoin(phase, countdown, title, kind, whenText, where, hint))
        .then(motion)) {
        IwIcon(if (login) "graduation-cap" else if (hero.optBoolean("event")) "calendar-days" else "clock-3",
            0x16ffffff, 140, Modifier.align(Alignment.BottomEnd).offset(30.dp, 36.dp))
        Column(Modifier.fillMaxWidth().padding(if (compact) 15.dp else 18.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)) {
            DashPair(phase, countdown, 14, 14, first = { IwText(phase, -1, 14, true) },
                second = { IwText(countdown, -1, 14, true, numeric = true) })
            if (title.isNotEmpty()) IwText(title, -1, if (compact) 21 else 23, true)
            if (kind.isNotEmpty()) FocusDetail(if (hero.optBoolean("event")) "calendar-days" else "user-round", kind)
            if (whenText.isNotEmpty() || where.isNotEmpty()) {
                DashPair(whenText, where, 14, 14, extra = 48.dp, spread = false,
                    first = { FocusDetail("clock", whenText) }, second = { FocusDetail("map-pin", where) })
            }
            if (hint.isNotEmpty()) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    IwText(hint, -1, 14, login, Modifier.weight(1f, fill = false))
                    if (login) IwIcon("chevron-right", -1, 16)
                }
            }
        }
    }
}

@Composable private fun FocusDetail(icon: String, value: String) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        IwIcon(icon, -1, 16)
        IwText(value, -1, 14, numeric = true)
    }
}

@Composable private fun DashboardMetrics(ui: NativeUI, metrics: List<JSONObject>, compact: Boolean, width: Dp) {
    val hints = DashboardRules.hintsOnly(metrics.map { it.ds("value") }, metrics.map { it.ds("detail") })
    val density = LocalDensity.current
    val measure = rememberTextMeasurer()
    val inset = if (compact) 10.dp else 13.dp
    val room = with(density) { ((width - 10.dp) / 2 - inset * 2).roundToPx() - 1 }
    val titleRoom = room - with(density) { 34.dp.roundToPx() }
    val titleStyle = TextStyle(fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
    val size = if (compact) 18 else 20
    val style = TextStyle(fontSize = size.sp, lineHeight = (size * 1.36f).sp,
        fontWeight = FontWeight.SemiBold, fontFeatureSettings = "tnum")
    val stack = (compact && density.fontScale > 1.19f) || metrics.any {
        measure.measure(it.ds("title"), style = titleStyle, softWrap = false).size.width > titleRoom
    }
    val columns = if (stack) 1 else 2
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        metrics.chunked(columns).forEach { pair ->
            // An exam name can wrap while its neighbour is just a count.
            // Reserve the same number of lines before the detail in both cards.
            val valueHeight = if (hints || pair.size == 1) 0.dp else with(density) {
                pair.maxOf {
                    measure.measure(it.ds("value").ifEmpty { "—" }, style = style,
                        constraints = Constraints(maxWidth = room.coerceAtLeast(1))).size.height
                }.toDp()
            }
            Row(Modifier.height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                pair.forEach { metric ->
                    val title = metric.ds("title")
                    val value = metric.ds("value").ifEmpty { "—" }
                    val detail = metric.ds("detail")
                    val tone = metric.optInt("tone")
                    val spoken = dashJoin(title, if (value == "—") "暂无数据" else value, detail)
                    Column(Modifier.weight(1f).fillMaxHeight().dashPanel(ui, 17.dp)
                        .dashTap(ui, metric.ds("action"), spoken)
                        .padding(horizontal = inset, vertical = 11.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                            IwTile(ui, metric.ds("glyph"), tone, 26)
                            IwText(title, ui.muted, 13, true)
                        }
                        if (!hints) IwText(value, ui.ink, size, true, Modifier.heightIn(min = valueHeight), numeric = true)
                        if (detail.isNotEmpty()) IwText(detail, ui.muted, if (hints) 13 else 12)
                        DashProgress(metric.optDouble("progress", -1.0), ui.tint(tone))
                    }
                }
                if (pair.size < columns) Spacer(Modifier.weight(1f))
            }
        }
    }
}

@Composable private fun DashboardToday(ui: NativeUI, home: JSONObject, compact: Boolean) {
    val title = if (home.optBoolean("hasEvents")) "今日时间轴" else "课程时间轴"
    val timeline = home.dRows("timeline")
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        if (home.optBoolean("demo") || home.optJSONObject("hero")?.ds("action") == "homeTable") {
            IwText(title, ui.ink, 18, true, Modifier.semantics { heading() })
        } else DashPair(title, "完整课表", 18, 14, extra = 55.dp,
            first = { IwText(title, ui.ink, 18, true, Modifier.semantics { heading() }) },
            second = { IwAction(ui, "完整课表", "calendar-days") { ui.send("homeTable") } })
        Column(Modifier.fillMaxWidth().dashPanel(ui).padding(horizontal = 12.dp, vertical = 5.dp)) {
            if (timeline.isEmpty()) {
                val link = home.ds("emptyAction")
                val headline = home.ds("emptyTitle")
                val sub = home.ds("emptySub")
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp))
                    .dashTap(ui, link, dashJoin(headline, sub)).padding(vertical = 14.dp),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    IwTile(ui, if (link.isEmpty()) "coffee" else "calendar-days", 0, 44)
                    Column(Modifier.weight(1f)) {
                        IwText(headline, ui.ink, 16, true)
                        if (sub.isNotEmpty()) IwText(sub, ui.muted, 13)
                    }
                    if (link.isNotEmpty()) IwIcon("chevron-right", ui.blue, 16)
                }
            } else timeline.forEachIndexed { i, item ->
                DashboardSlot(ui, item, compact, true, i == 0, i == timeline.lastIndex)
            }
        }
    }
}

// A continuous rail only joins today's slots. Expanded agenda items also
// have an independent edit target, never nested inside the detail button.
@Composable private fun DashboardSlot(
    ui: NativeUI, item: JSONObject, compact: Boolean, today: Boolean, first: Boolean, last: Boolean
) {
    val from = item.ds("begin")
    val to = item.ds("end")
    val name = item.ds(if (today) "name" else "title")
    val place = if (today) listOf(if (item.optBoolean("event")) item.ds("kind") else "",
        item.ds("room"), item.ds("campus")).filter { it.isNotEmpty() }.joinToString(" · ") else item.ds("place")
    val state = item.ds("state")
    val tone = item.optInt(if (today) "color" else "tone")
    val active = state == "active" || (item.optBoolean("live") && item.optInt("signal", -1) < 0)
    val ended = state == "ended"
    val raw = item.ds(if (today) "label" else "value")
    val status = when {
        !today && active -> "进行中"
        item.optBoolean("changed") && '调' !in raw && '补' !in raw -> listOf(raw, "变动").filter { it.isNotEmpty() }.joinToString(" · ")
        else -> raw
    }
    val accent = when {
        !today -> if (active) ui.blue else ui.statusInk(item, ui.front(tone))
        active -> ui.front(1)
        state == "next" -> ui.blue
        else -> ui.muted
    }
    val dot = Color(when { ended -> ui.muted; active -> ui.tint(1); state == "next" -> ui.tint(0); else -> ui.tint(tone) })
    val line = Color(ui.muted).copy(alpha = .22f)
    val edit = if (today) "" else item.ds("editAction")
    val stack = compact || status.length > 5 || edit.isNotBlank()
    val ink = if (ended) ui.muted else ui.ink
    val large = LocalDensity.current.fontScale >= 1.5f
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Row(Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).dashTap(ui, item.ds("action"),
            dashJoin(from, to, name, place, status)).heightIn(min = 56.dp),
            verticalAlignment = Alignment.CenterVertically) {
            if (!large) Column(horizontalAlignment = Alignment.CenterHorizontally) {
                IwText(from, ink, 15, true, numeric = true)
                IwText(to, ui.muted, 12, numeric = true)
            }
            Column(Modifier.weight(1f).drawBehind {
                val x = 11.dp.toPx()
                val r = 4.dp.toPx()
                if (!first) drawLine(line, Offset(x, 0f), Offset(x, center.y - r), 1.dp.toPx())
                if (!last) drawLine(line, Offset(x, center.y + r), Offset(x, size.height), 1.dp.toPx())
                drawCircle(dot, r, Offset(x, center.y))
            }.heightIn(min = 56.dp).padding(start = 22.dp, end = 4.dp, top = 10.dp, bottom = 10.dp),
                verticalArrangement = Arrangement.spacedBy(3.dp, Alignment.CenterVertically)) {
                if (large) IwText("$from – $to", ui.muted, 13, true, numeric = true)
                IwText(name, ink, 16, true)
                if (place.isNotBlank()) IwText(place, ui.muted, 13)
                if (stack && status.isNotEmpty()) IwText(status, accent, 12, true)
            }
            if (!stack && status.isNotEmpty()) IwText(status, accent, 12, true)
        }
        if (edit.isNotBlank()) IwAction(ui, "编辑日程，$name", "pencil", iconOnly = true) { ui.send(edit) }
    }
}

@Composable private fun DashboardPlanActions(
    ui: NativeUI, model: JSONObject, expanded: Boolean, compact: Boolean, toggle: () -> Unit
) {
    val add = if (expanded) model.ds("action").ifBlank { "homeAdd" } else "homeAdd"
    val caption = if (expanded) model.ds("actionLabel").ifBlank { "添加安排" } else "添加安排"
    val show: @Composable (Modifier) -> Unit = { mod ->
        IwAction(ui, if (expanded) "收起安排" else "全部安排", if (expanded) "chevron-up" else "chevron-down",
            mod.semantics { stateDescription = if (expanded) "已展开" else "已收起" }, onClick = toggle)
    }
    if (compact) Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        show(Modifier.fillMaxWidth())
        IwAction(ui, caption, "plus", Modifier.fillMaxWidth(), primary = true) { ui.send(add) }
    } else Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        show(Modifier.weight(1f))
        IwAction(ui, caption, "plus", Modifier.weight(1f), primary = true) { ui.send(add) }
    }
}

@Composable private fun DashboardAgendaRow(ui: NativeUI, row: JSONObject, compact: Boolean) {
    when (row.ds("type")) {
        "strip" -> ServiceChoices(ui, row)
        "agendaSlot" -> Box(Modifier.fillMaxWidth().dashPanel(ui, 16.dp).padding(horizontal = 12.dp)) {
            DashboardSlot(ui, row, compact, false, true, true)
        }
        "heading" -> IwText(row.ds("title"), ui.ink, 15, true, Modifier.padding(start = 3.dp).semantics { heading() })
        else -> ServiceCell(ui, row)
    }
}
