package app.guanke.campus

import android.view.View
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.util.function.IntConsumer
import kotlinx.collections.immutable.toImmutableList
import kotlinx.coroutines.delay
import org.json.JSONArray
import ui.feice.mochi.anim.LocalMochiReduceMotion
import ui.feice.mochi.basic.MochiSegmentedControl
import ui.feice.mochi.basic.MochiSegmentedDefaults
import ui.feice.mochi.ios.MochiIosTheme

/** The enclosing native row has already measured the longest caption and
 * verified that the actions form a single mutually exclusive group. */
internal object CampusSegments {
    private data class Item(val caption: String, val icon: Int, val normal: Color, val accent: Color)

    @JvmStatic
    fun create(ui: NativeUI, choices: JSONArray, checked: Int, from: Int, select: IntConsumer): View {
        val dark = ui.night()
        val selectedInk = if (dark) 0xFFD8EBFF.toInt() else 0xFF003679.toInt()
        val items = List(choices.length()) { index ->
            val item = choices.getJSONObject(index)
            val glyph = item.optString("glyph")
            Item(Panels.caption(item), if (glyph.isEmpty()) 0 else Glyph.id(ui.host, glyph),
                Color(ui.statusInk(item, ui.muted)), Color(ui.statusInk(item, selectedInk)))
        }
        val titles = items.map { it.caption }.toImmutableList()
        val icons = items.any { it.icon != 0 }
        val decorated = icons || items.any { it.normal != Color(ui.muted) || it.accent != Color(selectedInk) }
        val animate = ui.motion()
        return ComposeView(ui.host).apply {
            setContent {
                MochiIosTheme(isDark = dark, pureBlackDark = false) {
                    CompositionLocalProvider(LocalMochiReduceMotion provides !animate) {
                        var current by remember {
                            mutableIntStateOf(if (animate && from in items.indices) from else checked)
                        }
                        LaunchedEffect(Unit) { current = checked }
                        // The bridge replaces the row on success. If it declines
                        // the edit, restore its last confirmed value in place.
                        LaunchedEffect(current) {
                            if (current != checked) {
                                delay(650)
                                current = checked
                            }
                        }
                        Box(Modifier.fillMaxWidth()) {
                            MochiSegmentedControl(
                                selectedIndex = current,
                                onSelect = { index ->
                                    if (index in items.indices && index != current) {
                                        current = index
                                        select.accept(index)
                                    }
                                },
                                items = titles,
                                modifier = Modifier.fillMaxWidth(),
                                colors = MochiSegmentedDefaults.colors(
                                    track = if (dark) Color(0xFF1B2C43) else Color(0xFFEAF1FA),
                                    thumb = if (dark) Color(0xFF285187) else Color(0xFFCBE3FF),
                                    selectedContent = if (decorated) Color.Transparent else Color(selectedInk),
                                    content = if (decorated) Color.Transparent else Color(ui.muted)
                                ),
                                behavior = MochiSegmentedDefaults.behavior(
                                    height = if (icons) 60.dp else 48.dp, pressScale = 1.05f
                                )
                            )
                            // 0.8.5 accepts strings only. Keep the real captions
                            // in Mochi for TalkBack, keyboard input and gestures.
                            // The optional foreground has no pointer handlers.
                            if (decorated) {
                                Row(Modifier.matchParentSize().padding(horizontal = 2.dp)
                                    .clearAndSetSemantics {}) {
                                    items.forEachIndexed { index, item ->
                                        Label(item, index == current, Modifier.weight(1f).fillMaxHeight())
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    @Composable
    private fun Label(item: Item, selected: Boolean, modifier: Modifier) {
        val ink = if (selected) item.accent else item.normal
        Column(modifier, horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center) {
            if (item.icon != 0) {
                Image(painterResource(item.icon), null, Modifier.size(17.dp), colorFilter = ColorFilter.tint(ink))
                Spacer(Modifier.height(4.dp))
            }
            BasicText(item.caption, style = TextStyle(color = ink, fontSize = 13.sp, lineHeight = 18.sp,
                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium))
        }
    }
}
