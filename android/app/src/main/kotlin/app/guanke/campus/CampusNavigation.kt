package app.guanke.campus

import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.ScrollView
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import android.view.ViewTreeObserver
import androidx.compose.ui.unit.IntRect
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import ui.feice.mochi.anim.LocalMochiReduceMotion
import ui.feice.mochi.effect.glass.MochiGlassSurface
import ui.feice.mochi.effect.glass.mochiBackdropSource
import ui.feice.mochi.effect.glass.rememberMochiBarBackdrop
import ui.feice.mochi.ios.MochiIosTheme
import ui.feice.mochi.theme.MochiTheme

/**
 * The title is a sibling, never part of its own backdrop. The scroll view
 * keeps its native focus, IME and gesture handling. Its top padding reserves
 * the measured height of the controls at rest; content can move under them.
 */
internal class CampusNavigation(
    private val ui: NativeUI, private val heading: View, private val scroll: ScrollView,
    private val panel: Boolean, private val toolbar: Boolean
) : FrameLayout(ui.context) {
    private var barHeight by mutableIntStateOf(0)
    private val buttons = (heading as? ViewGroup)?.let { row ->
        // Keep plain titles (including the interactive week/date text) flat.
        (0 until row.childCount).map { row.getChildAt(it) }
            .filter { it.isClickable && it.background is GlassMaterial.Shell }
    }.orEmpty()
    private var controls by mutableStateOf(IntRect.Zero)
    private val fadeDistance = ui.dp(7f).coerceAtLeast(1)
    private var scrolled by mutableIntStateOf(0)
    private val tracking = ViewTreeObserver.OnScrollChangedListener {
        scrolled = scroll.scrollY.coerceIn(0, fadeDistance)
    }
    private val surface = ComposeView(context).apply {
        setContent {
            MochiIosTheme(isDark = ui.night(), pureBlackDark = false) {
                CompositionLocalProvider(LocalMochiReduceMotion provides !ui.motion()) {
                    val glass = rememberMochiBarBackdrop(Color(ui.canvasBg))
                    val height = with(LocalDensity.current) { barHeight.toDp() }
                    val backdrop = Color(ui.canvasBg)
                    Box(Modifier.fillMaxWidth()) {
                        AndroidView(factory = { scroll }, modifier = Modifier
                            .fillMaxWidth().then(if (panel) Modifier else Modifier.fillMaxHeight())
                            .then(if (buttons.isEmpty()) Modifier else Modifier.mochiBackdropSource(glass))
                            .drawBehind {
                                // Match the full-window wallpaper crop, including
                                // the status bar and centred landscape gutters.
                                if (!panel) drawIntoCanvas {
                                    val canvas = it.nativeCanvas
                                    val saved = canvas.save()
                                    canvas.translate((size.width - ui.width) / 2f, -ui.paddingTop.toFloat())
                                    ui.background?.draw(canvas)
                                    canvas.restoreToCount(saved)
                                }
                            })
                        // The text has no lens. A flat fade only appears when
                        // rows scroll underneath it. The separate action group
                        // samples the unmodified rows, just like the tab bar.
                        if (scrolled > 0 && height > 0.dp) {
                            val edge = backdrop.copy(alpha = scrolled.toFloat() / fadeDistance)
                            Box(Modifier.fillMaxWidth().height(height + 8.dp).background(
                                Brush.verticalGradient(
                                    0f to edge, .82f to edge,
                                    .89f to edge.copy(alpha = edge.alpha * .93f), 1f to Color.Transparent
                                )
                            ))
                        }
                        val area = controls
                        if (area.width > 0 && area.height > 0) {
                            val radius = with(LocalDensity.current) { (area.height / 2f).toDp() }
                            val size = with(LocalDensity.current) {
                                Modifier.absoluteOffset { IntOffset(area.left, area.top) }
                                    .size(area.width.toDp(), area.height.toDp())
                            }
                            val coat = if (ui.night()) Color(0x4214263C) else Color(0x38F5F9FF)
                            MochiGlassSurface(
                                modifier = size,
                                material = MochiTheme.materials.bar, backdrop = glass, cornerRadius = radius
                            ) {
                                Box(Modifier.matchParentSize().background(coat, RoundedCornerShape(radius)))
                            }
                        }
                    }
                }
            }
        }
    }

    init {
        scroll.clipToPadding = false
        addView(surface, LayoutParams(-1, if (panel) -2 else -1))
        // The title can drag a sheet; all other unused space must absorb
        // taps instead of opening a row that happens to pass behind the lens.
        val shield = object : FrameLayout(context) {
            override fun onTouchEvent(event: MotionEvent): Boolean = true
        }
        buttons.forEach { it.background = GlassMaterial.Shell.embedded(ui, 22f) }
        shield.addView(heading, LayoutParams(-1, -2))
        addView(shield, LayoutParams(-1, -2))
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        viewTreeObserver.addOnScrollChangedListener(tracking)
        scrolled = scroll.scrollY.coerceIn(0, fadeDistance)
    }

    override fun onDetachedFromWindow() {
        if (viewTreeObserver.isAlive) viewTreeObserver.removeOnScrollChangedListener(tracking)
        super.onDetachedFromWindow()
    }

    override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
        super.onLayout(changed, l, t, r, b)
        val visible = buttons.filter { it.visibility == View.VISIBLE && it.width > 0 }
        if (visible.isEmpty()) {
            controls = IntRect.Zero
            return
        }
        // Resolve the actual hit targets after text, density and insets have
        // been measured. Never span the title or the entire screen.
        val margin = if (toolbar) ui.dp(4f) else 0
        controls = IntRect(
            (heading.left + visible.minOf { it.left } - margin).coerceAtLeast(0),
            heading.top + visible.minOf { it.top },
            (heading.left + visible.maxOf { it.right } + margin).coerceAtMost(width),
            heading.top + visible.maxOf { it.bottom }
        )
    }

    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        getChildAt(1).measure(widthMeasureSpec, MeasureSpec.makeMeasureSpec(0, MeasureSpec.UNSPECIFIED))
        val height = heading.measuredHeight
        if (height != barHeight || scroll.paddingTop != height) {
            barHeight = height
            scroll.setPadding(0, height, 0, 0)
        }
        surface.measure(widthMeasureSpec, heightMeasureSpec)
        setMeasuredDimension(surface.measuredWidth, maxOf(height, surface.measuredHeight))
    }
}
