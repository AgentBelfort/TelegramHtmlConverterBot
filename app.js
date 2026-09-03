import { Telegraf } from "telegraf";
import { message } from "telegraf/filters";
import { pre } from "telegraf/format";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { toHTML } from "./toHtml.js";
import { richMessageToHtml } from "./richToHtml.js";

// Подхватываем .env рядом со скриптом (работает при любом способе запуска и любой версии Node)
if (!process.env.BOT_TOKEN) {
  const envPath = fileURLToPath(new URL(".env", import.meta.url));
  try {
    for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
      const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*?)\s*$/);
      if (match && !(match[1] in process.env)) {
        process.env[match[1]] = match[2].replace(/^(["'])(.*)\1$/, "$2");
      }
    }
  } catch (err) {
    console.error(`Could not read ${envPath}: ${err.message}`);
  }
}

if (!process.env.BOT_TOKEN) {
  console.error("BOT_TOKEN is not set. Create a .env file next to app.js (see .env.example).");
  process.exit(1);
}

const bot = new Telegraf(process.env.BOT_TOKEN);

const html = pre("html");

// Отправляем исходник HTML кусками в пределах лимита сообщения (4096 символов)
async function sendHtmlSource(ctx, source) {
  const LIMIT = 4000;
  const parts = [];
  let current = "";
  for (const line of source.split("\n")) {
    for (const piece of line.length > LIMIT ? line.match(/[\s\S]{1,4000}/g) : [line]) {
      if (current && current.length + piece.length + 1 > LIMIT) {
        parts.push(current);
        current = "";
      }
      current += (current ? "\n" : "") + piece;
    }
  }
  if (current) parts.push(current);
  for (const part of parts) {
    await ctx.sendMessage(html(part));
  }
}

async function reply(ctx, text, entities) {
  try {
    const transformed = toHTML(text, entities);
    await ctx.sendMessage(transformed, { parse_mode: "HTML" });
    await sendHtmlSource(ctx, transformed);
  } catch (err) {
    console.error("Failed to process message:", err);
    await ctx
      .sendMessage("Не удалось обработать сообщение: " + (err.description ?? err.message))
      .catch(() => {});
  }
}

bot.on(message("text"), async ctx => {
  await reply(ctx, ctx.message.text, ctx.message.entities);
});

bot.on(message("caption"), async ctx => {
  await reply(ctx, ctx.message.caption, ctx.message.caption_entities);
});

// Rich-сообщения (Bot API 10.1+): таблицы, заголовки, списки и т.д.
bot.on(message("rich_message"), async ctx => {
  try {
    const source = richMessageToHtml(ctx.message.rich_message);
    try {
      // Превью: отправляем сконвертированный Rich HTML обратно как rich-сообщение
      await ctx.telegram.callApi("sendRichMessage", {
        chat_id: ctx.chat.id,
        rich_message: { html: source },
      });
    } catch (err) {
      console.error("sendRichMessage failed:", err);
      await ctx
        .sendMessage("Превью отправить не удалось: " + (err.description ?? err.message))
        .catch(() => {});
    }
    await sendHtmlSource(ctx, source);
  } catch (err) {
    console.error("Failed to process rich message:", err);
    await ctx
      .sendMessage("Не удалось обработать rich-сообщение: " + (err.description ?? err.message))
      .catch(() => {});
  }
});

// Ошибки, выскользнувшие из обработчиков (по умолчанию Telegraf роняет процесс)
bot.catch((err, ctx) => {
  console.error(`Error handling update ${ctx?.update?.update_id ?? "?"}:`, err);
});

// Последний рубеж: не даём процессу упасть ни при каких условиях
process.on("uncaughtException", err => {
  console.error("Uncaught exception:", err);
});
process.on("unhandledRejection", err => {
  console.error("Unhandled rejection:", err);
});

bot.launch(() => console.log("Bot is ready")).catch(err => {
  console.error("Bot stopped:", err);
  process.exit(1);
});

process.once("SIGINT", () => bot.stop("SIGINT"));
process.once("SIGTERM", () => bot.stop("SIGTERM"));
