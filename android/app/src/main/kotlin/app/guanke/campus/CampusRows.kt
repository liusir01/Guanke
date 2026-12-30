package app.guanke.campus

import android.graphics.Paint
import androidx.compose.foundation.layout.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import org.json.JSONArray
import org.json.JSONObject

internal fun JSONArray.records(): List<JSONObject> =
    (0 until length()).mapNotNull { optJSONObject(it) }

internal data class CampusCell(val id: String, val kind: String, val entries: List<JSONObject>)

private fun comparisonEdits(facts: JSONObject, next: JSONObject?): Boolean {
    if (next?.optString("type") != "strip") return false
    val edits = next.optJSONArray("choices") ?: return false
    return serviceComparisonMatch(facts, edits)
}

private fun fieldWidth(row: JSONObject, scale: Float, paint: Paint): Float {
    // Measure in a fourfold dp grid to limit integer rounding errors in narrow forms.
    paint.textSize = 13 * scale * 4
    val title = 35 + paint.measureText(row.optString("title")) / 4
    if (row.optString("input") !in setOf("select", "date", "time")) return maxOf(108f, title)
    paint.textSize = 15 * scale * 4
    val label = CampusControls.current(row).ifBlank { row.optString("sub") }
    return maxOf(108f, title, 47 + paint.measureText(label) / 4)
}

internal fun campusRows(
    rows: JSONArray?, width: Float, scale: Float, widget: Boolean, fixedFooter: Boolean, settings: Boolean
): List<CampusCell> {
    val items = rows?.records()?.dropLast(if (fixedFooter) 1 else 0).orEmpty()
    val cells = ArrayList<CampusCell>()
    val counts = HashMap<String, Int>()
    val columns = serviceGradeColumns(width, scale).coerceIn(1, 2)
    val paint by lazy { Paint(Paint.ANTI_ALIAS_FLAG) }
    val startPrefs = items.any { it.optString("rowKey") == "prefs-theme" }
    var i = 0
    while (i < items.size) {
        val r = items[i]
        val next = items.getOrNull(i + 1)
        val type = r.optString("type")
        val action = r.optString("action")
        val fieldPair = r.optString("pair")
        val rowKey = r.optString("rowKey")
        val nextKey = next?.optString("rowKey")
        val nextType = next?.optString("type")
        val previous = items.getOrNull(i - 1)?.optString("action")
        var n = 1
        val kind = when {
            settings && startPrefs && type == "heading" && nextKey?.startsWith("prefs-") == true -> {
                while (i + n < items.size && items[i + n].optString("rowKey").startsWith("prefs-")) n++
                "settings"
            }
            rowKey == "grid-entry-layout" -> {
                while (i + n < items.size && items[i + n].optString("rowKey").startsWith("grid-entry-")) n++
                "styleLinks"
            }
            widget && action == "pinWidget" && next?.optString("action") == "refreshWidget" -> { n = 2; "buttons" }
            widget && action == "widgetHome" && next?.optString("action") == "widgetLauncher" &&
                items.getOrNull(i + 2)?.optString("action") == "widgetApp" -> { n = 3; "widgetLinks" }
            widget && type == "note" && previous == "refreshWidget" && NativeUI.xiaomiWidget() -> "widgetGuide"
            widget && type == "note" && previous == "widgetApp" -> "widgetInfo"
            rowKey == "report-summary" -> { if (nextKey == "report-stats") n++; "semester" }
            rowKey == "analysis-summary" -> { if (nextKey == "analysis-meta") n++; "summary" }
            rowKey == "avatar-icon" && nextKey == "avatar-tone" -> { n++; "avatar" }
            type == "facts" && comparisonEdits(r, next) -> { n++; "comparison" }
            type == "conflictSlot" -> {
                while (items.getOrNull(i + n)?.optString("type") == type) n++
                type
            }
            type == "grade" -> { if (columns == 2 && nextType == "grade") n++; "grade" }
            type == "field" && nextType == "field" && fieldPair.isNotEmpty() &&
                next.optString("pair") == fieldPair &&
                CampusBounds.pair(width, fieldWidth(r, scale, paint), fieldWidth(next, scale, paint)) ->
                    { n++; "fieldPair" }
            type == "primary" || type == "danger" -> {
                if ((type == "primary" && nextType == "danger") || (type == "danger" && nextType == "primary")) n++
                "buttons"
            }
            type == "figure" && (rowKey.startsWith("academic-") || rowKey.startsWith("report-")) -> "chart"
            else -> type
        }
        val base = rowKey.ifBlank {
            if (type == "field") "field-" + r.optString("name", r.optString("id"))
            else kind + "-" + action.substringBefore(':')
        }
        val ordinal = counts[base] ?: 0
        counts[base] = ordinal + 1
        cells.add(CampusCell(base + "#" + ordinal, kind, items.subList(i, i + n)))
        i += n
    }
    return cells
}

@Composable internal fun CampusRow(ui: NativeUI, cell: CampusCell) {
    val entries = cell.entries
    val item = entries.first()
    val second = entries.getOrNull(1)
    val choices = item.optJSONArray("choices")
    when (cell.kind) {
        "settings" -> CampusSettings(ui, entries, false)
        "styleLinks" -> CampusSettings(ui, entries, true)
        "aboutBrand" -> AboutBrand(ui, item)
        "avatar" -> CampusAvatar(ui, item, entries[1])
        "buttons" -> CampusControls.Actions(ui, entries)
        "actions" -> CampusControls.Actions(ui, choices?.records().orEmpty())
        "widgetLinks" -> CampusControls.WidgetLinks(ui)
        "widgetGuide" -> CampusControls.WidgetGuideLink(ui)
        "widgetInfo" -> IwText(
            if (NativeUI.xiaomiWidget()) "调课后请先同步教务。若刷新延迟，可在应用信息中检查省电和自启动。"
            else "组件右上角可刷新本机安排。学校调课后，请先同步教务。",
            ui.muted, 13, modifier = Modifier.padding(horizontal = 4.dp))
        "slider" -> CampusControls.Slider(ui, item)
        "styleSwitch" -> CampusControls.Toggle(ui, item, true) { ui.send(item.optString("action")) }
        "field" -> CampusControls.Field(ui, item)
        "fieldPair" -> Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            entries.forEach { field -> Box(Modifier.weight(1f)) { CampusControls.Field(ui, field) } }
        }
        "filters" -> if (choices != null) CampusControls.Filters(ui, choices)
        "semester" -> DashboardSemester(ui, item, second)
        "summary" -> DashboardSummary(ui, item, second?.optString("title"))
        "chart" -> DashboardFigure(ui, item)
        "comparison" -> ServiceComparison(ui, item, entries[1].getJSONArray("choices"))
        "conflictSlot" -> ServiceConflictSlots(ui, entries)
        "grade" -> ServiceGradePair(ui, entries)
        "tiles", "tools", "commands", "picks", "strip" -> ServiceChoices(ui, item)
        "courseColors" -> ScheduleColorEditor(ui, item)
        "figure", "weekPicker", "preview", "weekPreview", "freeRanges", "freeChart" -> ScheduleSpecial(ui, item)
        else -> ServiceCell(ui, item)
    }
}
