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
import androidx.compose.ui.Alignment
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
    private val surface = ComposeView(context).apply {
        setContent {
            MochiIosTheme(isDark = ui.night(), pureBlackDark = false) {
                CompositionLocalProvider(LocalMochiReduceMotion provides !ui.motion()) {
                    val glass = rememberMochiBarBackdrop(Color(ui.canvasBg))
                    val height = with(LocalDensity.current) { barHeight.toDp() }
                    val radius = if (panel) 22.dp else 27.dp
                    val side = if (panel) 8.dp else 9.dp
                    val edge = if (panel) 8.dp else 3.dp
                    val backdrop = Color(ui.canvasBg)
                    Box(Modifier.fillMaxWidth()) {
                        AndroidView(factory = { scroll }, modifier = Modifier
                            .fillMaxWidth().then(if (panel) Modifier else Modifier.fillMaxHeight())
                            .mochiBackdropSource(glass).drawBehind {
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
                        Box(Modifier.matchParentSize(), contentAlignment = Alignment.TopCenter) {
                            // A soft edge guards the few pixels above the title
                            // without covering the scrolling blur in the lens.
                            if (height > 0.dp) Box(Modifier.fillMaxWidth().height(height)
                                .background(Brush.verticalGradient(
                                    0f to backdrop, .19f to backdrop.copy(alpha = .78f),
                                    .68f to backdrop.copy(alpha = .32f), 1f to Color.Transparent
                                )))
                            val coat = if (ui.night()) Color(0x7114263C) else Color(0x67F5F9FF)
                            val left = side
                            val wide = if (panel || toolbar) Modifier.fillMaxWidth()
                                else Modifier.widthIn(max = 1090.dp).fillMaxWidth()
                            if (height > edge + 2.dp)
                                MochiGlassSurface(
                                    modifier = wide.padding(horizontal = left, vertical = 0.dp)
                                        .padding(top = edge).height(height - edge - 2.dp),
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
        if (heading is ViewGroup) {
            for (i in 0 until heading.childCount) {
                val target = heading.getChildAt(i)
                if (target.isClickable && target.background is GlassMaterial.Shell)
                    target.background = GlassMaterial.Shell.embedded(ui, 23f)
            }
        }
        shield.addView(heading, LayoutParams(-1, -2))
        addView(shield, LayoutParams(-1, -2))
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
