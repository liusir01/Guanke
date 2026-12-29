package app.guanke.campus

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import org.json.JSONObject
import ui.feice.mochi.basic.MochiSlider
import ui.feice.mochi.basic.MochiSliderDefaults
import ui.feice.mochi.basic.MochiTextField
import ui.feice.mochi.basic.MochiTextFieldDefaults
import kotlin.math.roundToInt

private fun Int.scheduleHex() = (this and 0xffffff).toString(16).uppercase().padStart(6, '0')
private fun contrast(rgb: Int) = if (android.graphics.Color.luminance(rgb) > .18f) Color.Black else Color.White

@Composable
internal fun ScheduleColorEditor(ui: NativeUI, item: JSONObject) {
    val style = item.optJSONObject("style") ?: return
    var choice by remember { mutableIntStateOf(-1) }
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val count = if (maxWidth >= 384.dp) 8 else 4
        Column(Modifier.fillMaxWidth()) {
            for (indices in (0..7).chunked(count)) {
                Row(Modifier.fillMaxWidth()) {
                    for (index in indices) {
                        val rgb = GridTheme.custom(ui, style, index)
                        val label = "第 " + (index + 1) + " 种课程颜色，#" + rgb.scheduleHex()
                        val shape = RoundedCornerShape(14.dp)
                        Box(Modifier.weight(1f).heightIn(min = 50.dp).clip(shape)
                            .semantics { contentDescription = label }
                            .iwTap("编辑课程颜色") { choice = index }, contentAlignment = Alignment.Center) {
                            Box(Modifier.size(42.dp).background(Color(rgb), shape)
                                .border(1.dp, Color(ui.ink).copy(alpha = .2f), shape),
                                contentAlignment = Alignment.Center) {
                                IwText((index + 1).toString(),
                                    if (contrast(rgb) == Color.Black) android.graphics.Color.BLACK else -1,
                                    14, true, numeric = true)
                            }
                        }
                    }
                }
            }
        }
    }
    if (choice in 0..7) {
        val index = choice
        Dialog(onDismissRequest = { choice = -1 }, properties = DialogProperties(usePlatformDefaultWidth = false)) {
            Box(Modifier.fillMaxSize().safeDrawingPadding().imePadding().padding(18.dp),
                contentAlignment = Alignment.Center) {
                ScheduleColorDialog(ui, index, GridTheme.custom(ui, style, index), onClose = { choice = -1 })
            }
        }
    }
}

@Composable
private fun ScheduleColorDialog(ui: NativeUI, index: Int, original: Int, onClose: () -> Unit) {
    var color by remember(index) { mutableIntStateOf(original) }
    var input by remember(index) { mutableStateOf("#" + original.scheduleHex()) }
    val focus = LocalFocusManager.current
    val readable = contrast(color)
    val valid = GridTheme.rgb(input.trim().removePrefix("#").uppercase(), 0) != 0
    val large = LocalDensity.current.fontScale > 1.3f
    Column(Modifier.widthIn(max = 430.dp).fillMaxWidth().clip(RoundedCornerShape(26.dp))
        .background(Color(ui.card).copy(alpha = 1f)).verticalScroll(rememberScrollState()).padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)) {
        IwText("课程颜色 " + (index + 1), ui.ink, 19, true)
        MochiTextField(value = input, onValueChange = { value ->
            input = value
            val rgb = GridTheme.rgb(value.trim().removePrefix("#").uppercase(), 0)
            if (rgb != 0) color = rgb
        }, modifier = Modifier.fillMaxWidth().semantics { contentDescription = "输入六位颜色代码" },
            placeholder = "六位色值", singleLine = true, maxLength = 8,
            colors = MochiTextFieldDefaults.colors(container = Color(color), content = readable,
                cursor = readable, placeholder = readable, icon = readable),
            textStyle = TextStyle(fontSize = 18.sp, fontWeight = FontWeight.Bold,
                fontFamily = FontFamily.Monospace, textAlign = TextAlign.Center),
            selectAllOnFocus = true,
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters,
                autoCorrectEnabled = false, imeAction = ImeAction.Done),
            keyboardActions = KeyboardActions(onDone = { focus.clearFocus() }))
        if (!valid) IwText("请填写六位十六进制色值", ui.front(4), 13,
            modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite })
        for ((i, name) in listOf("红", "绿", "蓝").withIndex()) {
            val shift = 16 - 8 * i
            val channel = (color ushr shift) and 255
            val mask = 255 shl shift
            val low = color and mask.inv()
            val high = color or mask
            Row(verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                IwText(name, ui.ink, 15, true)
                Box(Modifier.weight(1f).heightIn(min = 48.dp), contentAlignment = Alignment.Center) {
                    val shape = RoundedCornerShape(8.dp)
                    Spacer(Modifier.fillMaxWidth().height(12.dp)
                        .background(Brush.horizontalGradient(listOf(Color(low), Color(high))), shape)
                        .border(1.dp, Color(ui.ink).copy(alpha = .16f), shape))
                    MochiSlider(value = channel.toFloat(), valueRange = 0f..255f,
                        onValueChange = { next ->
                            color = (color and mask.inv()) or (next.roundToInt().coerceIn(0, 255) shl shift)
                            input = "#" + color.scheduleHex()
                        },
                        modifier = Modifier.fillMaxWidth().semantics { contentDescription = name + "色" },
                        colors = MochiSliderDefaults.colors(activeTrack = Color.Transparent,
                            inactiveTrack = Color.Transparent, thumb = Color.White))
                }
                IwText("$channel", ui.ink, 14, modifier = Modifier.width(if (large) 56.dp else 36.dp),
                    align = TextAlign.End, numeric = true)
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            IwAction(ui, "取消", if (large) "" else "x", Modifier.weight(1f), onClick = onClose)
            IwAction(ui, "使用", if (large) "" else "check", Modifier.weight(1f),
                primary = true, enabled = valid) {
                if (valid) {
                    ui.send("grid:color:$index:" + color.scheduleHex())
                    onClose()
                }
            }
        }
    }
}
