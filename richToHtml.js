// Конвертер RichMessage (Bot API 10.1+) → Rich HTML.
// Спецификация: https://core.telegram.org/bots/api#rich-html-style

import { escapeHtml, escapeAttr } from "./toHtml.js";

// У полученных медиа-блоков есть только file_id, а Rich HTML принимает
// только HTTP(S)-ссылки — подставляем заглушку, которую пользователь заменит
const MEDIA_URL = "https://example.com/replace-me";

function renderText(t) {
  if (t == null) return "";
  if (typeof t === "string") return escapeHtml(t);
  if (Array.isArray(t)) return t.map(renderText).join("");
  switch (t.type) {
    case "bold":
      return `<b>${renderText(t.text)}</b>`;
    case "italic":
      return `<i>${renderText(t.text)}</i>`;
    case "underline":
      return `<u>${renderText(t.text)}</u>`;
    case "strikethrough":
      return `<s>${renderText(t.text)}</s>`;
    case "spoiler":
      return `<tg-spoiler>${renderText(t.text)}</tg-spoiler>`;
    case "code":
      return `<code>${renderText(t.text)}</code>`;
    case "marked":
      return `<mark>${renderText(t.text)}</mark>`;
    case "subscript":
      return `<sub>${renderText(t.text)}</sub>`;
    case "superscript":
      return `<sup>${renderText(t.text)}</sup>`;
    case "date_time": {
      const format = t.date_time_format
        ? ` format="${escapeAttr(t.date_time_format)}"`
        : "";
      return `<tg-time unix="${t.unix_time}"${format}>${renderText(t.text)}</tg-time>`;
    }
    case "text_mention":
      return `<a href="tg://user?id=${t.user.id}">${renderText(t.text)}</a>`;
    case "custom_emoji":
      return `<tg-emoji emoji-id="${escapeAttr(t.custom_emoji_id)}">${escapeHtml(t.alternative_text ?? "")}</tg-emoji>`;
    case "mathematical_expression":
      return `<tg-math>${escapeHtml(t.expression)}</tg-math>`;
    case "url":
      return `<a href="${escapeAttr(t.url)}">${renderText(t.text)}</a>`;
    case "email_address":
      return `<a href="mailto:${escapeAttr(t.email_address)}">${renderText(t.text)}</a>`;
    case "phone_number":
      return `<a href="tel:${escapeAttr(t.phone_number)}">${renderText(t.text)}</a>`;
    case "anchor":
      return `<a name="${escapeAttr(t.name)}"></a>`;
    case "anchor_link":
      return `<a href="#${escapeAttr(t.anchor_name)}">${renderText(t.text)}</a>`;
    case "reference":
      return `<tg-reference name="${escapeAttr(t.name)}">${renderText(t.text)}</tg-reference>`;
    case "reference_link":
      return `<a href="#${escapeAttr(t.reference_name)}">${renderText(t.text)}</a>`;
    case "button":
      return renderButton(t.button);
    // mention, hashtag, cashtag, bot_command, bank_card_number —
    // Telegram распознаёт их в тексте сам
    default:
      return renderText(t.text);
  }
}

function renderButton(b) {
  const style = b.style ? ` style="${escapeAttr(b.style)}"` : "";
  let attrs;
  if (b.url) {
    attrs = `type="url"${style} url="${escapeAttr(b.url)}"`;
  } else if (b.callback_data !== undefined) {
    attrs = `type="callback_data"${style} data="${escapeAttr(b.callback_data)}"`;
  } else if (b.web_app) {
    attrs = `type="web_app"${style} url="${escapeAttr(b.web_app.url)}"`;
  } else if (b.login_url) {
    attrs = `type="login_url"${style} url="${escapeAttr(b.login_url.url)}"`;
    if (b.login_url.forward_text) attrs += ` forward-text="${escapeAttr(b.login_url.forward_text)}"`;
    if (b.login_url.request_write_access) attrs += " request-write-access";
  } else if (b.switch_inline_query !== undefined) {
    attrs = `type="switch_inline_query"${style} query="${escapeAttr(b.switch_inline_query)}"`;
  } else if (b.switch_inline_query_current_chat !== undefined) {
    attrs = `type="switch_inline_query_current_chat"${style} query="${escapeAttr(b.switch_inline_query_current_chat)}"`;
  } else if (b.switch_inline_query_chosen_chat) {
    const q = b.switch_inline_query_chosen_chat;
    attrs = `type="switch_inline_query_chosen_chat"${style} query="${escapeAttr(q.query ?? "")}"`;
    if (q.allow_user_chats) attrs += " allow-user-chats";
    if (q.allow_bot_chats) attrs += " allow-bot-chats";
    if (q.allow_group_chats) attrs += " allow-group-chats";
    if (q.allow_channel_chats) attrs += " allow-channel-chats";
  } else if (b.copy_text) {
    attrs = `type="copy_text"${style} text="${escapeAttr(b.copy_text.text)}"`;
  } else {
    attrs = `type="disabled"${style}`;
  }
  return `<tg-button ${attrs}>${renderText(b.text)}</tg-button>`;
}

const renderCite = credit => (credit ? `<cite>${renderText(credit)}</cite>` : "");

// RichBlockCaption { text, credit } → <figcaption>
const renderFigcaption = caption =>
  caption ? `<figcaption>${renderText(caption.text)}${renderCite(caption.credit)}</figcaption>` : "";

function renderListItem(item) {
  let attrs = "";
  if (item.value !== undefined) attrs += ` value="${item.value}"`;
  if (item.type) attrs += ` type="${escapeAttr(item.type)}"`;
  let content = "";
  if (item.has_checkbox) {
    content += `<input type="checkbox"${item.is_checked ? " checked" : ""}>`;
  }
  const blocks = item.blocks ?? [];
  // Единственный параграф разворачиваем в текст — <li><p>…</p></li> избыточен
  content +=
    blocks.length === 1 && blocks[0].type === "paragraph"
      ? renderText(blocks[0].text)
      : blocks.map(renderBlock).join("\n");
  return `<li${attrs}>${content}</li>`;
}

function renderTableCell(cell) {
  if (!cell.text) return ""; // невидимая ячейка (перекрыта colspan/rowspan)
  const tag = cell.is_header ? "th" : "td";
  let attrs = "";
  if (cell.colspan > 1) attrs += ` colspan="${cell.colspan}"`;
  if (cell.rowspan > 1) attrs += ` rowspan="${cell.rowspan}"`;
  if (cell.align) attrs += ` align="${escapeAttr(cell.align)}"`;
  if (cell.valign) attrs += ` valign="${escapeAttr(cell.valign)}"`;
  return `<${tag}${attrs}>${renderText(cell.text)}</${tag}>`;
}

function renderBlock(b) {
  switch (b.type) {
    case "paragraph":
      return `<p>${renderText(b.text)}</p>`;
    case "heading": {
      const level = Math.min(6, Math.max(1, b.size ?? 3));
      return `<h${level}>${renderText(b.text)}</h${level}>`;
    }
    case "pre":
      return b.language
        ? `<pre><code class="language-${escapeAttr(b.language)}">${renderText(b.text)}</code></pre>`
        : `<pre>${renderText(b.text)}</pre>`;
    case "footer":
      return `<footer>${renderText(b.text)}</footer>`;
    case "divider":
      return "<hr/>";
    case "mathematical_expression":
      return `<tg-math-block>${escapeHtml(b.expression)}</tg-math-block>`;
    case "anchor":
      return `<a name="${escapeAttr(b.name)}"></a>`;
    case "list": {
      const items = b.items ?? [];
      const ordered = items.some(
        item => item.value !== undefined || item.type !== undefined || /^\w+[.)]$/.test(item.label ?? "")
      );
      const tag = ordered ? "ol" : "ul";
      return `<${tag}>\n${items.map(renderListItem).join("\n")}\n</${tag}>`;
    }
    case "blockquote":
      return `<blockquote>${(b.blocks ?? []).map(renderBlock).join("\n")}${renderCite(b.credit)}</blockquote>`;
    case "expandable_blockquote":
      return `<blockquote expandable>${renderText(b.text)}${renderCite(b.credit)}</blockquote>`;
    case "pullquote":
      return `<aside>${renderText(b.text)}${renderCite(b.credit)}</aside>`;
    case "collage":
      return `<tg-collage>${(b.blocks ?? []).map(renderBlock).join("")}${renderFigcaption(b.caption)}</tg-collage>`;
    case "slideshow":
      return `<tg-slideshow>${(b.blocks ?? []).map(renderBlock).join("")}${renderFigcaption(b.caption)}</tg-slideshow>`;
    case "table": {
      let attrs = "";
      if (b.is_bordered) attrs += " bordered";
      if (b.is_striped) attrs += " striped";
      if (b.is_compact) attrs += " compact";
      const caption = b.caption ? `<caption>${renderText(b.caption)}</caption>\n` : "";
      const rows = (b.cells ?? [])
        .map(row => `<tr>${row.map(renderTableCell).join("")}</tr>`)
        .join("\n");
      return `<table${attrs}>${caption}${rows}</table>`;
    }
    case "details":
      return `<details${b.is_open ? " open" : ""}><summary>${renderText(b.summary)}</summary>${(b.blocks ?? []).map(renderBlock).join("\n")}</details>`;
    case "map": {
      const map = `<tg-map lat="${b.location.latitude}" long="${b.location.longitude}"${b.zoom !== undefined ? ` zoom="${b.zoom}"` : ""}/>`;
      return b.caption ? `<figure>${map}${renderFigcaption(b.caption)}</figure>` : map;
    }
    case "buttons": {
      const align = b.align ? ` align="${escapeAttr(b.align)}"` : "";
      return `<tg-button-row${align}>${(b.buttons ?? []).map(renderButton).join("")}</tg-button-row>`;
    }
    case "photo":
      return media(`<img src="${MEDIA_URL}"${b.has_spoiler ? " tg-spoiler" : ""}/>`, b.caption);
    case "video":
    case "animation":
      return media(`<video src="${MEDIA_URL}"${b.has_spoiler ? " tg-spoiler" : ""}></video>`, b.caption);
    case "audio":
    case "voice_note":
      return media(`<audio src="${MEDIA_URL}"></audio>`, b.caption);
    case "document":
      return media(`<tg-document src="${MEDIA_URL}"></tg-document>`, b.caption);
    case "thinking":
      return `<tg-thinking>${renderText(b.text)}</tg-thinking>`;
    default:
      return b.text !== undefined ? `<p>${renderText(b.text)}</p>` : "";
  }
}

const media = (tag, caption) =>
  caption ? `<figure>${tag}${renderFigcaption(caption)}</figure>` : tag;

export function richMessageToHtml(richMessage) {
  return (richMessage.blocks ?? []).map(renderBlock).join("\n");
}
