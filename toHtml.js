// Конвертер Telegram message entities → HTML-разметка.
// Поддерживает все типы из https://core.telegram.org/bots/api#html-style,
// включая blockquote и expandable blockquote.

export const escapeHtml = s =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const escapeAttr = s => escapeHtml(s).replace(/"/g, "&quot;");

function openClose(entity) {
  switch (entity.type) {
    case "bold":
      return ["<b>", "</b>"];
    case "italic":
      return ["<i>", "</i>"];
    case "underline":
      return ["<u>", "</u>"];
    case "strikethrough":
      return ["<s>", "</s>"];
    case "spoiler":
      return ["<tg-spoiler>", "</tg-spoiler>"];
    case "code":
      return ["<code>", "</code>"];
    case "pre":
      return entity.language
        ? [`<pre><code class="language-${escapeAttr(entity.language)}">`, "</code></pre>"]
        : ["<pre>", "</pre>"];
    case "text_link":
      return [`<a href="${escapeAttr(entity.url)}">`, "</a>"];
    case "text_mention":
      return [`<a href="tg://user?id=${entity.user.id}">`, "</a>"];
    case "custom_emoji":
      return [`<tg-emoji emoji-id="${escapeAttr(entity.custom_emoji_id)}">`, "</tg-emoji>"];
    case "date_time": {
      const format = entity.date_time_format
        ? ` format="${escapeAttr(entity.date_time_format)}"`
        : "";
      return [`<tg-time unix="${entity.unix_time}"${format}>`, "</tg-time>"];
    }
    case "blockquote":
      return ["<blockquote>", "</blockquote>"];
    case "expandable_blockquote":
      return ["<blockquote expandable>", "</blockquote>"];
    // url, mention, hashtag, cashtag, bot_command, email, phone_number —
    // Telegram подсвечивает их сам, теги не нужны
    default:
      return ["", ""];
  }
}

// Offset/length у entities заданы в UTF-16 code units — как раз то,
// чем оперируют строки JS, поэтому slice работает без пересчёта.
function serialize(text, entities, start, end) {
  let html = "";
  let pos = start;
  let i = 0;
  while (i < entities.length) {
    const entity = entities[i];
    if (entity.offset >= end) break;
    if (entity.offset > pos) {
      html += escapeHtml(text.slice(pos, entity.offset));
    }
    const entityEnd = entity.offset + entity.length;
    // Все последующие entities, начинающиеся внутри текущей, — её дети
    const children = [];
    let j = i + 1;
    while (j < entities.length && entities[j].offset < entityEnd) {
      children.push(entities[j]);
      j++;
    }
    const [open, close] = openClose(entity);
    html += open + serialize(text, children, entity.offset, entityEnd) + close;
    pos = entityEnd;
    i = j;
  }
  if (pos < end) {
    html += escapeHtml(text.slice(pos, end));
  }
  return html;
}

export function toHTML(text, entities = []) {
  const sorted = [...entities].sort(
    (a, b) => a.offset - b.offset || b.length - a.length
  );
  return serialize(text, sorted, 0, text.length);
}
