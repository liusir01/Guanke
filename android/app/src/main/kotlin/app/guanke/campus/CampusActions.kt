package app.guanke.campus

import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.LinearLayout
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInWindow
import androidx.compose.ui.platform.ComposeView
import ui.feice.mochi.anim.LocalMochiReduceMotion
import ui.feice.mochi.effect.glass.MochiGlassSurface
import ui.feice.mochi.effect.glass.mochiBackdropSource
import ui.feice.mochi.effect.glass.rememberMochiBarBackdrop
import ui.feice.mochi.ios.MochiIosTheme
import ui.feice.mochi.theme.MochiTheme

/** Inline navigation groups sit on the root wallpaper. Sample its exact
 * window crop, before painting any controls, and share it across the group. */
internal class CampusActions(ui: NativeUI, private val actions: ViewGroup) : FrameLayout(ui.context) {
    private val lens = ComposeView(context).apply {
        importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
        setContent {
            MochiIosTheme(isDark = ui.night(), pureBlackDark = false) {
                CompositionLocalProvider(LocalMochiReduceMotion provides !ui.motion()) {
                    val source = rememberMochiBarBackdrop(Color(ui.canvasBg))
                    val origin = remember { IntArray(2) }
                    var offset by remember { mutableStateOf(Offset.Zero) }
                    Box(Modifier.fillMaxSize().onGloballyPositioned { coordinates ->
                        ui.getLocationInWindow(origin)
                        offset = coordinates.positionInWindow() - Offset(origin[0].toFloat(), origin[1].toFloat())
                    }) {
                        Box(Modifier.matchParentSize().clip(RoundedCornerShape(50))
                            .mochiBackdropSource(source).drawBehind {
                                drawIntoCanvas {
                                    val c = it.nativeCanvas
                                    val save = c.save()
                                    c.translate(-offset.x, -offset.y)
                                    ui.background?.draw(c)
                                    c.restoreToCount(save)
                                }
                            })
                        MochiGlassSurface(modifier = Modifier.matchParentSize(), backdrop = source,
                            material = MochiTheme.materials.bar) {}
                    }
                }
            }
        }
    }

    init {
        for (i in 0 until actions.childCount) {
            val item = actions.getChildAt(i)
            if (item.background is GlassMaterial.Shell)
                item.background = GlassMaterial.Shell.embedded(ui, 23f)
        }
        addView(lens, LayoutParams(-1, -1))
        addView(actions, LayoutParams(-2, -2))
    }

    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        // The native labels, including accessible font scaling, own the size.
        actions.measure(widthMeasureSpec, heightMeasureSpec)
        val w = actions.measuredWidth
        val h = actions.measuredHeight
        // ListView premeasures header rows off-window. A detached ComposeView
        // has no lifecycle or recomposer. Size it only when it can draw.
        if (lens.isAttachedToWindow) sizeLens(w, h)
        setMeasuredDimension(w, h)
    }

    private fun sizeLens(w: Int, h: Int) {
        lens.measure(MeasureSpec.makeMeasureSpec(w, MeasureSpec.EXACTLY),
            MeasureSpec.makeMeasureSpec(h, MeasureSpec.EXACTLY))
    }

    override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
        if (lens.isAttachedToWindow && (lens.measuredWidth != width || lens.measuredHeight != height))
            sizeLens(width, height)
        super.onLayout(changed, left, top, right, bottom)
    }

    companion object {
        /** On a wide tablet the dock occupies the centre, so group only the
         * trailing toolbar. The native tab order and hit areas stay intact. */
        @JvmStatic fun trailing(ui: NativeUI, bar: LinearLayout, count: Int) {
            val first = bar.childCount - count
            if (first < 0 || count < 1) return
            val cluster = ui.row()
            repeat(count) {
                val item = bar.getChildAt(first)
                bar.removeViewAt(first)
                val slot = item.layoutParams as LinearLayout.LayoutParams
                slot.leftMargin = if (it == 0) 0 else ui.dp(3f)
                cluster.addView(item, slot)
            }
            ui.addSpace(bar, CampusActions(ui, cluster), 6)
        }
    }
}
