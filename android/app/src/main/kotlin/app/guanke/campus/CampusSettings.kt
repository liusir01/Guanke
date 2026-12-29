package app.guanke.campus

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import org.json.JSONObject
import ui.feice.mochi.effect.glass.MochiGlassSurface

@Composable internal fun AboutBrand(ui: NativeUI, item: JSONObject) {
    Row(Modifier.fillMaxWidth().padding(horizontal = 6.dp, vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(16.dp)) {
        BrandImage(64.dp)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            IwText(item.optString("title"), ui.ink, 20, true)
            IwText(item.optString("sub"), ui.muted, 14)
            IwText(item.optString("value"), ui.blue, 14, true, numeric = true)
        }
    }
}

@Composable internal fun CampusSettings(ui: NativeUI, entries: List<JSONObject>, style: Boolean) {
    val options = remember(entries) {
        if (style) entries else buildList {
            for (entry in entries.drop(1)) {
                val key = entry.optString("rowKey")
                when (key) {
                    "prefs-theme", "prefs-startAt" -> {
                        val theme = key == "prefs-theme"
                        add(JSONObject().put("title", if (theme) "显示模式" else "启动页面")
                            .put("glyph", if (theme) "monitor" else "panels-top-left")
                            .put("choices", entry.optJSONArray("choices")))
                    }
                    "prefs-motion" -> {
                        add(entry)
                        add(JSONObject().put("rowKey", "device-immersive").put("on", ui.displayMode.previewImmersive())
                            .put("title", "底栏沉浸").put("glyph", "monitor-smartphone"))
                    }
                    "prefs-table" -> addAll(entry.optJSONArray("choices")?.records().orEmpty())
                    else -> add(entry)
                }
            }
        }
    }
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(7.dp)) {
        if (!style) IwText(entries.first().optString("title"), ui.muted, 14, true,
            Modifier.padding(start = 6.dp, top = 9.dp).semantics { heading() })
        MochiGlassSurface(Modifier.fillMaxWidth(), cornerRadius = 21.dp) {
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(21.dp))
                .background(Color(ui.card)).padding(vertical = 3.dp)) {
                options.forEachIndexed { index, option ->
                    if (index > 0) Spacer(Modifier.fillMaxWidth().padding(start = 58.dp, end = 14.dp)
                        .height(0.7.dp).background(Color(ui.muted).copy(alpha = .16f)))
                    val tone = when (option.optString("rowKey")) {
                        "prefs-motion", "prefs-style" -> 3
                        "device-immersive", "prefs-bulletin" -> 2
                        else -> listOf(0, 1, 3, 5)[index % 4]
                    }
                    when {
                        option.optString("rowKey") == "device-immersive" ->
                            CampusControls.Toggle(ui, option, true, tone) { ui.displayMode.setImmersive(it) }
                        option.optString("type") == "styleSwitch" ->
                            CampusControls.Toggle(ui, option, true, tone) { ui.send(option.optString("action")) }
                        else -> SettingsLink(ui, option, tone)
                    }
                }
            }
        }
    }
}

@Composable private fun SettingsLink(ui: NativeUI, item: JSONObject, tone: Int) {
    val label = item.optString("title")
    val detail = item.optString("sub")
    val value = CampusControls.current(item)
    val menu = item.has("choices")
    val action = item.optString("action")
    BoxWithConstraints(Modifier.fillMaxWidth().iwTap(label) {
        if (menu) ui.scene.choose(item) else ui.send(action)
    }.heightIn(min = 59.dp).padding(horizontal = 14.dp, vertical = 10.dp)) {
        val maxValueWidth = maxWidth * .41f
        val compact = maxWidth.value < (if (detail.isNotEmpty()) 294 else 225) * LocalDensity.current.fontScale
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            IwTile(ui, item.optString("glyph", "settings-2"), tone, 32)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                IwText(label, ui.ink, 15, true)
                if (detail.isNotBlank()) IwText(detail, ui.muted, 13)
                if (compact && value.isNotBlank()) IwText(value, ui.blue, 14)
            }
            if (!compact && value.isNotBlank()) IwText(value, ui.blue, 14,
                modifier = Modifier.widthIn(max = maxValueWidth), align = TextAlign.End)
            IwIcon(if (menu) "chevron-down" else "chevron-right", ui.muted, 16)
        }
    }
}

private fun active(field: JSONObject, option: JSONObject) = option.optBoolean("on") ||
    (field.has("value") && option.optString("value") == field.optString("value"))

@Composable internal fun CampusAvatar(ui: NativeUI, icons: JSONObject, colors: JSONObject) {
    val shape = icons.optJSONArray("choices")?.records()?.firstOrNull { active(icons, it) }
    val color = colors.optJSONArray("choices")?.records()?.firstOrNull { active(colors, it) }
    val tone = color?.optInt("tone") ?: 0
    val brand = shape?.optString("value") == "0" && color?.optString("value") == "0"
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(Modifier.fillMaxWidth().padding(6.dp), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            if (brand) BrandImage(58.dp) else IwTile(ui, shape?.optString("glyph") ?: "user-round", tone, 58)
            Column(Modifier.weight(1f)) {
                IwText("头像预览", ui.ink, 16, true)
                IwText(if (brand) "i莞大徽标" else listOfNotNull(shape?.optString("title"), color?.optString("title"))
                    .joinToString(" · "), ui.muted, 14)
            }
        }
        AvatarOptions(ui, icons, true, tone)
        AvatarOptions(ui, colors, false, tone)
    }
}

@Composable private fun AvatarOptions(ui: NativeUI, field: JSONObject, icons: Boolean, tone: Int) {
    val options = field.optJSONArray("choices")?.records().orEmpty()
    val scale = LocalDensity.current.fontScale
    IwText(field.optString("title"), ui.muted, 14, true, Modifier.padding(start = 5.dp).semantics { heading() })
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val capacity = (maxWidth.value / (62 * scale)).toInt()
        val columns = if (icons) { if (capacity >= 4) 4 else 2 } else if (capacity >= 6) 6 else if (capacity >= 3) 3 else 2
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            options.chunked(columns).forEach { group ->
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    group.forEach { option ->
                        val chosen = active(field, option)
                        val tint = if (icons) tone else option.optInt("tone")
                        val label = option.optString("title")
                        MochiGlassSurface(Modifier.weight(1f).semantics { selected = chosen }
                            .iwTap(label) { if (!chosen) ui.field(field.optInt("id"), option.optString("value")) },
                            cornerRadius = 17.dp) {
                            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(17.dp))
                                .background(Color(if (chosen) ui.pale(tint) else ui.card))
                                .padding(4.dp, 9.dp), horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(5.dp)) {
                                if (icons && tone == 0 && option.optString("value") == "0") BrandImage(23.dp)
                                else if (icons) IwIcon(option.optString("glyph"), ui.front(tint), 23)
                                else Box(Modifier.size(23.dp).background(Color(ui.tint(tint)), CircleShape),
                                    contentAlignment = Alignment.Center) {
                                    if (chosen) IwIcon("check", -1, 17)
                                }
                                IwText(label, if (chosen) ui.blue else ui.ink, 12, chosen, align = TextAlign.Center)
                            }
                        }
                    }
                    repeat(columns - group.size) { Spacer(Modifier.weight(1f)) }
                }
            }
        }
    }
}
