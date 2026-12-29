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
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import kotlin.math.ceil
import kotlin.math.sqrt
import ui.feice.mochi.basic.MochiTextField

private class OutlineHit(val row: Int, val column: Int)

private fun findOutline(doc: OutlineWord, term: String): List<OutlineHit> = buildList {
    doc.blocks.forEachIndexed { row, block ->
        val found = block.text.indexOfFirst { it.contains(term, ignoreCase = true) }
        if (found >= 0) add(OutlineHit(row, block.spans.take(found).sum()))
    }
}

// One measured width per underlying table column, even across merged cells.
// Every visible row in that table shares one scroll state and scroll extent.
private fun outlineWidths(doc: OutlineWord, em: Float, inset: Int, viewport: Int): Map<Int, IntArray> {
    val tables = mutableMapOf<Int, IntArray>()
    for (block in doc.blocks) {
        if (block.table == 0) continue
        val widths = tables.getOrPut(block.table) { IntArray(64) }
        var column = 0
        block.text.forEachIndexed { i, text ->
            val span = block.spans[i]
            val units = ceil(sqrt(text.length * 3.0)).toInt().coerceIn(3, 15)
            val pixels = ceil((units * em + inset).toDouble() / span).toInt()
            repeat(span) {
                widths[column] = maxOf(widths[column], pixels)
                column++
            }
        }
    }
    tables.values.forEach { widths ->
        val used = widths.count { it > 0 }
        val extra = viewport - widths.sum()
        if (extra > 0 && used > 0) for (i in 0 until used) widths[i] += extra / used
    }
    return tables
}

@Composable internal fun OutlineText(
    ui: NativeUI, doc: OutlineWord, title: String, ext: String, original: Runnable,
    file: File, queue: ExecutorService, close: () -> Unit
) {
    val list = rememberLazyListState()
    val density = LocalDensity.current
    val focus = LocalFocusManager.current
    val requester = remember { FocusRequester() }
    var gallery by remember { mutableStateOf(false) }
    var search by remember { mutableStateOf(false) }
    var query by remember { mutableStateOf("") }
    var term by remember { mutableStateOf("") }
    var hits by remember { mutableStateOf<List<OutlineHit>>(emptyList()) }
    var selected by remember { mutableIntStateOf(0) }
    var font by remember { mutableIntStateOf(16) }
    val current = hits.getOrNull(selected)
    val tables = remember(doc) { doc.blocks.filter { it.table > 0 }.associate { it.table to ScrollState(0) } }
    fun searchMode(open: Boolean) {
        search = open
        if (!open) {
            focus.clearFocus()
            query = ""
        }
    }
    BackHandler(enabled = gallery || search) {
        if (gallery) gallery = false else searchMode(false)
    }
    LaunchedEffect(query) {
        val key = query.trim()
        if (key.isNotEmpty()) delay(180)
        hits = if (key.isEmpty()) emptyList() else withContext(Dispatchers.Default) { findOutline(doc, key) }
        selected = 0
        term = key
    }
    if (gallery) {
        OutlinePdf(ui, file, title, queue, doc, original, { gallery = false }) {
            gallery = false
            ui.host.note("这张插图暂时无法读取，请打开原件查看。")
        }
        return
    }
    val counter = if (term.isEmpty()) "" else if (hits.isEmpty()) "未找到" else (selected + 1).toString() + " / " + hits.size
    BoxWithConstraints(Modifier.fillMaxSize()) {
        val inner = with(density) { constraints.maxWidth - 28.dp.roundToPx() }
        val slim = maxHeight < 320.dp
        val narrow = maxWidth < 410.dp * density.fontScale
        val widths = remember(doc, inner, font, density) {
            with(density) { outlineWidths(doc, font.sp.toPx(), 22.dp.roundToPx(), inner) }
        }
        LaunchedEffect(current, widths) {
            val result = current ?: return@LaunchedEffect
            list.scrollToItem(result.row)
            val table = doc.blocks[result.row].table
            val row = widths[table] ?: return@LaunchedEffect
            withFrameNanos { }
            tables[table]?.scrollTo(row.take(result.column).sum())
        }
        OutlineFrame(ui, title, ext.uppercase() + " · 正文与表格 · 字号 $font", close, tools = {
            IwAction(ui, if (search) "收起查找" else "查找正文", "search", iconOnly = true) { searchMode(!search) }
            IwAction(ui, "用其他应用打开文件", "external-link", iconOnly = true) { original.run() }
        }, search = {
            if (search) {
                Row(Modifier.fillMaxWidth().padding(top = 5.dp),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    MochiTextField(value = query, onValueChange = { query = it.take(64) },
                        modifier = Modifier.weight(1f).focusRequester(requester),
                        placeholder = "查找正文", singleLine = true,
                        keyboardOptions = KeyboardOptions(autoCorrectEnabled = false, imeAction = ImeAction.Search),
                        keyboardActions = KeyboardActions(onSearch = { focus.clearFocus() }))
                    if (counter.isNotEmpty()) IwText(counter, ui.muted, 12, modifier = Modifier
                        .widthIn(max = 82.dp).semantics { liveRegion = LiveRegionMode.Polite }, numeric = true)
                    IwBar(ui) {
                        IwAction(ui, "上一处", "chevron-up", enabled = hits.isNotEmpty(), iconOnly = true) {
                            if (hits.isNotEmpty()) selected = Math.floorMod(selected - 1, hits.size)
                        }
                        IwAction(ui, "下一处", "chevron-down", enabled = hits.isNotEmpty(), iconOnly = true) {
                            if (hits.isNotEmpty()) selected = (selected + 1) % hits.size
                        }
                    }
                }
                LaunchedEffect(requester) { requester.requestFocus() }
            }
        }, bottom = {
            if (!slim || !search) {
                Row(Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 5.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    if (!narrow && !slim) {
                        val hint = if (doc.images.isEmpty()) "左右滑动查看表格，插图请在完整文档中查看" else "表格可横滑"
                        IwText(hint, ui.muted, 12, modifier = Modifier.weight(1f))
                    } else Spacer(Modifier.weight(1f))
                    if (doc.images.isNotEmpty()) {
                        IwAction(ui, "插图 " + doc.images.size, "scan-line", iconOnly = narrow && density.fontScale > 1.45f) {
                            focus.clearFocus()
                            gallery = true
                        }
                    }
                    IwBar(ui) {
                        IwAction(ui, "缩小字号", "minus", enabled = font > 12, iconOnly = true) { font = maxOf(12, font - 2) }
                        IwAction(ui, "放大字号", "plus", enabled = font < 28, iconOnly = true) { font = minOf(28, font + 2) }
                    }
                }
            }
        }) { padding ->
            LazyColumn(Modifier.fillMaxSize().padding(horizontal = 14.dp), state = list,
                contentPadding = PaddingValues(top = padding.calculateTopPadding() + 8.dp,
                    bottom = padding.calculateBottomPadding() + 22.dp)) {
                items(doc.blocks.size, contentType = { doc.blocks[it].table != 0 }) { position ->
                    val block = doc.blocks[position]
                    val active = current?.row == position
                    if (block.table == 0) {
                        OutlineParagraph(ui, block.text[0], block.heading, term, active,
                            if (block.heading) font + 2 else font, false,
                            Modifier.fillMaxWidth().padding(start = 4.dp, end = 4.dp,
                                top = if (block.heading) 13.dp else 5.dp, bottom = 6.dp))
                    } else {
                        val table = widths.getValue(block.table)
                        val total = with(density) { table.sum().toDp() }
                        Row(Modifier.horizontalScroll(tables.getValue(block.table)).width(total).height(IntrinsicSize.Max)) {
                            var column = 0
                            block.text.forEachIndexed { i, cell ->
                                var pixels = 0
                                repeat(block.spans[i]) { pixels += table[column++] }
                                val background = when {
                                    block.heading -> ui.pale(0)
                                    (position + i) % 2 == 0 -> ui.fieldBg
                                    else -> ui.card
                                }
                                Box(Modifier.width(with(density) { pixels.toDp() }).fillMaxHeight()
                                    .background(Color(background)).padding(horizontal = 9.dp, vertical = 10.dp)) {
                                    OutlineParagraph(ui, cell, block.heading, term, active,
                                        maxOf(12, font - 1), true, Modifier.fillMaxWidth())
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable private fun OutlineParagraph(
    ui: NativeUI, text: String, heading: Boolean, term: String, active: Boolean, font: Int,
    cell: Boolean, modifier: Modifier
) {
    val annotated = remember(text, term, active) {
        buildAnnotatedString {
            append(text)
            if (term.isNotEmpty()) {
                val match = SpanStyle(color = Color(0xff251703),
                    background = if (active) Color(0xffffce56) else Color(0xffffeca8))
                var start = 0
                var count = 0
                while (count++ < 120) {
                    val at = text.indexOf(term, start, ignoreCase = true)
                    if (at < 0) break
                    start = at + term.length
                    addStyle(match, at, start)
                }
            }
        }
    }
    SelectionContainer {
        BasicText(annotated, modifier.then(if (heading && !cell) Modifier.semantics { heading() } else Modifier),
            style = TextStyle(color = Color(if (heading && cell) ui.blue else ui.ink),
                fontSize = font.sp, lineHeight = (font * if (cell) 1.4f else 1.52f).sp,
                fontWeight = if (heading) FontWeight.SemiBold else FontWeight.Normal))
    }
}
