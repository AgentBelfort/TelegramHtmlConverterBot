import { Telegraf } from "telegraf";
import { message } from "telegraf/filters";
import { pre } from "telegraf/format";
import { toHTML } from "./toHtml.js";

if (!process.env.BOT_TOKEN) {
  console.error("BOT_TOKEN is not set. Run with: node --env-file=.env app.js");
  process.exit(1);
}

const bot = new Telegraf(process.env.BOT_TOKEN);

const html = pre("html");

async function reply(ctx, text, entities) {
  try {
    const transformed = toHTML(text, entities);
    await ctx.sendMessage(transformed, { parse_mode: "HTML" });
    await ctx.sendMessage(html(transformed));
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
