package app.guanke.campus

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Base64
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import kotlin.math.*

/** The editor owns the full-window wallpaper and sliders. The compact settings
 * sample owns its own clipped background. Neither preview sends timetable actions.
 */
@Composable
internal fun SchedulePreview(ui: NativeUI, item: JSONObject, modifier: Modifier = Modifier) {
    val week = item.optJSONObject("week") ?: item
    val board = week.optJSONArray("boards")?.optJSONObject(1)
    val style = item.optJSONObject("style") ?: week.optJSONObject("style") ?: return
    val density = LocalDensity.current
    val tablet = LocalConfiguration.current.screenWidthDp >= 650
    val height = LocalConfiguration.current.screenHeightDp.dp
    if (board != null) {
        BoxWithConstraints(modifier.fillMaxWidth()) {
            val available = if (constraints.hasBoundedHeight) maxHeight else height * .78f
            val spec = remember(week, style, density, available, tablet, ui.ink) {
                ScheduleSpec(week, style, density, available, tablet)
            }
            val width = constraints.maxWidth
            val grid = remember(board, spec, width) { ScheduleGrid(board, spec, width) }
            val scroll = if (constraints.hasBoundedHeight) Modifier.verticalScroll(rememberScrollState()) else Modifier
            Box(scroll) {
                ScheduleBoard(ui, grid, split = false, active = false,
                    modifier = Modifier.fillMaxWidth().height(with(density) { grid.height.toDp() }))
            }
        }
        return
    }
    val choices = item.scheduleItems("choices")
    if (choices.isEmpty()) return
    val compact = style.optInt("stretch") == -1
    val spec = remember(style, density, tablet, ui.ink) {
        ScheduleSpec(JSONObject().put("short", compact), style, density, 0.dp, tablet)
    }
    // Photo and lake decoding completes without changing the style JSON.
    val theme = remember(spec, ui.scene.paperRevision) { GridTheme(ui, style) }
    val gap = spec.px(style.optInt("gap", 5))
    val vertical = spec.px(style.optInt("vertical", 5))
    val inset = spec.px(9)
    val marker = spec.px(9)
    val spans = choices.map { card ->
        val a = card.optInt("first")
        val b = card.optInt("last")
        if (a in 1..11 && b in a..11) b - a + 1 else 2
    }
    val heights = spans.map { span ->
        val rows = (if (span == 1) 28 else 48) + style.detailHeight(span, tablet, compact)
        val preferred = spec.px((if (compact) 48 else 58) * min(2, span)) - vertical / 2
        GridTheme.stretched(max(spec.px(rows * spec.scale), preferred), style.optInt("stretch"))
    }
    val tall = heights.maxOrNull() ?: return
    val total = with(density) { (2 * inset + tall + vertical + marker).toDp() }
    BoxWithConstraints(modifier.fillMaxWidth().height(total).clip(RoundedCornerShape(22.dp))
        .background(Color(ui.card)).drawBehind {
            val c = drawContext.canvas.nativeCanvas
            theme.background(c, size.width.roundToInt(), size.height.roundToInt(), false)
            val step = (size.width - 2 * inset + gap) / choices.size
            for (n in 1 until choices.size) {
                theme.divider(c, false, inset + n * step - gap / 2f, 5.dp.toPx(), size.height - 5.dp.toPx(), false)
            }
            theme.divider(c, true, 5.dp.toPx(), inset + tall + vertical * .5f, size.width - 5.dp.toPx(), false)
        }.semantics { contentDescription = "课表格子预览" }) {
        val step = (constraints.maxWidth - 2 * inset + gap).toFloat() / choices.size
        choices.forEachIndexed { index, card ->
            val x = inset + (index * step).roundToInt()
            val width = max(1, inset + ((index + 1) * step).roundToInt() - x - gap)
            val px = with(density) { x.toDp() }
            val cell = ScheduleCell(card, x, inset, width, heights[index], spans[index], false)
            ScheduleTile(ui, spec, cell, thin = false, active = false, modifier = with(density) {
                Modifier.absoluteOffset(px, inset.toDp()).size(width.toDp(), cell.height.toDp())
            })
            val sample = choices[(index + 2) % choices.size]
            Spacer(with(density) {
                Modifier.absoluteOffset(px, (inset + tall + vertical).toDp()).size(width.toDp(), marker.toDp())
            }.drawWithCache {
                val fill = GridTheme.paint(ui, style, sample.optInt("tone"), false, GridTheme.faded(style, sample), 5f)
                fill.setBounds(0, 0, width, marker)
                onDrawBehind { fill.draw(drawContext.canvas.nativeCanvas) }
            })
        }
    }
}

private fun decodeSchedulePng(raw: String): Bitmap? {
    if (raw.isBlank() || raw.length > 810000) return null
    val bytes = try { Base64.decode(raw, Base64.NO_WRAP) } catch (_: IllegalArgumentException) { return null }
    val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
    if (options.outWidth !in 1..1050 || options.outHeight !in 1..2250) return null
    options.inJustDecodeBounds = false
    options.inScaled = false
    return BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)?.apply { density = Bitmap.DENSITY_NONE }
}

@Composable
internal fun ScheduleSharedImage(ui: NativeUI, item: JSONObject) {
    val raw = item.optString("png")
    val title = item.optString("title")
    val ready by produceState<Pair<Boolean, Bitmap?>>(false to null, raw) {
        value = true to withContext(Dispatchers.Default) { decodeSchedulePng(raw) }
    }
    val bitmap = ready.second
    if (bitmap == null) {
        IwText(if (ready.first) "图片预览不可用，请关闭后重试。" else "正在载入预览…", ui.muted, 14)
        return
    }
    var zooming by remember(raw) { mutableStateOf(false) }
    val image = remember(bitmap) { bitmap.asImageBitmap() }
    val height = (LocalConfiguration.current.screenHeightDp * .49f).coerceIn(224f, 450f).dp
    Box(Modifier.fillMaxWidth().height(height).clip(RoundedCornerShape(20.dp)).background(Color(ui.card))
        .iwTap("放大$title") { zooming = true }.padding(4.dp)) {
        Image(image, title, Modifier.fillMaxSize())
        IwIcon("search", ui.blue, 22, Modifier.align(Alignment.BottomEnd).padding(12.dp))
    }
    if (!zooming) return
    Dialog(onDismissRequest = { zooming = false },
        properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        BoxWithConstraints(Modifier.fillMaxSize().background(Color(0xFF0E1421)).safeDrawingPadding()) {
            val w = constraints.maxWidth.toFloat()
            val h = constraints.maxHeight.toFloat()
            val fit = min(w / image.width, h / image.height)
            val center = Offset(w / 2, h / 2)
            var zoom by remember(w, h) { mutableFloatStateOf(1f) }
            var shift by remember(w, h) { mutableStateOf(Offset.Zero) }
            fun update(focus: Offset, pan: Offset, requested: Float) {
                val next = requested.coerceIn(1f, 5f)
                val delta = focus - center
                val candidate = delta - (delta - shift) * (next / zoom) + pan
                val x = max(0f, (image.width * fit * next - w) / 2)
                val y = max(0f, (image.height * fit * next - h) / 2)
                shift = Offset(candidate.x.coerceIn(-x, x), candidate.y.coerceIn(-y, y))
                zoom = next
            }
            Image(image, "分享图片预览，双击或双指缩放", Modifier.fillMaxSize()
                .semantics { customActions = listOf(
                    CustomAccessibilityAction("放大") { update(center, Offset.Zero, zoom + 1); true },
                    CustomAccessibilityAction("还原") { update(center, Offset.Zero, 1f); true }
                ) }
                .pointerInput(w, h) {
                    detectTransformGestures { focus, pan, factor, _ -> update(focus, pan, zoom * factor) }
                }
                .pointerInput(w, h) {
                    detectTapGestures(onDoubleTap = { update(it, Offset.Zero, if (zoom > 1.05f) 1f else 2.7f) })
                }
                .graphicsLayer {
                    scaleX = zoom
                    scaleY = zoom
                    translationX = shift.x
                    translationY = shift.y
                })
            IwAction(ui, "完成", "check", Modifier.align(Alignment.TopEnd).padding(12.dp), primary = true) {
                zooming = false
            }
        }
    }
}
