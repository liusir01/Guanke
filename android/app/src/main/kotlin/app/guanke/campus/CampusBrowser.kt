package app.guanke.campus

import android.content.Context
import android.view.View
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import java.util.function.IntConsumer
import ui.feice.mochi.anim.LocalMochiReduceMotion
import ui.feice.mochi.effect.glass.LocalMochiGlassShadow
import ui.feice.mochi.basic.MochiButton
import ui.feice.mochi.basic.MochiButtonDefaults
import ui.feice.mochi.basic.MochiButtonStyle
import ui.feice.mochi.effect.glass.MochiGlassSurface
import ui.feice.mochi.effect.glass.mochiBackdropSource
import ui.feice.mochi.effect.glass.rememberMochiBarBackdrop
import ui.feice.mochi.ios.MochiIosTheme
import ui.feice.mochi.theme.MochiTheme

/** A separate composition for browser chrome. Only host captions and loading
 * progress enter it. The page remains an independent focus and input target. */
internal class CampusBrowser(
    private val night: Boolean,
    private val animate: Boolean,
    private val login: Boolean
) {
    val background = if (night) 0xff101929.toInt() else 0xfff4f7fc.toInt()
    private val accent = if (night) 0xffabcfff.toInt() else 0xff084ba8.toInt()
    private val ink = if (night) 0xffeff4ff.toInt() else 0xff193151.toInt()
    private val danger = if (night) 0xffffabb4.toInt() else 0xffa21e36.toInt()
    private var caption by mutableStateOf(if (login) "东莞理工学院" else "学校教务系统")
    private var address by mutableStateOf("正在连接教务系统")
    private var progress by mutableIntStateOf(0)
    private var destination by mutableStateOf("")
    private var prompt by mutableStateOf<BrowserPrompt?>(null)

    fun address(title: String, host: String) {
        caption = title
        address = host
    }
    fun loading(percent: Int) { progress = percent.coerceIn(0, 100) }
    fun destination(label: String) { destination = label }

    // The native hosts restore no school state. Both compositions are disposed
    // on detach, and a new portal receives fresh state on every new session.
    private fun surface(context: Context, body: @Composable () -> Unit) = ComposeView(context).apply {
        id = View.generateViewId()
        isSaveEnabled = false
        setContent {
            MochiIosTheme(isDark = night, pureBlackDark = false, glass = true, blur = true) {
                CompositionLocalProvider(LocalMochiReduceMotion provides !animate,
                    LocalMochiGlassShadow provides { .22f }) { body() }
            }
        }
    }

    fun header(context: Context, close: Runnable, more: Runnable) = surface(context) {
        Column(Modifier.fillMaxWidth()) {
            BoxWithConstraints(Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 5.dp)) {
                val scale = LocalDensity.current.fontScale.coerceAtLeast(1f)
                val compact = maxWidth.value < 310f * scale
                val button = if (compact) 48.dp else (62f * scale).dp
                Toolbar {
                    Control(if (login) "取消" else "完成", if (login) "x" else "check",
                        Modifier.width(button), compact, close)
                    Column(Modifier.weight(1f).padding(horizontal = 5.dp, vertical = 4.dp)
                        .semantics(mergeDescendants = true) { heading() },
                        horizontalAlignment = Alignment.CenterHorizontally) {
                        if (caption.isNotBlank() && !(compact && scale > 1.4f)) {
                            IwText(caption, ink, 13, true, align = TextAlign.Center)
                        }
                        IwText(address, ink, if (caption.isEmpty()) 14 else 12.5f,
                            align = TextAlign.Center)
                    }
                    Control(if (login) "重试" else "更多", if (login) "refresh-cw" else "list",
                        Modifier.width(button), compact, more)
                }
            }
            LoadingLine()
        }
        prompt?.let { Prompt(it) }
    }

    fun footer(context: Context, back: Runnable, smaller: Runnable, larger: Runnable, locate: Runnable) =
        surface(context) {
            BoxWithConstraints(Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 5.dp)) {
                val scale = LocalDensity.current.fontScale.coerceAtLeast(1f)
                val wide = maxWidth.value >= 350f * scale
                val side = if (wide) 74.dp else 48.dp
                val compact = maxWidth.value - 3 * side.value < 84f * scale
                Toolbar {
                    Control("后退", "chevron-left", Modifier.width(side), !wide, back)
                    Control("缩小", "minus", Modifier.width(side), !wide, smaller)
                    Control("放大", "plus", Modifier.width(side), !wide, larger)
                    Control(destination, if (destination == "教务首页") "school" else "map-pin",
                        Modifier.weight(1f), compact, locate, true)
                }
            }
        }

    @Composable
    private fun Toolbar(content: @Composable RowScope.() -> Unit) {
        // Limit the glass source to this local tint. It must never sample
        // the webpage, credentials, file picker, or any underlying app view.
        val source = rememberMochiBarBackdrop(Color(background))
        val tint = if (night) Color(0xff213c63) else Color(0xffdceaff)
        Box(Modifier.fillMaxWidth()) {
            Box(Modifier.matchParentSize().clip(RoundedCornerShape(26.dp)).mochiBackdropSource(source)
                .background(Brush.horizontalGradient(listOf(tint, Color(background), tint))))
            MochiGlassSurface(modifier = Modifier.fillMaxWidth(), backdrop = source,
                material = MochiTheme.materials.bar, cornerRadius = 26.dp) {
                Row(Modifier.fillMaxWidth().padding(2.dp),
                    verticalAlignment = Alignment.CenterVertically, content = content)
            }
        }
    }

    @Composable
    private fun Control(label: String, glyph: String, modifier: Modifier, iconOnly: Boolean,
                        action: Runnable, showIcon: Boolean = false) {
        val spoken = if (iconOnly) modifier.semantics { contentDescription = label } else modifier
        Row(spoken.heightIn(min = 48.dp).clip(RoundedCornerShape(24.dp)).iwTap(label) { action.run() },
            horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
            if (iconOnly || showIcon) IwIcon(glyph, accent, 19)
            if (!iconOnly) {
                if (showIcon) Spacer(Modifier.width(5.dp))
                IwText(label, accent, 14, true, align = TextAlign.Center)
            }
        }
    }

    @Composable
    private fun LoadingLine() {
        val fraction = progress / 100f
        val track = Modifier.fillMaxWidth().height(3.dp)
        if (fraction >= 1f) Spacer(track)
        else Box(track.semantics { progressBarRangeInfo = ProgressBarRangeInfo(fraction, 0f..1f) }
            .background(Color(accent).copy(alpha = .12f))) {
            if (fraction > 0f) Box(Modifier.fillMaxWidth(fraction).fillMaxHeight().background(Color(accent)))
        }
    }

    private class BrowserPrompt(
        val title: String,
        val message: String,
        val options: List<String>,
        val cancel: String,
        val destructive: Int,
        val choose: IntConsumer
    )

    fun menu(items: Array<String>, select: IntConsumer) {
        prompt = BrowserPrompt("教务窗口", "", items.toList(), "取消", items.lastIndex, select)
    }

    fun confirmClear(clear: Runnable) {
        prompt = BrowserPrompt("清除教务会话？", "清除应用内的学校登录 Cookie 和网页缓存。已导入的个人课表会保留。",
            listOf("清除"), "取消", 0) { clear.run() }
    }

    fun failure(retry: Runnable, external: Runnable) {
        if (prompt == null) prompt = BrowserPrompt("学校页面暂时无法打开", "请检查网络，或用浏览器打开学校网站。",
            listOf("重试", "系统浏览器"), "关闭", -1) { if (it == 0) retry.run() else external.run() }
    }

    @Composable
    private fun Prompt(model: BrowserPrompt) {
        key(model) {
            val dismiss = { if (prompt === model) prompt = null }
            Dialog(onDismissRequest = dismiss) {
                Column(Modifier.fillMaxWidth().background(Color(background), RoundedCornerShape(26.dp))
                    .verticalScroll(rememberScrollState()).padding(18.dp),
                    verticalArrangement = Arrangement.spacedBy(9.dp)) {
                    IwText(model.title, ink, 19, true, Modifier.semantics { heading() })
                    if (model.message.isNotBlank()) IwText(model.message, ink, 15)
                    model.options.forEachIndexed { index, title ->
                        PromptButton(title, index == model.destructive) {
                            if (prompt === model) {
                                prompt = null
                                model.choose.accept(index)
                            }
                        }
                    }
                    PromptButton(model.cancel, false, dismiss)
                }
            }
        }
    }

    @Composable
    private fun PromptButton(label: String, destructive: Boolean, click: () -> Unit) {
        val tone = if (destructive) danger else accent
        val style = MochiButtonStyle.Glass
        MochiButton(onClick = click, modifier = Modifier.fillMaxWidth(), style = style,
            cornerRadius = 20.dp, minHeight = 48.dp,
            behavior = MochiButtonDefaults.behavior(yieldToScroll = true).campusPress(),
            colors = MochiButtonDefaults.colors(style).copy(container = Color(tone).copy(alpha = .10f)),
            contentPadding = PaddingValues(10.dp)) {
            IwText(label, tone, 15, true, align = TextAlign.Center)
        }
    }
}
