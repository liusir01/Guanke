package app.guanke.campus

import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.animate
import androidx.compose.animation.core.tween
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.*
import androidx.compose.ui.input.pointer.util.VelocityTracker
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import org.json.JSONObject
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

private data class Slide(val target: Int, val speed: Float)

/**
 * Keep the old center visible until the bridge acknowledges the destination.
 * A changed day, term, view or viewport cancels this composition's entire motion.
 * Background sync with the same slot can still replace course data in place.
 */
@Composable
internal fun SchedulePager(ui: NativeUI, week: JSONObject, available: Dp, tablet: Boolean, split: Boolean) {
    val boards = week.optJSONArray("boards") ?: return
    val center = boards.optJSONObject(1) ?: return
    val daily = week.optBoolean("daily")
    val motion = ui.motion()
    val previous = boards.optJSONObject(0)?.optString("action").orEmpty()
    val next = boards.optJSONObject(2)?.optString("action").orEmpty()
    val style = week.optJSONObject("style") ?: JSONObject()
    val density = LocalDensity.current
    val spec = remember(week, available, tablet, density) {
        ScheduleSpec(week, style, density, available, tablet)
    }
    BoxWithConstraints(Modifier.fillMaxWidth().clipToBounds()) {
        val width = constraints.maxWidth.coerceAtLeast(1)
        val boardWidth = width.toFloat()
        val speedFloor = with(density) { 420.dp.roundToPx() }
        val cap = min(with(density) { 48.dp.toPx() }, boardWidth * .14f)
        key(week.optString("term"), daily, center.optString("action"), previous, next, width) {
            var offset by remember { mutableFloatStateOf(0f) }
            var settling by remember { mutableStateOf<Slide?>(null) }
            val side by remember { derivedStateOf { when {
                offset > 0 -> 0
                offset < 0 -> 2
                else -> 1
            } } }
            // There is one commit site. Never resend a slot if the JS reply is late.
            LaunchedEffect(settling) {
                val slide = settling ?: return@LaunchedEffect
                val target = (1 - slide.target) * boardWidth
                try {
                    if (motion && target != offset) {
                        val duration = (1150 * abs(target - offset) / max(slide.speed, boardWidth * 2.75f))
                            .roundToInt().coerceIn(145, 285)
                        animate(offset, target, animationSpec = tween(
                            durationMillis = if (slide.target == 1) duration.coerceIn(178, 236) else duration,
                            easing = FastOutSlowInEasing
                        )) { value, _ -> offset = value }
                    }
                    if (slide.target != 1) {
                        offset = target
                        ui.send(if (slide.target == 0) previous else next)
                        delay(1200)
                    }
                } finally {
                    offset = 0f
                    settling = null
                }
            }
            fun turn(index: Int): Boolean {
                if (settling != null || offset != 0f) return false
                settling = Slide(index, 0f)
                return true
            }
            val draggable = Modifier.pointerInput(motion) {
                val slop = viewConfiguration.touchSlop
                awaitEachGesture {
                    val down = awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
                    if (settling != null) {
                        // Disable both the date strip and cards for the pending slot.
                        down.consume()
                        do {
                            val e = awaitPointerEvent(PointerEventPass.Initial)
                            e.changes.forEach { it.consume() }
                        } while (e.changes.any { it.pressed })
                        return@awaitEachGesture
                    }
                    val velocity = VelocityTracker()
                    velocity.addPosition(down.uptimeMillis, down.position)
                    var horizontal = false
                    var released = false
                    var dx = 0f
                    try {
                        while (true) {
                            // Stay in Initial throughout. Switching to Main after
                            // awaitFirstDown sees the very same DOWN again, already
                            // consumed by the child's tap/long-press detector.
                            // Consume the first horizontal move before it reaches
                            // that detector so a swipe can never become addSlot.
                            val e = awaitPointerEvent(PointerEventPass.Initial)
                            val pointer = e.changes.singleOrNull() ?: break
                            if (pointer.id != down.id || pointer.isConsumed) break
                            dx = pointer.position.x - down.position.x
                            val dy = pointer.position.y - down.position.y
                            velocity.addPosition(pointer.uptimeMillis, pointer.position)
                            if (!pointer.pressed) {
                                released = horizontal && pointer.changedToUpIgnoreConsumed()
                                if (horizontal) pointer.consume()
                                break
                            }
                            if (!horizontal) {
                                if (max(abs(dx), abs(dy)) <= slop) continue
                                if (abs(dx) <= abs(dy) * 1.12f) break
                                horizontal = true
                            }
                            pointer.consume()
                            val edge = if (dx > 0) previous.isEmpty() else next.isEmpty()
                            offset = when {
                                !edge -> dx.coerceIn(-boardWidth, boardWidth)
                                motion -> dx * cap / (2.4f * cap + abs(dx))
                                else -> 0f
                            }
                        }
                    } finally {
                        if (horizontal) {
                            val speed = if (released) velocity.calculateVelocity().x else 0f
                            val target = TimetableMetrics.target(dx, speed, width, speedFloor,
                                slop.roundToInt(), !released, previous.isNotEmpty(), next.isNotEmpty())
                            settling = Slide(target, abs(speed))
                        }
                    }
                }
            }
            val centerGrid = remember(center, spec, width) { ScheduleGrid(center, spec, width) }
            Box(Modifier.fillMaxWidth().height(with(density) { centerGrid.height.toDp() })
                .then(draggable).semantics {
                    customActions = buildList {
                        if (previous.isNotEmpty()) add(CustomAccessibilityAction(if (daily) "前一天" else "上一周") { turn(0) })
                        if (next.isNotEmpty()) add(CustomAccessibilityAction(if (daily) "后一天" else "下一周") { turn(2) })
                    }
                }) {
                for (index in 0..2) {
                    // Compose a neighbour only while it is visible. Measure it at
                    // its own height instead of importing its breaks into the center.
                    if (index != 1 && index != side) continue
                    val board = boards.optJSONObject(index) ?: continue
                    key(index) {
                        val grid = if (index == 1) centerGrid else remember(board, spec, width) {
                            ScheduleGrid(board, spec, width)
                        }
                        val pane = Modifier.fillMaxWidth()
                            .wrapContentHeight(androidx.compose.ui.Alignment.Top, unbounded = true)
                            .height(with(density) { grid.height.toDp() })
                            .graphicsLayer {
                                translationX = (index - 1) * boardWidth + offset
                                val progress = abs(offset / boardWidth).coerceIn(0f, 1f)
                                val zoom = if (motion && (if (offset > 0) previous else next).isNotEmpty())
                                    1f - .064f * progress * (1 - progress) else 1f
                                scaleX = zoom
                                scaleY = zoom
                            }
                        ScheduleBoard(ui, grid, split, index == 1,
                            if (index == 1) pane else pane.clearAndSetSemantics {})
                    }
                }
            }
        }
    }
}
