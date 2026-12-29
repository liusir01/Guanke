package app.guanke.campus

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.*
import java.io.File
import java.util.concurrent.ExecutorService
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.key.*
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.withContext
import kotlin.math.abs
import kotlin.math.min
import kotlin.math.roundToInt

private class OutlineRaster(val bitmap: Bitmap, val count: Int)

private fun renderOutline(file: File, gallery: OutlineWord?, number: Int, width: Int): OutlineRaster {
    if (gallery != null) {
        val bytes = gallery.image(file, number)
        val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
        val w = options.outWidth
        val h = options.outHeight
        require(w in 1..18000 && h in 1..18000 && w.toLong() * h <= 80_000_000L)
        var sample = 1
        while (maxOf(w, h) / sample > 3000 || w.toLong() * h / sample / sample > 4_800_000L) sample *= 2
        options.inSampleSize = sample
        options.inJustDecodeBounds = false
        return OutlineRaster(requireNotNull(BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)), gallery.images.size)
    }
    ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY).use { fd ->
        PdfRenderer(fd).use { pdf ->
            pdf.openPage(number).use { page ->
                val ratio = min(width.toFloat() / page.width, 3000f / page.height)
                val bitmap = Bitmap.createBitmap((page.width * ratio).toInt().coerceAtLeast(1),
                    (page.height * ratio).toInt().coerceAtLeast(1), Bitmap.Config.ARGB_8888)
                bitmap.eraseColor(android.graphics.Color.WHITE)
                page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                return OutlineRaster(bitmap, pdf.pageCount)
            }
        }
    }
}

@Composable internal fun OutlinePdf(
    ui: NativeUI, file: File, title: String, queue: ExecutorService, gallery: OutlineWord?,
    original: Runnable, close: () -> Unit, failed: () -> Unit
) {
    // The reader owns this executor. Cancellation drops any late page when
    // the user closes the window, switches documents, or rotates the screen.
    val worker = remember(queue) { queue.asCoroutineDispatcher() }
    var page by remember(file, gallery) { mutableIntStateOf(0) }
    var count by remember(file, gallery) { mutableIntStateOf(0) }
    var viewport by remember { mutableStateOf(IntSize.Zero) }
    var zoom by remember(page, viewport) { mutableFloatStateOf(1f) }
    var origin by remember(page, viewport) { mutableStateOf(Offset.Zero) }
    val width = (viewport.width * 1.8f).roundToInt().coerceIn(1500, 2100)
    var raster by remember(file, gallery, page, width) { mutableStateOf<OutlineRaster?>(null) }
    val entrance = remember { Animatable(1f) }
    var previous by remember { mutableIntStateOf(0) }
    val direction = page.compareTo(previous)
    LaunchedEffect(file, gallery, page, width) {
        val rendered = try {
            withContext(worker) { renderOutline(file, gallery, page, width) }
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            failed()
            return@LaunchedEffect
        }
        count = rendered.count
        if (direction != 0 && ui.motion()) entrance.snapTo(0f)
        raster = rendered
        if (entrance.value < 1f) entrance.animateTo(1f, tween(170))
        previous = page
    }
    val label = if (raster == null) "正在读取" else "第 " + (page + 1) + " / " + count + if (gallery == null) " 页" else " 张"
    val image = raster?.bitmap
    val prepared = image != null && viewport.width > 0 && viewport.height > 0
    val w = viewport.width.toFloat()
    val h = viewport.height.toFloat()
    val ratio = if (image == null) 1f else if (gallery == null) w / image.width else min(w / image.width, h / image.height)
    val base = Offset((image?.width ?: 0) * ratio, (image?.height ?: 0) * ratio)
    fun clamp(offset: Float, target: Float, size: Float) =
        if (target < size) (size - target) / 2f else offset.coerceIn(size - target, 0f)
    fun position(): Offset = Offset(clamp(origin.x, base.x * zoom, w), clamp(origin.y, base.y * zoom, h))
    fun transform(focus: Offset, pan: Offset, requested: Float) {
        if (!prepared) return
        val next = requested.coerceIn(1f, 5f)
        val candidate = focus - (focus - position()) * (next / zoom) + pan
        origin = Offset(clamp(candidate.x, base.x * next, w), clamp(candidate.y, base.y * next, h))
        zoom = next
    }
    fun reset() { zoom = 1f; origin = Offset.Zero }
    fun turn(step: Int): Boolean {
        if (!prepared || page + step !in 0 until count) return false
        page += step
        return true
    }
    val center = Offset(w / 2, h / 2)
    val back = if (gallery == null) "上一页" else "上一张"
    val forward = if (gallery == null) "下一页" else "下一张"
    OutlineFrame(ui, title, if (gallery == null) "左右滑动翻页 · 双指缩放" else "左右滑动切换插图 · 双指缩放",
        close, tools = {
            IwAction(ui, "用其他应用打开文件", "external-link", iconOnly = true) { original.run() }
        }, bottom = {
            Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                IwText(label, ui.ink, 13, true, Modifier.weight(1f).semantics { liveRegion = LiveRegionMode.Polite }, numeric = true)
                IwBar(ui) {
                    IwAction(ui, back, "chevron-left", iconOnly = true, enabled = prepared && page > 0) { turn(-1) }
                    IwAction(ui, forward, "chevron-right", iconOnly = true, enabled = prepared && page + 1 < count) { turn(1) }
                    IwAction(ui, "适合宽度", "scan-line", iconOnly = true, enabled = prepared) { reset() }
                    IwAction(ui, "放大", "plus", iconOnly = true, enabled = prepared && zoom < 5f) {
                        transform(center, Offset.Zero, zoom * 1.4f)
                    }
                }
            }
        }) { padding ->
        Box(Modifier.fillMaxSize().padding(padding).clipToBounds().onSizeChanged { viewport = it }) {
            if (prepared) {
                val bitmap = remember(image) { image.asImageBitmap() }
                Canvas(Modifier.fillMaxSize().graphicsLayer {
                    alpha = .78f + entrance.value * .22f
                    translationX = direction * 34.dp.toPx() * (1f - entrance.value)
                }.semantics {
                    contentDescription = "$label，双击或双指缩放"
                    customActions = buildList {
                        if (page > 0) add(CustomAccessibilityAction(back) { turn(-1) })
                        if (page + 1 < count) add(CustomAccessibilityAction(forward) { turn(1) })
                    }
                }.onKeyEvent {
                    if (it.type != KeyEventType.KeyDown) false else when (it.key) {
                        Key.DirectionRight, Key.PageDown -> turn(1)
                        Key.DirectionLeft, Key.PageUp -> turn(-1)
                        else -> false
                    }
                }.focusable()
                    .pointerInput(bitmap, viewport) {
                        // Observe before the pan detector consumes movement.
                        // Any second finger cancels the turn for this gesture.
                        awaitEachGesture {
                            val down = awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
                            var single = zoom <= 1f
                            do {
                                val event = awaitPointerEvent(PointerEventPass.Initial)
                                if (event.changes.size != 1 || zoom > 1f) single = false
                                val change = event.changes.first()
                                if (single && !change.pressed && change.id == down.id) {
                                    val delta = change.position - down.position
                                    val distance = (size.width * .14f).coerceIn(42.dp.toPx(), 88.dp.toPx())
                                    if (abs(delta.x) >= distance && abs(delta.x) > 1.6f * abs(delta.y))
                                        turn(if (delta.x < 0) 1 else -1)
                                }
                            } while (event.changes.any { it.pressed })
                        }
                    }
                    .pointerInput(bitmap, viewport) {
                        detectTransformGestures { focus, pan, scale, _ -> transform(focus, pan, zoom * scale) }
                    }
                    .pointerInput(bitmap, viewport) {
                        detectTapGestures(onDoubleTap = {
                            if (zoom > 1f) reset() else transform(it, Offset.Zero, 2.2f)
                        })
                    }) {
                    if (gallery != null) drawRect(Color.White)
                    val p = position()
                    drawImage(bitmap, dstOffset = IntOffset(p.x.roundToInt(), p.y.roundToInt()),
                        dstSize = IntSize((base.x * zoom).roundToInt().coerceAtLeast(1), (base.y * zoom).roundToInt().coerceAtLeast(1)))
                }
            }
        }
    }
}
