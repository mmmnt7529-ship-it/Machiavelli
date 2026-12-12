"""ميكافيلي البورصة — Telegram bot.

Members subscribe with /start; every trading day the bot sends them the EGX
report plus the website link. Admins can broadcast any message to all subscribers.
"""
import asyncio
import logging
from datetime import time
from zoneinfo import ZoneInfo

from telegram import InlineKeyboardButton, InlineKeyboardMarkup, Update
from telegram.constants import ParseMode
from telegram.error import Forbidden, RetryAfter, TelegramError
from telegram.ext import Application, CommandHandler, ContextTypes

from . import db
from .config import (
    ADMIN_IDS, BOT_NAME, DAILY_DAYS, DAILY_TIME, GROUP_CHAT_ID, LOGO_PATH,
    TELEGRAM_BOT_TOKEN, TIMEZONE, WEBSITE_URL,
)
from .market import build_report

WEBSITE_URL = WEBSITE_URL or "https://t.me/"

logging.basicConfig(format="%(asctime)s %(levelname)s %(name)s: %(message)s", level=logging.INFO)
logging.getLogger("httpx").setLevel(logging.WARNING)
log = logging.getLogger("machiavelli")

SEND_DELAY = 0.05  # ~20 messages/second, under Telegram's broadcast limit


def site_button() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup([[InlineKeyboardButton("🌐 ادخل الموقع", url=WEBSITE_URL)]])


WELCOME = (
    f"<b>أهلًا بيك في {BOT_NAME} ♟️</b>\n\n"
    "إحنا كل يوم بنبعتلك كل حاجة عن البورصة المصرية:\n"
    "📊 ملخص السوق ومؤشر EGX30\n"
    "🚀 الأسهم الأعلى ارتفاعًا والأكثر انخفاضًا\n"
    "📰 كل جديد أول بأول\n\n"
    f"🌐 موقعنا: {WEBSITE_URL}\n\n"
    "اشتراكك اتفعّل ✅ — هيوصلك التقرير كل يوم تداول.\n"
    "/report تقرير النهارده · /site الموقع · /stop إلغاء الاشتراك"
)


def is_admin(update: Update) -> bool:
    return bool(update.effective_user and update.effective_user.id in ADMIN_IDS)


# ---------- member commands ----------

async def start(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    chat = update.effective_chat
    if chat.type != "private":
        # In a group: point people to the private chat instead of spamming the group
        me = await context.bot.get_me()
        await update.message.reply_text(
            "اشترك من هنا علشان يوصلك التقرير اليومي 👇",
            reply_markup=InlineKeyboardMarkup(
                [[InlineKeyboardButton("✅ اشترك", url=f"https://t.me/{me.username}?start=group")]]
            ),
        )
        return
    user = update.effective_user
    db.subscribe(chat.id, user.full_name if user else None, user.username if user else None)
    if LOGO_PATH.exists():
        with LOGO_PATH.open("rb") as f:
            await chat.send_photo(f, caption=WELCOME, parse_mode=ParseMode.HTML, reply_markup=site_button())
    else:
        await chat.send_message(WELCOME, parse_mode=ParseMode.HTML, reply_markup=site_button())


async def stop(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    db.unsubscribe(update.effective_chat.id)
    await update.message.reply_text("تم إلغاء اشتراكك. تقدر ترجع في أي وقت بـ /start 👋")


async def site(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    await update.message.reply_text(f"🌐 {WEBSITE_URL}", reply_markup=site_button())


async def report(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    await update.message.reply_text("⏳ بجهزلك التقرير...")
    text = await asyncio.to_thread(build_report, WEBSITE_URL)
    await update.message.reply_text(
        text, parse_mode=ParseMode.HTML, reply_markup=site_button(), disable_web_page_preview=True
    )


# ---------- broadcasting ----------

async def broadcast(bot, text: str, parse_mode: str | None = ParseMode.HTML) -> tuple[int, int]:
    """Send `text` to every active subscriber. Returns (sent, failed)."""
    sent = failed = 0
    for chat_id in db.active_ids():
        for _ in range(3):
            try:
                await bot.send_message(
                    chat_id, text, parse_mode=parse_mode, reply_markup=site_button(),
                    disable_web_page_preview=True,
                )
                sent += 1
                break
            except RetryAfter as e:
                await asyncio.sleep(e.retry_after + 1)
            except Forbidden:  # user blocked the bot or deleted their account
                db.unsubscribe(chat_id)
                failed += 1
                break
            except TelegramError as e:
                log.warning("send to %s failed: %s", chat_id, e)
                failed += 1
                break
        await asyncio.sleep(SEND_DELAY)
    return sent, failed


async def daily_job(context: ContextTypes.DEFAULT_TYPE) -> None:
    text = await asyncio.to_thread(build_report, WEBSITE_URL)
    sent, failed = await broadcast(context.bot, text)
    if GROUP_CHAT_ID:
        try:
            await context.bot.send_message(
                GROUP_CHAT_ID, text, parse_mode=ParseMode.HTML, reply_markup=site_button(),
                disable_web_page_preview=True,
            )
        except TelegramError as e:
            log.warning("group post failed: %s", e)
    log.info("daily report: sent=%s failed=%s", sent, failed)
    for admin in ADMIN_IDS:
        try:
            await context.bot.send_message(admin, f"📬 التقرير اليومي اتبعت: {sent} ✅ · {failed} ❌")
        except TelegramError:
            pass


# ---------- admin commands ----------

async def cmd_broadcast(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    if not is_admin(update):
        return
    msg = update.message
    text = msg.text.partition(" ")[2].strip()
    if not text and msg.reply_to_message:
        text = msg.reply_to_message.text_html or msg.reply_to_message.caption_html or ""
    if not text:
        await msg.reply_text("اكتب: /broadcast الرسالة — أو اعمل Reply على رسالة بـ /broadcast")
        return
    await msg.reply_text(f"⏳ بيتبعت لـ {len(db.active_ids())} مشترك...")
    sent, failed = await broadcast(context.bot, text)
    await msg.reply_text(f"✅ اتبعت: {sent} · ❌ فشل: {failed}")


async def cmd_sendnow(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    if not is_admin(update):
        return
    await update.message.reply_text("⏳ ببعت التقرير اليومي دلوقتي لكل المشتركين...")
    await daily_job(context)


async def cmd_stats(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    if not is_admin(update):
        return
    total, active = db.counts()
    await update.message.reply_text(f"👥 المشتركين النشطين: {active}\n📋 الإجمالي: {total}")


async def cmd_invite(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    """Admin runs this inside the group: posts a subscribe message to pin."""
    if not is_admin(update):
        return
    me = await context.bot.get_me()
    text = (
        f"<b>♟️ {BOT_NAME}</b>\n\n"
        "إحنا كل يوم بنبعتلك كل حاجة عن البورصة المصرية في الخاص 📊\n"
        f"🌐 موقعنا: {WEBSITE_URL}\n\n"
        "اضغط «اشترك» وبعدين Start 👇"
    )
    kb = InlineKeyboardMarkup([
        [InlineKeyboardButton("✅ اشترك في التقرير اليومي", url=f"https://t.me/{me.username}?start=group")],
        [InlineKeyboardButton("🌐 ادخل الموقع", url=WEBSITE_URL)],
    ])
    if LOGO_PATH.exists():
        with LOGO_PATH.open("rb") as f:
            sent = await update.effective_chat.send_photo(f, caption=text, parse_mode=ParseMode.HTML, reply_markup=kb)
    else:
        sent = await update.effective_chat.send_message(text, parse_mode=ParseMode.HTML, reply_markup=kb)
    try:
        await sent.pin()
    except TelegramError:
        await update.message.reply_text("ثبّت الرسالة يدوي (البوت محتاج صلاحية Pin).")


async def cmd_myid(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    await update.message.reply_text(
        f"User ID: <code>{update.effective_user.id}</code>\nChat ID: <code>{update.effective_chat.id}</code>",
        parse_mode=ParseMode.HTML,
    )


def main() -> None:
    if not TELEGRAM_BOT_TOKEN:
        raise SystemExit("TELEGRAM_BOT_TOKEN is not set")
    app = Application.builder().token(TELEGRAM_BOT_TOKEN).build()

    app.add_handler(CommandHandler("start", start))
    app.add_handler(CommandHandler("stop", stop))
    app.add_handler(CommandHandler("site", site))
    app.add_handler(CommandHandler("report", report))
    app.add_handler(CommandHandler("myid", cmd_myid))
    app.add_handler(CommandHandler("broadcast", cmd_broadcast))
    app.add_handler(CommandHandler("sendnow", cmd_sendnow))
    app.add_handler(CommandHandler("stats", cmd_stats))
    app.add_handler(CommandHandler("invite", cmd_invite))

    hh, mm = (int(x) for x in DAILY_TIME.split(":"))
    app.job_queue.run_daily(
        daily_job, time=time(hh, mm, tzinfo=ZoneInfo(TIMEZONE)), days=DAILY_DAYS, name="daily"
    )
    log.info("%s is running; daily report at %s %s", BOT_NAME, DAILY_TIME, TIMEZONE)
    app.run_polling(allowed_updates=Update.ALL_TYPES)


if __name__ == "__main__":
    main()
