package app.guanke.campus

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlinx.collections.immutable.toImmutableList
import org.json.JSONArray
import org.json.JSONObject
import ui.feice.mochi.basic.MochiSegmentedControl
import ui.feice.mochi.basic.MochiSegmentedDefaults

internal fun JSONObject.scheduleItems(name: String): List<JSONObject> {
    val a = optJSONArray(name) ?: return emptyList()
    return (0 until a.length()).mapNotNull { a.optJSONObject(it) }
}

@Composable
internal fun SchedulePage(ui: NativeUI, model: JSONObject, modifier: Modifier, bottom: Dp, wide: Boolean) {
    val week = model.optJSONObject("week") ?: return
    val center = week.optJSONArray("boards")?.optJSONObject(1)
    val daily = week.optBoolean("daily")
    val split = wide && !daily && center != null
    val sidebarLogin = split && week.optBoolean("demo") && !week.optBoolean("welcome") &&
        !week.optBoolean("problem") && !week.optBoolean("busy")
    val scroll = rememberScrollState()
    LaunchedEffect(daily, if (daily) center?.optString("action") else "") {
        if (daily) scroll.scrollTo(0)
    }
    BoxWithConstraints(modifier.fillMaxSize()) {
        val side = if (split) (maxWidth * .26f).coerceIn(296.dp, 380.dp) else 0.dp
        val gutter = if (maxWidth > 680.dp) 18.dp else 8.dp
        val tablet = maxWidth >= 650.dp
        Column(Modifier.fillMaxSize()) {
            ScheduleHeading(ui, model, week, wide)
            Row(Modifier.weight(1f).fillMaxWidth()) {
                BoxWithConstraints(Modifier.weight(1f).fillMaxHeight()) {
                    val available = maxHeight - bottom
                    Column(Modifier.fillMaxSize().verticalScroll(scroll)
                        .padding(start = gutter, end = gutter, bottom = bottom + 14.dp, top = 2.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        if (center != null) {
                            SyncNotice(ui, week, sidebarLogin)
                            if (week.optBoolean("overview")) {
                                week.optJSONObject("next")?.let { ServiceCell(ui, it) }
                            }
                            val changes = center.optString("change")
                            if (changes.isNotEmpty()) {
                                val tone = ui.statusInk(center, ui.front(2))
                                IwBar(ui, Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp))
                                    .iwTap("查看调停课，$changes") { ui.send("changes") }) {
                                    IwIcon("shuffle", tone, 16, Modifier.padding(start = 10.dp))
                                    IwText(changes, tone, 13, true, Modifier.weight(1f).padding(6.dp), 2)
                                    IwIcon("chevron-right", tone, 16, Modifier.padding(end = 8.dp))
                                }
                            }
                            val banner = week.optBoolean("welcome") || week.optBoolean("busy") ||
                                week.optBoolean("problem") || week.optBoolean("demo") && !sidebarLogin
                            SchedulePager(ui, week, available - if (banner) 54.dp else 0.dp, tablet, split)
                        }
                        for (row in model.scheduleItems("rows")) {
                            when (row.optString("type")) {
                                "strip" -> ServiceChoices(ui, row)
                                "heading" -> IwText(row.optString("title"), ui.muted, 14, true,
                                    Modifier.padding(horizontal = 8.dp, vertical = 6.dp))
                                else -> ServiceCell(ui, row)
                            }
                        }
                    }
                }
                if (split) {
                    ScheduleInspector(ui, week, center, sidebarLogin, Modifier.width(side).fillMaxHeight(), bottom)
                }
            }
        }
    }
}

@Composable
private fun ScheduleHeading(ui: NativeUI, model: JSONObject, week: JSONObject, wide: Boolean) {
    val title = model.optString("title")
    val dates = model.optString("sub")
    val daily = week.optBoolean("daily")
    val today = week.optBoolean("canToday")
    val center = week.optJSONArray("boards")?.optJSONObject(1)
    val busy = week.optBoolean("busy")
    val sync = center == null || !week.optBoolean("demo") && !busy
    val scale = LocalDensity.current.fontScale
    BoxWithConstraints(Modifier.fillMaxWidth().padding(horizontal = if (wide) 18.dp else 10.dp)) {
        // Keep both hit regions completely outside the centered 420 dp tablet dock.
        val free = if (wide) (maxWidth - 420.dp) / 2 else maxWidth
        val compactWidth = (16 + (2 + (if (sync) 1 else 0) + (if (today) 1 else 0)) * 48).dp
        val below = if (wide) free < compactWidth else free < compactWidth + 95.dp
        val area = if (below) maxWidth else free
        val label = area >= compactWidth + (if (wide && !below) 0.dp else 112.dp) + (62 * scale).dp
        Row(Modifier.fillMaxWidth().padding(top = if (wide && below) 72.dp else 0.dp)
            .heightIn(min = if (wide && !below) 72.dp else 58.dp),
            verticalAlignment = Alignment.CenterVertically) {
            val titleWidth = if (wide && !below) Modifier.width(free) else Modifier.weight(1f)
            Column(titleWidth.clip(RoundedCornerShape(14.dp))
                .iwTap("选择教学周，当前$title，$dates") { ui.send("weeks") }
                .padding(horizontal = 6.dp, vertical = 4.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    IwText(title, ui.ink, if (wide) 22 else 18, true,
                        Modifier.weight(1f, fill = false), maxLines = 2, numeric = true)
                    IwIcon("chevron-down", ui.muted, 14, Modifier.padding(start = 3.dp))
                }
                IwText(dates, ui.muted, 12, numeric = true)
            }
            if (wide && !below) Spacer(Modifier.weight(1f))
            IwBar(ui) {
                if (today) {
                    IwAction(ui, "回到今天", "calendar-clock", iconOnly = true) { ui.send("today") }
                }
                val target = if (daily) "周课表" else "日课表"
                val mode = if (daily) "日课表" else "周课表"
                IwAction(ui, if (label) mode else "切换到$target", if (daily) "list" else "columns-3",
                    Modifier.semantics { contentDescription = "当前是$mode，切换到$target" }, iconOnly = !label) {
                    ui.send(if (daily) "view:week" else "view:day")
                }
                if (sync) {
                    IwAction(ui, if (busy) "查看同步进度" else "手动同步课表和调停课",
                        if (busy) "hourglass" else "refresh-cw", iconOnly = true) { ui.send("syncMain") }
                }
                IwAction(ui, "更多课表操作", "settings-2", iconOnly = true) { ui.send("tableMenu") }
            }
        }
    }
}

@Composable
private fun SyncNotice(ui: NativeUI, week: JSONObject, sidebarLogin: Boolean) {
    val welcome = week.optBoolean("welcome")
    val busy = week.optBoolean("busy")
    val demo = week.optBoolean("demo") && !busy
    if (!welcome && (!demo || sidebarLogin) && !week.optBoolean("problem") && !busy) return
    Row(Modifier.fillMaxWidth().background(Color(ui.card), RoundedCornerShape(20.dp))
        .padding(start = 12.dp, end = 4.dp, top = 4.dp, bottom = 4.dp),
        verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            when {
                welcome -> {
                    IwText("登录后查看你的课表", ui.ink, 15, true)
                    IwText("下方是示例 · 使用学校统一认证", ui.muted, 12)
                }
                else -> IwText(if (busy) "正在同步" else if (demo) "示例课表" else "查看同步状态", ui.muted, 14)
            }
        }
        if (welcome || demo) {
            IwAction(ui, "登录教务", "lock-keyhole") { ui.send("syncMain") }
        } else {
            IwAction(ui, "查看", "refresh-cw") { ui.send("syncPanel") }
        }
        if (welcome) IwAction(ui, "先看示例", "x", iconOnly = true) { ui.send("dismissWelcome") }
    }
}

@Composable
private fun ScheduleInspector(ui: NativeUI, week: JSONObject, board: JSONObject, login: Boolean,
                              modifier: Modifier, bottom: Dp) {
    val scroll = rememberScrollState()
    LaunchedEffect(board.optString("action")) { scroll.scrollTo(0) }
    Column(modifier.verticalScroll(scroll).padding(end = 14.dp, top = 2.dp, bottom = bottom + 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Column(Modifier.fillMaxWidth().background(Color(ui.card), RoundedCornerShape(24.dp)).padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    IwText(board.optString("dayStamp"), ui.ink, 19, true)
                    IwText(if (week.optBoolean("demo")) "示例课表" else week.optString("term"), ui.muted, 13)
                }
                IwAction(ui, "添加安排", "plus", iconOnly = true) { ui.send("add") }
            }
            val current = (board.optInt("day", 1) - 1).coerceIn(0, 6)
            MochiSegmentedControl(
                selectedIndex = current,
                onSelect = { index -> if (index in 0..6 && index != current) ui.send("sideDay:" + (index + 1)) },
                items = remember { listOf("一", "二", "三", "四", "五", "六", "日").toImmutableList() },
                modifier = Modifier.fillMaxWidth(),
                colors = MochiSegmentedDefaults.colors(
                    track = Color(ui.fieldBg), thumb = Color(0xFF135AC2),
                    selectedContent = Color.White, content = Color(ui.ink)
                ),
                behavior = MochiSegmentedDefaults.behavior(height = 46.dp, pressScale = 1.03f)
            )
            if (login) IwAction(ui, "登录教务", "lock-keyhole", Modifier.align(Alignment.CenterHorizontally),
                primary = true) { ui.send("syncMain") }
            val events = board.scheduleItems("timeline")
            IwText("当日安排  ·  " + events.size, ui.muted, 14, true)
            if (events.isEmpty()) IwText("这一天没有安排", ui.ink, 16)
            for (v in events) {
                val tone = v.optInt("tone")
                val edit = v.optString("editAction")
                val title = v.optString("title")
                val label = listOf("sub", "title", "value", "place", "teacher")
                    .map { v.optString(it) }.filter { it.isNotBlank() }.joinToString("，")
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Color(ui.pale(tone)))
                    .iwTap(label) { ui.send(v.optString("action")) }.padding(11.dp),
                    verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        IwText(v.optString("sub"), ui.front(tone), 14, true, numeric = true)
                        val status = if (v.optBoolean("live")) "进行中" else v.optString("value")
                        if (status.isNotBlank()) IwText(status, ui.statusInk(v, ui.front(tone)), 12, true)
                        IwText(title, ui.ink, 16, true)
                        if (v.optString("place").isNotEmpty()) IwText(v.optString("place"), ui.front(tone), 14)
                        if (v.optString("teacher").isNotEmpty()) IwText(v.optString("teacher"), ui.muted, 13)
                    }
                    if (edit.isEmpty()) IwIcon("chevron-right", ui.front(tone), 16)
                    else IwAction(ui, "编辑$title", "pencil", iconOnly = true) { ui.send(edit) }
                }
            }
            Spacer(Modifier.fillMaxWidth().height(1.dp).background(Color(ui.edge)))
            IwText("空闲节次", ui.ink, 15, true)
            val available = board.optJSONArray("available") ?: JSONArray()
            val free = (0 until available.length()).map { available.optInt(it) }.toSet()
            for (start in listOf(1, 7)) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    for (n in start until start + 6) {
                        val open = n in free
                        if (n == 12) Spacer(Modifier.weight(1f))
                        else Box(Modifier.weight(1f).heightIn(min = 32.dp)
                            .clearAndSetSemantics { contentDescription = "第$n 节，" + if (open) "空闲" else "有安排" },
                            contentAlignment = Alignment.Center) {
                            IwText("$n", if (open) ui.front(1) else ui.muted, 14, open, numeric = true)
                            if (open) Spacer(Modifier.align(Alignment.BottomCenter).size(16.dp, 3.dp)
                                .background(Color(ui.tint(1)), RoundedCornerShape(2.dp)))
                        }
                    }
                }
            }
            IwAction(ui, "找空闲教室", "school", Modifier.align(Alignment.CenterHorizontally)) {
                ui.send("study:classroom")
            }
        }
        Column(Modifier.fillMaxWidth().background(Color(ui.card), RoundedCornerShape(22.dp)).padding(15.dp)) {
            IwText("本周每天的上课节数", ui.ink, 16, true)
            ScheduleLoad(ui, board.optJSONArray("load"))
        }
    }
}
