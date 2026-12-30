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
import android.app.Dialog
import android.graphics.drawable.ColorDrawable
import android.net.Uri
import android.view.View
import android.view.WindowManager
import androidx.activity.ComponentDialog
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.view.WindowCompat
import ui.feice.mochi.anim.LocalMochiReduceMotion
import ui.feice.mochi.effect.glass.LocalMochiGlassShadow
import ui.feice.mochi.effect.glass.LocalMochiBackdrop
import ui.feice.mochi.effect.glass.mochiBackdropSource
import ui.feice.mochi.effect.glass.rememberMochiBarBackdrop
import ui.feice.mochi.ios.MochiIosTheme

/** Each reader owns a separate window, its lifecycle and its backdrop.
 * Documents and public pages never share the application's script bridge. */
internal object OutlineSheet {
    private fun window(host: MainActivity, content: @Composable (NativeUI, () -> Unit) -> Unit): Dialog {
        val ui = host.windowUI()
        val dark = ui.night()
        val theme = if (dark) android.R.style.Theme_Material_NoActionBar else android.R.style.Theme_Material_Light_NoActionBar
        val dialog = ComponentDialog(host, theme)
        dialog.setCanceledOnTouchOutside(false)
        val window = requireNotNull(dialog.window)
        window.setBackgroundDrawable(ColorDrawable(ui.canvasBg))
        window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val root = ComposeView(dialog.context).apply {
            importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS
            setContent {
                MochiIosTheme(isDark = dark, pureBlackDark = false, glass = true, blur = true) {
                    CompositionLocalProvider(LocalMochiReduceMotion provides !host.allowMotion(),
                        LocalMochiGlassShadow provides { .22f }) {
                        Box(Modifier.fillMaxSize().background(Color(ui.canvasBg)).safeDrawingPadding()) {
                            content(ui) { dialog.dismiss() }
                        }
                    }
                }
            }
        }
        dialog.setContentView(root)
        dialog.setOnShowListener {
            window.setLayout(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT)
            val controller = WindowCompat.getInsetsController(window, root)
            controller.isAppearanceLightStatusBars = !dark
            controller.isAppearanceLightNavigationBars = !dark
            root.requestApplyInsets()
        }
        return dialog
    }

    @JvmStatic fun loading(host: MainActivity, cancel: Runnable): Dialog = window(host) { ui, close ->
        val stop = { cancel.run(); close() }
        BackHandler { stop() }
        OutlineMessage(ui, "正在读取学院资料", "") {
            IwAction(ui, "取消", "x", onClick = stop)
        }
    }.apply { setOnCancelListener { cancel.run() } }

    @JvmStatic fun problem(
        host: MainActivity, message: String, label: String, primary: Runnable, website: Runnable?
    ): Dialog = window(host) { ui, close ->
        OutlineMessage(ui, "暂时无法预览", message) {
            IwAction(ui, label, if (label == "重试") "refresh-cw" else "external-link", primary = true) {
                close()
                primary.run()
            }
            if (website != null) IwAction(ui, "学院网站", "globe") { close(); website.run() }
            IwAction(ui, "关闭", "x", onClick = close)
        }
    }

    @JvmStatic fun website(host: MainActivity, source: String, title: String, link: OutlinePage.FileLink): Dialog =
        window(host) { ui, close -> OutlineWebsite(host, ui, source, title, link, close) }

    @JvmStatic fun pdf(
        host: MainActivity, file: File, title: String, queue: ExecutorService, original: Runnable, failed: Runnable
    ): Dialog = window(host) { ui, close ->
        OutlinePdf(ui, file, title, queue, null, original, close) { failed.run() }
    }

    @JvmStatic fun text(
        host: MainActivity, doc: OutlineWord, title: String, ext: String,
        original: Runnable, file: File, queue: ExecutorService
    ): Dialog = window(host) { ui, close ->
        OutlineText(ui, doc, title, ext, original, file, queue, close)
    }
}

@Composable private fun OutlineMessage(ui: NativeUI, title: String, message: String, actions: @Composable () -> Unit) {
    val source = rememberMochiBarBackdrop(Color(ui.canvasBg))
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Box(Modifier.matchParentSize().mochiBackdropSource(source).background(Brush.verticalGradient(
            listOf(Color(ui.canvasBg), Color(ui.pale(0)), Color(ui.canvasBg)))))
        CompositionLocalProvider(LocalMochiBackdrop provides source) {
            Column(Modifier.widthIn(max = 460.dp).fillMaxWidth().verticalScroll(rememberScrollState()).padding(24.dp),
                horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
                IwIcon(if (message.isEmpty()) "hourglass" else "book-open", ui.blue, 30)
                IwText(title, ui.ink, 20, true, Modifier.semantics { heading(); liveRegion = LiveRegionMode.Polite })
                if (message.isNotEmpty()) IwText(message, ui.muted, 15)
                actions()
            }
        }
    }
}

// Feed glass only from the document layer. Its actual header/footer heights
// are measured on resize or a change of font scale, including the IME.
@Composable internal fun OutlineFrame(
    ui: NativeUI, title: String, subtitle: String, close: () -> Unit,
    tools: @Composable RowScope.() -> Unit,
    search: @Composable () -> Unit = {},
    bottom: @Composable () -> Unit = {},
    document: @Composable (PaddingValues) -> Unit
) {
    val source = rememberMochiBarBackdrop(Color(ui.canvasBg))
    val density = LocalDensity.current
    var top by remember { mutableStateOf(66.dp) }
    var footer by remember { mutableStateOf(0.dp) }
    val paper = Color(ui.canvasBg)
    BoxWithConstraints(Modifier.fillMaxSize()) {
        val slim = maxHeight < 320.dp
        val short = slim || maxWidth < 370.dp * density.fontScale
        Box(Modifier.fillMaxSize().mochiBackdropSource(source)
            .background(Brush.verticalGradient(listOf(Color(ui.pale(0)), paper, paper, Color(ui.pale(3)))))) {
            document(PaddingValues(top = top, bottom = footer))
        }
        CompositionLocalProvider(LocalMochiBackdrop provides source) {
            Column(Modifier.fillMaxWidth().onSizeChanged { top = with(density) { it.height.toDp() } }
                .background(paper.copy(alpha = .88f)).padding(horizontal = 8.dp, vertical = 5.dp)) {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                    IwAction(ui, "关闭阅读", "x", iconOnly = true, onClick = close)
                    Column(Modifier.weight(1f).clearAndSetSemantics {
                        heading()
                        contentDescription = dashJoin(title, subtitle)
                    }) {
                        IwText(title, ui.ink, 16, true, maxLines = if (short) 1 else 2)
                        if (!short && subtitle.isNotEmpty()) IwText(subtitle, ui.muted, 12, maxLines = 1)
                    }
                    IwBar(ui, content = tools)
                }
                search()
            }
            Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth()
                .onSizeChanged { footer = with(density) { it.height.toDp() } }
                .background(paper.copy(alpha = .89f))) { bottom() }
        }
    }
}

@Composable private fun OutlineWebsite(
    host: MainActivity, ui: NativeUI, source: String, title: String, link: OutlinePage.FileLink, close: () -> Unit
) {
    var progress by remember { mutableIntStateOf(0) }
    var back by remember { mutableStateOf(false) }
    val engine = remember(source) {
        OutlinePage(host, source, link, object : OutlinePage.State {
            override fun progress(percent: Int) { progress = percent }
            override fun history(canGoBack: Boolean) { back = canGoBack }
            override fun gone() = close()
        })
    }
    val browser = engine.browser
    BackHandler(enabled = back) { if (browser.canGoBack()) browser.goBack() }
    OutlineFrame(ui, title, Uri.parse(source).host.orEmpty(), close, tools = {
        IwAction(ui, "上一页", "chevron-left", iconOnly = true, enabled = back) {
            if (browser.canGoBack()) browser.goBack()
        }
        IwAction(ui, "重新加载", "refresh-cw", iconOnly = true) {
            if (browser.url == null) browser.loadUrl(source) else browser.reload()
        }
    }, search = {
        if (progress < 100) DashProgress(progress / 100.0, ui.blue)
    }) { padding ->
        // Only the sandboxed WebView renders HTML. Navigation, loading and
        // attachments are owned by the Compose window and the URL policy.
        AndroidView(factory = { browser }, modifier = Modifier.fillMaxSize().padding(padding),
            onReset = null, onRelease = { engine.release() })
    }
}
