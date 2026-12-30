package app.guanke.campus

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.*
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import ui.feice.mochi.anim.LocalMochiReduceMotion
import ui.feice.mochi.basic.*
import ui.feice.mochi.effect.glass.MochiGlassSurface
import ui.feice.mochi.theme.MochiTheme

/** Bound the glass lift to the button's own gutter, even for a wide row. */
internal fun MochiButtonBehavior.campusPress() = copy(pressScale = 1.018f, follow = 1.dp, maxGrow = 1.5.dp)

@Composable internal fun IwText(
    text: String, color: Int, size: Number = 15, bold: Boolean = false,
    modifier: Modifier = Modifier, maxLines: Int = Int.MAX_VALUE,
    align: TextAlign = TextAlign.Start, numeric: Boolean = false
) {
    val em = size.toFloat()
    BasicText(text, modifier, maxLines = maxLines.coerceAtLeast(1),
        overflow = if (maxLines < Int.MAX_VALUE) TextOverflow.Ellipsis else TextOverflow.Clip,
        style = TextStyle(color = Color(color), fontSize = em.sp, lineHeight = (em * 1.36f).sp,
            textAlign = align, fontWeight = if (bold) FontWeight.SemiBold else FontWeight.Normal,
            fontFeatureSettings = if (numeric) "tnum" else null))
}

@Composable internal fun IwIcon(
    name: String, color: Int, size: Number = 20, modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val id = remember(context, name) { Glyph.id(context, name) }
    Image(painterResource(id), null, modifier.size(size.toFloat().dp),
        colorFilter = ColorFilter.tint(Color(color)))
}

@Composable internal fun IwTile(ui: NativeUI, name: String, tone: Int, size: Number = 36) {
    val edge = size.toFloat()
    Box(Modifier.size(edge.dp).background(Color(ui.pale(tone)), RoundedCornerShape((edge * .31f).dp)),
        contentAlignment = Alignment.Center) {
        IwIcon(name, if (ui.night()) ui.front(tone) else NativeUI.mix(ui.tint(tone), 0xff071935.toInt(), .24f), edge * .55f)
    }
}

/** Text rows and cards are flat. Feedback stays within their hit area, even on a long press. */
@OptIn(ExperimentalFoundationApi::class)
@Composable internal fun Modifier.iwTap(
    label: String, onLongClick: (() -> Unit)? = null, onClick: () -> Unit
): Modifier {
    val interaction = remember { MutableInteractionSource() }
    val reduced = LocalMochiReduceMotion.current == true
    val pressed by interaction.collectIsPressedAsState()
    val down = animateFloatAsState(if (pressed) 1f else 0f,
        tween(if (reduced) 0 else if (pressed) 78 else 148), label = "press")
    return graphicsLayer {
        if (!reduced) { scaleX = 1f - .025f * down.value; scaleY = scaleX }
        alpha = 1f - .21f * down.value
    }.combinedClickable(interactionSource = interaction, indication = null,
        onClickLabel = label.takeIf { it.isNotBlank() }, role = Role.Button, onLongClick = onLongClick, onClick = onClick)
}

private val LocalInBar = compositionLocalOf { false }

@Composable internal fun IwBar(
    ui: NativeUI, modifier: Modifier = Modifier, content: @Composable RowScope.() -> Unit
) {
    MochiGlassSurface(modifier = modifier, material = MochiTheme.materials.bar, cornerRadius = 26.dp) {
        CompositionLocalProvider(LocalInBar provides true) {
            Row(Modifier.padding(2.dp), verticalAlignment = Alignment.CenterVertically, content = content)
        }
    }
}

@Composable internal fun IwAction(
    ui: NativeUI, label: String, glyph: String, modifier: Modifier = Modifier,
    primary: Boolean = false, danger: Boolean = false, iconOnly: Boolean = false,
    enabled: Boolean = true, onClick: () -> Unit
) {
    val style = if (primary) MochiButtonStyle.ProminentGlass else MochiButtonStyle.Glass
    val ink = when {
        danger -> if (ui.night()) 0xffffadb0.toInt() else 0xffa51b38.toInt()
        primary -> 0xffffffff.toInt()
        else -> ui.blue
    }
    val base = when {
        primary -> if (ui.night()) Color(0xff235dbb) else Color(0xff195ac6)
        else -> Color(ink).copy(alpha = if (danger) .09f else .07f)
    }
    val mod = if (iconOnly) modifier.semantics { contentDescription = label } else modifier
    val content: @Composable RowScope.() -> Unit = {
        if (glyph.isNotBlank()) IwIcon(glyph, ink, if (iconOnly) 20 else 18)
        if (!iconOnly) {
            if (glyph.isNotBlank()) Spacer(Modifier.width(6.dp))
            IwText(label, ink, 14, true, Modifier.weight(1f, fill = false), align = TextAlign.Center)
        }
    }
    if (LocalInBar.current && !primary) {
        val target = if (enabled) mod.iwTap(label, onClick = onClick)
            else mod.graphicsLayer { alpha = .42f }.semantics { disabled() }
        Row(target.defaultMinSize(46.dp, 46.dp).padding(horizontal = if (iconOnly) 0.dp else 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center, content = content)
    } else {
        val colors = MochiButtonDefaults.colors(style).copy(container = base, content = Color(ink))
        val behavior = MochiButtonDefaults.behavior(yieldToScroll = true).campusPress()
        if (iconOnly) {
            MochiIconButton(onClick = onClick, modifier = mod, enabled = enabled, size = 46.dp,
                style = style, colors = colors, behavior = behavior) { IwIcon(glyph, ink, 20) }
        } else {
            MochiButton(onClick = onClick, modifier = mod, enabled = enabled, style = style, minHeight = 48.dp,
                cornerRadius = 24.dp, behavior = behavior, colors = colors,
                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 9.dp), content = content)
        }
    }
}
