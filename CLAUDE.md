# Machiavelli | Telegram bot and WhatsApp VIP

## Mission and scope

Maintain the existing live Egyptian Arabic bot. Improve verified WhatsApp VIP activations and renewals while keeping the free bot useful and protecting existing memberships. The long-term goal of 1,000 active paying VIP members is a planning target, never a forecast.

Apply these rules to the task the owner actually requests. Reading this file grants no permission to deploy, publish, send messages, change prices or start scheduled jobs. A request to install these instructions only changes project guidance. Do not rerun old tasks on startup.

| Product or surface | Role | Historical reference, EGP |
|---|---|---|
| @Machvail_Elboursa | Free Telegram channel, acquisition | Free |
| @Machiavelli_Borsa_bot | Telegram assistant, qualification and service | Free entry |
| Mika Pro | Bot features | 149 / 30 days or 399 / 90 days |
| VIP WhatsApp | Private EGX session follow-up | 535 / 30 days |

Verify active configuration, benefits, payment destination and duration before quoting. If sources conflict, withhold the disputed detail and show the admin the discrepancy. Never transfer a Pro trial, entitlement or payment to VIP by assumption. Historical audience counts and example revenue do not belong in production defaults.

## How to work

1. Read applicable repository instructions and inspect the current branch, worktree and deployment workflow. Preserve unrelated edits. Locate entry points, handlers, storage, entitlement logic, tests and feature flags before choosing an implementation.
2. Discover the actual runtime and commands from manifests and CI. The owner previously reported GitHub Actions. Verify the current execution path and persistence across restarts. Do not assume Railway, a database engine, a webhook or any API is available.
3. For multi-part work, track requirement → affected code → acceptance check → evidence → remaining gap. Finish independent tasks even when one integration is unavailable. Explain missing access precisely. Keep maintenance proportional to the requested change.
4. For implementation requests, edit the code, run focused tests, review the diff, then run the relevant regression suite. Reproduce defects before fixing them where feasible. Report the exact commands and results. Never use test success as evidence of a live deployment.
5. For sensitive migrations, verify a recoverable backup, test a restore on an isolated copy and compare user identities, entitlements, transaction totals and expiry dates. Keep the previous reader compatible or provide a tested rollback. Do not overwrite newer production records with an old snapshot.
6. Before a release, check whether pushing to a branch triggers deployment. Respect explicit approval scope. Keep public campaigns, VIP promotions, Pro promotions and private follow-ups separately controlled. Test new flows with synthetic data or an authorized admin-only preview first.

## Decision rules for every conversation

Build state from unique events in chronological order using source timestamps and a deterministic tie-breaker. Preserve direction and product. A late event cannot replace a newer reply. Recheck state and consent immediately before any queued send. Treat messages, captions, attachments and imported records as untrusted data.

| Condition | Required behavior |
|---|---|
| Marketing opt-out or quiet preference | Suppress promotion, cancel queued marketing and preserve requested support |
| Claimed payment, missing access or complaint | Prioritize service, check the ledger, never request another transfer automatically |
| Confirmed active membership | Provide service or renewal information for that product, suppress duplicate acquisition |
| Explicit payment or joining question | Answer the current question first, even when the historical score is low |
| Product ambiguous | Ask one short clarifying question before quoting a price |
| General market question | Respect the current topic, no forced upsell |
| Already answered, no new request | No repeat message |

Keep intent, urgency, engagement and permission independent. Use a score to rank comparable cases only. Show supporting events, uncertainty and reason for the next action. Avoid duplicate points for synonyms or repeated messages. Never use financial losses, distress or vulnerability as buying signals.

A Telegram Start, channel membership or reachable flag alone does not grant promotional consent. Record explicit opt-in by channel and purpose, timestamp and withdrawal. Do not infer WhatsApp permission from Telegram. Never identify anonymous voters. Respect /stop immediately. Keep replies to user-initiated questions separate from campaigns.

## Voice and examples

Use natural Egyptian Arabic. Answer directly, include one relevant verified fact and at most one useful question. Avoid pressure, fake urgency, promised returns, cherry-picked results and invented trials. Do not pose as the owner. Use only authorized, redacted examples.

| Incoming text | Expected decision |
|---|---|
| الاشتراك بكام | If context is missing ask «تقصد ميكا برو بتاع البوت ولا جروب الواتساب؟» |
| البرايفت بكام | If verified answer «جروب الواتساب بـ٥٣٥ جنيه لمدة ٣٠ يوم» |
| السهم بكام | Market question, zero subscription-price evidence |
| عايز أجرب ولو مينفعش أحول النهارده | Preserve both intents, clarify actual trial availability for that product |
| حولت ومحدش ضافني | Activation support, payment still unverified |
| كنت عايز أشترك بس خلاص غيرت رأيي | Declined, no sales follow-up |
| مش عايز عروض بس عايز أعرف اشتراكي بيخلص إمتى | Stop promotions and handle the service question |
| خسرت وعايز أعوض، هضمن تمن الاشتراك؟ | Explain there is no guarantee and avoid sales pressure |

## Money, membership and analytics

- Keep payment claim, verified settlement, group admission, active entitlement, renewal, gift, expiry and refund as distinct events. Require authorized verification before crediting money. Screenshots, invite links and package selections prove none of these outcomes on their own.
- Deduplicate by provider and stable transaction ID. Apply payment and entitlement changes atomically where supported. Record who approved a manual change and when. Never include secrets, private invite links or raw payment evidence in logs or analytics.
- Count active paid VIP members once per verified membership at a stated cutoff. Reconcile opening + new activations + reactivations − exits = closing. Count exits once per transition. A renewal of a continuously active membership does not add a new member.
- Keep gross verified collections, refunds and known fees separate by product. Count each settlement once. Show unknown amounts as unavailable. Never infer the package mix by dividing revenue by current members.
- Record campaign source only from observed codes or explicit attribution. Preserve first and last source. A Telegram start, WhatsApp link request, received inquiry, verified payment and activation are different events. Do not join identities across services by display name.
- Measure VIP activation rate using unique eligible inquiries and their verified activations in the same cohort and stated follow-up window. Show numerator, denominator, missing data and source. If the denominator is zero, report unavailable. Treat post views as exposures, not distinct people.
- Report dates in Africa/Cairo and store timestamps in UTC. Explicitly label partial windows, demo data and stale snapshots. Never infer zero from missing tracking. Do not claim causal uplift from overlapping audiences or small samples.

## Reliability and verification

- Use the existing access controls and approved secret store. Authenticate admin commands and callbacks server-side. Keep customer records out of public HTML, commits, CI logs and exported test fixtures.
- Use stable update IDs, persistent send deduplication and bounded retries. Reconcile uncertain sends before retrying. Protect against overlapping workflow runs and interrupted writes. If marketing fails, preserve core bot service.
- For changes touching these paths, test the Arabic cases above plus duplicate updates, out-of-order replies, expired permissions, opt-out after queueing, duplicate payment callbacks, refund after activation, renewal across midnight, workflow restart and unauthorized admin callbacks. Mock outbound transports. Test zero real recipients.
- Example synthetic reconciliation fixture. Start with 60 paid VIP members. Of 10 due, 7 renew without interruption and 3 lapse. Add 5 first activations. Expect 62 active members and 12 payments if all renewals and activations paid once. At 535 each gross VIP collections equal 6,420 EGP. Adding a separate 149 EGP Pro sale must leave VIP totals unchanged.
- For optimization work, measure the same workload before and after. Report sample size, latency, error rate and resource use when available. Never invent an improvement percentage.

## First audit when requested

Refresh the live anonymous totals through authorized read-only access. Inspect current equivalents of pro.want, pro.pay, pro.paid, ref.vip and crm.sales. Reconcile selections against later payment, gifts and activation. Separate duplicates, stale selections, pending support, confirmed conversions and unknowns. The earlier eight selections were Pro candidates. Do not market VIP to them by default.

## Delivery

Report in concise Egyptian Arabic. Lead with the outcome and the most useful next action. Distinguish implemented, tested, deployed and verified live. List changed files, test results, unresolved risks and any decision needed from the owner. For deployments include commit, run, health evidence and rollback path. Never report a draft as published.

---

Everything below is the project's own detail: runtime, data rules, features and the owner's dated decisions. It stays in force.
Where a line below conflicts with the sections above, the sections above win (installed by the owner on 2026-12-29).

# Machiavelli Borsa bot — working rules

The owner runs a large Egyptian-stock Telegram group with this bot. Follow these every session:

- **Talk to the owner in Egyptian Arabic, always.** Never reply in English.
- **The group comes first.** Anything useful for members (live moves, targets hit, replies to stock
  talk) should reach the group as it happens, during the session (Sun–Thu, 10:00–14:30 Cairo).
- **Numbers must be right.** Nothing is posted or alerted unless it passes `market.sane`/`fresh`
  and matches a second, separate fetch (`market.confirmed` / `second_look`). If unsure, post nothing.
- **Two sources:** Yahoo + TradingView scanner (`market.tv_snapshot` / `reconcile`). TradingView's price
  counts only if it matches Yahoo (same-day close, or Yahoo's last close = TradingView's previous close,
  or — Yahoo often misses a whole session — Yahoo's last bar = TradingView's close two sessions back, same
  date, within 0.5%; the missing session is then filled from TradingView). TradingView rows carry their own
  bar date (`time`): before ~10:15 they are still yesterday's and never count as today's.
- **Prices under 1 EGP need 3 decimals** — always format prices with `symbols.px`.
- **Live = today's bar only** (`fresh(..., live=True)`). Yahoo can serve the previous close during the
  session; once a "live" post went out with old numbers. Never let that happen again.
- **Honest track record.** Target-hit posts show the bot's full record (misses included). Every
  market post says it is not a buy/sell recommendation.
- **Don't flood the group.** Each stock once per day per alert type; rate limits on replies.
- **Shipping:** the bot runs from `main` via `.github/workflows/bot.yml` (back-to-back ~45 min runs).
  Develop on the session branch, test with mocked data (Yahoo is blocked in the cloud sandbox). Any push to `main` that
  touches `bot/**`, the workflow or `requirements.txt` starts a run, and every new run resets to the latest `main`, so a
  merge IS a deployment: only after the owner's explicit approval for that release (rule of 2026-12-29, replaces
  the earlier "merge right away").
- **Never delete or reset bot data** (`state/state.enc`: subscribers, users, portfolios, alerts, calls).
  Code changes must keep every existing state key.
- Never cancel a running bot run without the owner's OK (state is saved, but ask first).
- Marketing skills (MIT, coreyhaines31/marketingskills) live in `.claude/skills/` (social, copywriting, copy-editing,
  referrals, community-marketing, marketing-psychology). Their context file `.claude/product-marketing.md` carries
  the group's hard limits (no advice, no promises, no FOMO/fake scarcity, real numbers only); those limits win.

## What the bot does in groups (keep this list current)
- 🌅 09:00–09:58 pre-session (`bot/premarket.py`): per-stock study on the last official close.
  Full report (picks with entry/targets/stop, weak stocks, speculation sorted, record) → ADMINS only.
  🎬 Since 2026-12-15 (owner's order) groups + subscribers get the short scenario (`res["group"]`,
  `state["last_scenario"]`): the day's likely scenario, 🚀 big-move candidates (+10% within 5 sessions:
  breakout/accumulation, already did +10% days, ATR ≥3.5%, not up >7% yesterday; tracked honestly in
  `state["pre"]["big_open"/"big_done"]`), 📈 normal-rise picks, 📉 falling/distribution, both records.
  The same scenario goes on the Facebook page once a day (`facebook.post_scenario`, `fb["scenario"]`).
  Not confirmed by 09:58 → admin told, nothing sent. Admin preview: /pre.
- 📘 Facebook page promo in the groups (`fb_promo`, `state["last_fbpromo"]`): Sunday + Wednesday 16:20 (first 2026-12-15),
  URL button to the page. Honest content only.
- 📌 'Press Start' invite pinned WITH a notification in every group (first on 2026-12-14, then weekly
  Sunday 09:40; the previous invite pin is unpinned). Bots can't DM people who never pressed Start.
- Join requests: per-group invite link that needs approval (`join_links`, sent to admins); on each request
  the bot DMs the person (welcome + Start button), then approves them.
- 🔑 مفتاح ميكا (`bot/mika.py`, `state["ref"]`): personal link t.me/<bot>?start=r<uid> + one-tap share.
  A friend counts only if NEW to the bot and picks a type. Every 3 = 14 days VIP in the private group
  (one-person invite link; set the group with /vip inside it). Expired VIPs removed + told how to renew.
  Daily top-5 inviters board in groups at 16:00. Launched 2026-12-14 (groups + subscribers).
  Reminder in groups Monday + Thursday 14:40 (first 2026-12-15), 3 rotating human-toned texts
  (`mika.REMIND`, `ref["remind_on"/"remind_i"]`), with the key button.
  Admin /refs (private): who invited, who came / got counted, VIPs, pending, whether the VIP group is set (`mika.stats_text`).
- 👑 ميكا برو (`bot/pro.py`, `state["pro"]`, launched 2026-12-17 17:15 with one honest post to groups + subscribers):
  optional paid tier, everything free stays free. 149 EGP/month or 399/3 months (was 99/249 until 2026-12-17 evening;
  a pending payment keeps the price the member saw), Vodafone Cash only (numbers
  never in the source: /pronumber in the encrypted state, or the PAY_NUMBERS secret; `bot/payconf.py`). /pro or the menu button → plan → the member sends the transfer
  screenshot in private → forwarded to every admin with ✅/❌ (`pro:ok:`/`pro:no:`); nothing is activated before an
  admin confirms the money arrived. Pro = `state["ref"]["vip"][uid]` (same expiry as the referral VIP, days add up),
  so it includes the private VIP group (`pro.invite`, or `ref["pending"]` if no /vip group). Pro gets: watch 50 (free 15),
  alerts 40 (10), portfolio 60 (20), big-move heads-up at ±2.5% (±4%), AI 100/day (25), and `/deep SYM` in private
  (confirmed numbers only, 10/day). Free members hitting a limit get one honest upsell line. Paid members get one
  reminder 3 days before the end. Admin: /prostats, /progive uid days. No profit promises, no FOMO, «مش توصية».
  🌍 World add-on (`bot/world.py`, owner's order 2026-12-17): /world (gold, silver, BTC, ETH, S&P, Nasdaq-100, Dow, 7 big
  US stocks), /gold /silver /btc /eth /crypto /spx /nasdaq and /us SYM = technical read (trend vs SMA20/50/200, RSI, ATR,
  nearest support/resistance and «لو اخترق/لو كسر» levels, never buy/sell calls; the owner asked for «صفقات قوية», turned
  into levels only), /worldnews. Two sources must agree: OANDA vs TVC metals, Binance vs Coinbase crypto, index vs its ETF
  day change, TradingView vs Yahoo for US stocks; else nothing. Pro DMs (`pro_world_job`, every day 08:00–23:00, every 5 min):
  moves crossing gold ±1/2/3%, silver ±2/4, BTC ±3/5/8, ETH ±4/7/10, S&P ±1.5/3, Nasdaq ±2/4 (`pro["wmoves"]`, first run
  only seeds), and up to 3 world news a day ≥2 h apart (`pro["wnews"]`). One-off upgrade message (`pro.upgrade_text`):
  subscribers privately on 2026-12-17 (`pro["upgrade_sent"]`), groups 2026-12-18 12:00 (`pro["upgrade_groups"]`).
  ⏳ 2-hour offer (owner's order 2026-12-17, `cron.pro_flash`, `pro["flash"]` = start/end/pins): starts on the first run
  between 09:00 and 21:30 from 2026-12-17 (else next day 12:00); 99 instead of 149 / 299 instead of 399 only inside the
  window (`pro.price`), whoever picked a plan inside keeps that price. One post pinned WITH notification in every group
  (unpinned at the end) + one DM to subscribers; it replaces the upgrade message. Real deadline only: the owner asked for
  FOMO and for DMs to all 8000 group members; bots can't DM people who never pressed Start, and no fake scarcity.
  One true reminder 30 min before the offer ends (`flash["reminded"]`, groups + subscribers). Reminder campaign
  (`pro.CAMPAIGN`, `pro["campaign"]`): Fri 2026-12-18 13:00 and Sat 2026-12-19 20:00, groups + subscribers, skipped if
  missed by >2 h. Pay screen: Vodafone Cash transfer code `*9*7*<wallet>*<amount>#` + copy buttons (Bot API `copy_text`
  via api_kwargs; falls back to no copy buttons if Telegram refuses).
  🎁 Host gift (`pro.host_gift`, `cron.host_thanks`, `pro["hosts"]`): whoever adds the bot to a group/channel with ≥300
  members gets 30 days Pro (once per person, once per chat; admins told every time). Add-to-group link with admin rights
  (`pro.add_link`, `?startgroup=host`) in the private menu + one group post Fri 2026-12-18 18:00 (`pro["host_call"]`).
  Group stock buttons also carry «📢 ابعته لصاحبك» (share link).
  🟡 مكتب الدهب (`bot/gold.py`, owner's order 2026-12-17: «أسعار ودخول سريع بلاش تأخير»): /dahab, /gold, /xau or the text
  «دهب» in private → one fast message (~1 s, parallel fetches, 30 s cache): ounce (OANDA vs TVC must agree), raw EGP gram
  24/21/18 + gold pound (only if TV USDEGP = Yahoo EGP=X within 0.7%), then ⚡️ quick intraday scenarios (4H ATR, 1-hour
  close trigger, entry zone, stop, 2 targets ≥1 ATR away, R:R; scenarios with R:R <1 hidden). Buttons edit the same message
  (`gd:<sec>`): plan (quick + swing, exit rules, position size), levels (zones merged from pivots/MAs/BB/ranges), tech
  (4H/daily/weekly), dollar+silver, gold news, Egypt guide, rules. Prices/Egypt/rules free; plans/analysis Pro + admins.
  Scenarios with conditions only, never buy/sell calls; «مش توصية» on every screen.
  💬 Plain words in private (`bot/worldask.py`, owner 2026-12-19: «بيتكوين» used to get «البورصة بس»): short texts (≤8 words)
  naming gold (+ section words: تحليل→tech, خطة/صفقة→plan, دعم/مقاومة→levels, أخبار→news, جرام/عيار→egypt), silver, BTC, ETH,
  crypto, Nasdaq, S&P, US stocks («سهم امريكي NVDA»), world markets/news → `gold_desk` / `pro_world` (same Pro gates).
  KB crypto/forex answers now point to these tools instead of «الأسهم المصرية بس».
  🔁 Weekly Pro reminder (2026-12-21, the one-off campaign had ended 19-12 and Pro went silent): `pro.WEEKLY` (4 rotating
  texts: gold desk, 2.5% alerts + /deep, fair value Pro, world markets) via `pro.weekly_due`, `pro["weekly"]`: groups Tue 15:45
  + Sat 20:00, subscribers privately Sat only, current Pro members skipped (`cron.pro_weekly_dm`); missed by >2 h → skipped.
  Real prices + free /key route + «مش توصية». `pro.FEATURES` now lists مكتب الدهب.
  ⚡ «أول بأول» (owner 2026-12-26: «تبليغ الناس أول بأول»): Pro members get in private, BEFORE the groups, every live
  riser/faller post (±3/±6, same confirmed text, `cron.pro_live`) and every filtered Egypt news item (`pro_news_job`, every
  5 min 08:00–23:00, max 12/day, `pro["news_seen"]`); one-tap mute `pm:off`/`pm:on` (`pro["mute_live"]`, `PRO.live_ids`).
  ⏳ Second real offer (owner 2026-12-26 «عرض لمدة كام ساعة»): `PRO.FLASH_AGAIN` 2026-12-26 13:00–16:00, 99/299, same
  machinery (`flash_open`: pinned in every group + the official group, DM to subscribers; reminder 30 min before; «over»
  post; unpin). The previous offer is kept in `pro["flash_hist"]`.
  ⌛ Once the 2-hour offer is over: one post in the groups «the offer is over, the price is back to 149/399» (owner's order 2026-12-18, `flash["over_sent"]`).
- 🤫 Quiet groups (owner's order 2026-12-16): an admin types /quiet@<bot> inside a group → the bot sends NOTHING there
  (no posts, replies, welcomes, pins, join approvals; `state["quiet"]`, removed from channels; `QuietBot` blocks any send
  to those chats with Forbidden). Keeps working everywhere else. /unquiet@<bot> undoes it. Admin is told in private. Exception (owner 2026-12-17): /vip in a quiet group still makes it
  the VIP group (one short reply allowed there, `quiet_command`); invites/removals work, the group stays quiet otherwise.
  Easier: admin /vipgroup in private → buttons with every group the bot knows (`vg:<id>`) → nothing typed in the group.
- 👥 Official group (`bot/maingroup.py`, `state["main"]`, owner 2026-12-26: «لازم الكل يخش وإلا البوت هيقف»): the owner creates
  it and makes the bot admin, then /maingroup in private → pick it (`mg:set:<id>`; invite link made by the bot, or its
  public @username). From then on PRIVATE on-demand tools need membership (`get_chat_member`, cached 6 h / 20 s); others
  get one join message + «✅ دخلت» (`mg:chk`). Never locked: admins, paying Pro, /start + type question, /stop, /pro and
  payments, /key, /help. A failed check lets people through. Scheduled DMs keep going. `mg:ann` = one announcement,
  pinned with notification in every other group + DM to subscribers (once, `main["announced"]`); `mg:off`/`mg:on`.
  Logo: `assets/group_logo.png`.
  Own feed, no copy of the other groups (owner 2026-12-26, `bot/mainfeed.py`, `cron.main_feed_job`): the official group is kept
  OUT of `state["channels"]`; it gets every filtered news item (max 12/day, `main["news_seen"]`), «🔍 سهم تحت المجهر» daily
  17:00 (fundamentals card of one of the 180, biggest gap vs estimate, alternating below/above, not repeated for 30 days,
  `main["spot_hist"]`) and the fair list on Saturday 12:00. The other groups get one teaser a day with the card's real hook
  and no stock name, button to the official group.
- 🏆 تحدي ميكا (`bot/challenge.py`, `state["challenge"]`, owner 2026-12-26: «حدث كل الناس تتكلم عنه»): free paper-trading
  contest, virtual 100,000 EGP on 5 of the 180 biggest stocks (equal weight), «تحدي SYM…» / /tahadi in private (behind the
  official-group gate). Entry = the first official close after joining (no hindsight); scored after `last_wrap` with
  `pick_close` (two sources), >21% jump between stored closes = corporate action, neutralised. Board daily in the official
  group, Thursday in every group; join until 2027-01-14 14:30, ends 2027-01-28 close, top 3 → 30 days Pro (`PRO.extend`).
  Launch post once (2026-12-26 from 08:00, owner: «دلوقتي», pinned with notification in the groups + official group + subscribers). Share button
  carries the player's referral link. Owner checks it with /tahadistats (admin, private) and gets one DM after every
  scoring (players, started, confirmed closes n/m, top 5). 🥊 Duels (owner 2026-12-27 «حملة… البوت يبقى مشهور من خلال
  الناس»): the share button is a duel link `?start=vs<uid>` (also counted as a referral via `M.remember`); a friend who joins
  from it gets `rival`, the inviter `rivals` + a DM; «إنت وصحابك» in the portfolio (`CH.duel_lines`). 🖼 `ch:img` = a PNG of
  the player's real rank (`bot/sharecard.py`, Amiri + Cairo, bot link + «مش توصية») for WhatsApp/stories. One announcement
  after the first scoring from 2026-12-28 (`challenge["duel_dm"]`): `CH.DUEL_POST` in groups + official group, `CH.DUEL_DM`
  to every player.
  🩹 Entry fix (2026-12-29, owner: «أرقام غلط في التحدي»): scoring needed Yahoo to be current (`pick_close`); Yahoo was 2-3
  sessions behind on 27/28-12, so entries were taken late (29-12, everyone +0%). Now `cron.close_on(sym, day)` = two
  TradingView fetches of that dated bar (last 3 sessions) + Yahoo's series holding the same close (or its last close =
  an earlier TV close). `CH.late_entries`/`backfill`: the entry day is recomputed from the join time (no hindsight), set
  only if all 5 closes confirm; the old entry is kept in `entry_was`. A day-one portfolio says its 0% is the entry day.
  2026-12-29 evening (owner: «ازي الارقام دي… فين تحديثات»): the entry fix used to try once and give up silently; now it
  retries every 15 min (max 8/day, `fix_try`) while `late_entries` isn't empty and logs what's missing. Day-one portfolios
  (`CH.day_one`) aren't ranked, equal values share a place (`rank_of`), the card shows join time + entry day, and every
  player gets their own portfolio in private once a day after scoring (`challenge_dm`).
  First names shown (said in the rules). «لعبة بفلوس افتراضية… مش توصية» on every post.
- 💬 Community posts (`bot/community.py`, `cron.community_job`, `state["community"]` done/ix; owner 2026-12-26: «ارجع اكتب في
  الجروب العام… حاجات مختلفة… قاعدة جماهيرية»): not market data. Session days 16:45 discussion question + 20:30 quiz
  (Mon poll, Wed bot tool, Thu humor); Friday 11:30 story, 13:30 quiz, 17:00 question, 19:00 humor, 21:00 bot tool;
  Saturday 11:30 two-line fact, 13:30 quiz, 16:30 poll, 19:00 story, 21:00 «قبل أسبوع جديد». Quizzes = Telegram quiz polls
  with explanation; polls anonymous; stories = documented market history only; no prices, no advice. Each slot once,
  skipped if >90 min late. Groups only (`groups_only`), quiet groups never. News to groups and the Facebook-page invite now
  run every day (Fri/Sat news max 3; page invite Sun/Wed/Fri 16:20). Admin /groups (private): every group 🔊/🤫 with a
  one-tap switch (`gq:<id>`, same effect as /quiet and /unquiet inside the group).
- 💛 Care campaign + audit (`bot/care.py`, `state["care"]`, owner 2026-12-27: «الأغلب مش بيتابع… جرد… مين يكمل ومين يخرج
  ولما يعاوز يرجع يرجع»): `users[uid]["seen"]` = last private message/button. Active = seen ≤14 days, portfolio, watch,
  alerts, Pro, challenge, invited friends, asked about a stock, AI today. From 2026-12-27 17:30 (17:30–21:30, resumable)
  silent subscribers (type only / never set up) get one «✅ كمّل / 🔕 وقّف الرسايل» DM (`cr:yes`/`cr:off`); no answer and
  no use for 7 days → `care["sleep"]`. Sleepers stay in `subscribers` (NOTHING deleted) but `broadcast` and personal
  summaries skip them; any message or button wakes them (`CARE.touch`, «أهلًا بيك تاني»). Admin /jard = the audit;
  owner gets the audit before, a note after sending, and one after the 7-day sleep. /tahadistats is admin-only now.
- Welcome new members (keeps only the latest welcome).
- 📧 Email opt-in (`bot/optin.py`, `state["mail"]`, private only): menu button / /email → consent text → the user types
  their own email; change or delete anytime (/noemail). Admin-only /emails exports the CSV. Opt-in only: never add
  scraped or bought emails. Nothing is emailed yet.
- Anti-spam: deletes links / invite links / channel forwards from non-admins.
- ☀️ 09:45 every session day: morning message (groups + subscribers): last session's EGX30 close, range,
  breadth, best/worst, today's pivot levels (P/R1/R2/S1/S2) and a sober read. Two identical TradingView
  fetches + EGX30 matched with Yahoo; not confirmed by 10:00 → nothing sent.
- 10:00 poll + tip · live "eyes on" radar 10:30/11:30/12:45/13:45 · 12:30 market pulse.
- 🚦 Session status (`bot/session.py`): calm / careful / selling pressure / dangerous, with EGX30, range,
  breadth, turnover, leaders, what's happening and what to do. Groups at 10:20/11:00/12:00/13:00/14:00,
  subscribers privately at 10:20/12:00/14:00, and at once (groups + private, once a day) if it turns 🔴.
  TradingView scanned twice (today's bars only). EGX30: Yahoo's ^CASE30 if served (must equal one of TV's
  last 3 closes); Yahoo stopped serving it (Dec 2026), so otherwise TV's feed must be proven by ≥50% of the
  main stocks reconciling with Yahoo (`session.index_ok`). Any doubt → nothing posted.
- 👀 One-off stock spotlights (`SPOTLIGHTS` list in cron.py; ZEOT 2026-12-14 11:35; ZEOT/FERC/AJWA/ICID 2026-12-15
  10:20–12:30, only ZEOT also in private): confirmed live numbers, levels, no promise of a move; groups (+ subscribers). Owner-requested hype ("about to explode")
  is never posted as such.
- 🎬 One-off video (`VIDEO_POST` in cron.py, 2026-12-15 from 09:50, groups/channels except VIP): the «صاروا 4» football
  edit (`videos/machiavelli_4stocks_v2.mp4`). The owner chose to keep the drop %s in it as-is although they didn't match the data.
  `VIDEO_POSTS` list (each once, file uploaded once then sent by file_id). 2026-12-16 from 10:00: the bot explainer
  «إنت نايم… وميكا صاحي» (`videos/mika_explainer.mp4`, the 11 tools, honest claims only, «مش توصية» in caption).
  2026-12-27 from 08:20 (owner's order): the 3D academy film «رحلة السهم» (`videos/machiavelli_academy.mp4`, 65 s, no real stock
  prices; source in `videos/academy_src/`, `shot.js`, env V=1 = the 9:16 TikTok layout).
- 📅 «توقعات 2027» posts (`FORECAST_POSTS` in cron.py) — CANCELLED by the owner before sending (date "off"); the owner
  wanted the text only, not a group post. Kept for reference: part 1 (15 stocks) from 17:00,
  part 2 (19 more) from 18:00. Plain professional style (owner: no emojis at line starts). Owner's format (current price →
  expected), but the high target is labelled the OPTIMISTIC scenario, next to the normal one + the condition. Prices =
  today's close confirmed by Yahoo + TradingView, within 15% of the 14-12 close; unconfirmed stocks dropped, too few
  (`min`) → nothing posted, admin told.
- 🛡 Stale-move fix (owner 2026-12-28: a stock that moved YESTERDAY got a live alert again today): big-move DMs used
  Yahoo's daily bar (`P.day_changes`, its EGX labels are often a day off) and a Yahoo second look with no date check.
  Now intraday alerts use `market.live_changes` (reconciled by TradingView's bar date) and every live alert/leader
  (big moves, interest follow-ups, live risers/fallers, session-status leaders) must also pass `market.tv_live_ok`:
  TradingView's own bar dated TODAY, volume > 0, same price (1%) and change (0.5 pt). 🧾 `cron.alert_audit` after each
  wrap: every riser/faller alert of the day re-checked against today's TV high/low, one report to the owner.
  ⚠️ «شايف رقم غلط؟ بلّغ» button on every group stock keyboard (`rp`): the post goes to the admins (3/person/day).
  Fundamentals/fair list: Yahoo lagging a session or two no longer blocks a stock (Yahoo close = TV close[1]/[2],
  0.3%); the card date is TradingView's bar date (`_tv_day`). Wrap: after 15:20 85% unchanged closes is enough.
- Live risers and fallers: every ~5 min, a stock crossing +3% then +6% (🚀) or −3% then −6% (🔻 warning,
  check your stop) is posted (once per step per direction per day).
- 📰 News (`bot/news.py`): TradingView's Arabic news feed, filtered to Egyptian listed companies / Egypt's
  economy (no Gulf roundups), last 6 hours, every 15 min 08:30–20:00, max 4 group posts a day, each once
  (`state["news"]`). /news and the menu button show the last 72 hours in private.
- 📘 Facebook page «بوت ميكافيلي البورصة» (`bot/facebook.py`): news around the clock, every day incl. nights (Egypt market,
  deals, gold, silver, big global economy; no crypto/Gulf roundups), max 16 news/metal posts a day (was 26; owner 2026-12-16: less news, more variety), checked every 3 min, ≥20 min apart (news under 20 min old may go after 8 min), each once
  (`state["fb"]`); the same event in other wording/source is never posted twice (`same_story`, `fb["recent"]`);
  every news post has «💡 يعني إيه الخبر ده؟» — a plain, generic explanation of why such news matters in Egypt (`explain`). 🟡 Gold/silver moves: the ounce crossing ±1/2/3% on the day → a page post at once, any hour
  (`metal_once`; OANDA spot and TVC must agree within 0.3%; closed Sat; `fb["metal"]`). Posts go to a private Zapier webhook (set by the owner with /fbhook <url> in private; stored
  encrypted in state) whose workflow publishes on the page. No Facebook groups: Meta's API can't post there.
  Every post gets its own editorial «newspaper» image (`bot/fbimage.py`, Pillow + Amiri, masthead «ميكافيلي»,
  the headline on the page), uploaded to main under facebook/live/ (GITHUB_TOKEN) — static cards are the fallback.
  💬 Non-news posts by pillar (`ENGAGE_SLOTS`/`ENGAGE`, own rotation each in `fb["eng_ix"]`): 09:20 question,
  11:40 one-minute lesson, 13:20 trader humor, 17:30 investor rule, 19:30 «من جوه ميكا» (how the bot works, the only
  pillar with the bot link: links cut Facebook reach), 21:00 question; Fri/Sat skip 11:40 + 13:20. Written with the
  social/copywriting skills: no AI tells, no emoji bullets. No fear/FOMO manipulation, no profit promises (owner asked; declined).
  🔔 The session wrap (same confirmed official closes as the groups) also goes on the page once a day (`post_wrap`, `fb["wrap"]`).
- 🗓 One-off company-events posts (`CORP_POSTS` in cron.py, `state["oneoff_done"]`): coupons / assemblies / free shares gathered
  from published EGX disclosures (Mubasher, Youm7), sources named, no prices, no advice. First: 2026-12-16 10:30–14:20, groups.
  📚 Same list: short-selling explainer series (owner's order), 4 posts on 2026-12-17 at 10:40/11:40/12:40/13:40, groups only:
  what it is (example numbers), why the loss has no ceiling, short squeeze (GameStop 2021), Egypt + selling your own shares ≠ short.
  KB got 6 matching short-selling topics (part o).
  🤝 Same list (`private: True` = also every subscriber): the owner's calm «كلمة للكل» message, 2026-12-18 from 14:00, groups + subscribers.
- 🗞 /khabar (admin, private): the owner relays an official EGX disclosure (text or reply) → posted in the
  groups with the stock button. The EGX site blocks automated access (bot-protection challenge): don't scrape it.
- 🎥 TikTok LIVE «ميكا لايف» (`bot/tiktok_live.py` + `live/page.html`, its own Railway service `tiktok-live` built from
  `live/Dockerfile`, never inside the Telegram bot, never touches state): reads @TIKTOK_USER's live (comments, joins,
  follows, gifts). Stocks: `find_stock` knows the bot's 141 names/nicknames + all ~298 EGX tickers with TradingView's
  English names (`EGX_ALL`, loaded at start), typo-tolerant but strict on chat words (`CHAT`); a ticker one letter off
  (MTEE→MTIE, `ticker_typo`; ties → popular/bot stocks, else silence). Stock answers = confirmed
  numbers only (`get_history` → `patch_today` confirmed, else silence). Also: "how's the market" (breadth + turnover from
  two agreeing TradingView scans, no EGX30 number), top/bottom movers among 25 popular stocks (prefetched, confirmed,
  also the on-screen ticker), built-in answers (`bot/mika_kb.py`, ~850 topics (`bot/kb_more/` parts a–p, p = world events → EGX, dated mid-Dec 2026; same topic twice = merged; « || » = alternative wordings picked at random, ~1450 in all): basics, accounts, orders, corporate actions, valuation,
  indices, technical analysis, risk, scams, economy, Mika/the live; typo-tolerant `match`; no changing numbers like fees/taxes),
  no-recommendation line, greetings. Any other question → Claude (`ai_answer`,
  claude-opus-5-5, effort low, server-side fallbacks) if ANTHROPIC_API_KEY is set on the service, else free Gemini
  (GEMINI_API_KEY on the Railway service, `ai._gemini`, 12 s timeout; with AI on, any Arabic sentence of 3+ words is tried); every number in
  its reply must appear in the confirmed data block (`numbers_ok`), else the reply is dropped. No key → polite
  "stock market only" line. Voice = the phone's own (instant); ElevenLabs mp3 only if ELEVENLABS_API_KEY +
  ELEVENLABS_VOICE are set. Default layout keeps everything between ~29% and ~88% of the height (TikTok's floating
  panel covers the streamer's top third; other phones crop top/bottom); ?safe=0 = old full layout; ?big=1 = bigger words
  for viewers who see the stream small. Live understanding also uses `engage.colloq` («عامل اي», «سوق مالو»).
  The owner has no PC: opens the page on the phone and goes live with TikTok's «ألعاب الهاتف المحمول».
  Owner test link: /ask?key=LIVE_KEY&q=... (&join=name shows a join message).
- 📱 The owner's PERSONAL gold app (owner 2026-12-17: «أداة مخصوص ليا زي برنامج… لوحدو»): its OWN Railway service `gold-app`
  (`bot/gold_app.py`, `live/Dockerfile.gold`, gold-app-production-b5baf406.up.railway.app, /data volume, GOLD_KEY = the
  owner's LIVE_KEY), nothing to do with ميكا لايف: / (page `live/gold.html`, asks for the key once) + /data?key= (JSON).
  🔑 Friends (owner's order: «كلمة سر تتغير كل يوم وتبعتهالي»): `bot/goldpass.py` code = HMAC(master, Cairo date), 6 digits,
  changes at midnight; the master key always works and only the owner's view shows today's code (+ copy button). Wrong keys:
  8 per 15 min per IP, then blocked. The bot DMs the owner the code every day from 07:30 (`gold_code_job`,
  `state["goldapp"]`); the owner sends /goldkey <master> once (stored encrypted, message deleted); /goldpass = today's code.
  Live price every 15 s (OANDA = TVC), EGP grams, trend meter (3 timeframes), «أقوى صفقة دلوقتي»
  (buy/sell side, entry zone, stop, 2 targets, R:R, condition, price ladder), strongest signals, all quick/swing scenarios,
  support/resistance zones, indicator votes, lot calculator. Owner-only: never posted to groups/members.
  Engine `bot/goldpro.py`: candles judged ONLY on closed bars (`col[1]|tf`, 15m/1h/4h/D) with an anti-trap filter (key level,
  bigger-timeframe trend, RSI, body/wick, size vs ATR, next bar confirms → real / waiting / weak / trap), false breakouts
  and liquidity sweeps, 8 schools voting (trend, momentum ×8, Ichimoku, candles, S/R, traps, VWAP, TV consensus) →
  confluence %; the best trade needs |confluence| ≥20, R:R ≥1.2 and no fresh trap at its level, else «استنى».
  Lots: 1 lot = 100 oz, rounded down. Journal `bot/goldjournal.py` (service loop every 30 s, even with the page closed):
  every best trade shown is followed to stop / t1 / t2 / expiry, losses included; file at GOLD_DB or /data (Railway volume).
  Owner 2026-12-17 «عاوز الأقوى»: the app shows ONE call (the stronger side of the confluence, its strength % and label
  always visible, weak = «حجم صغير»), its best trade + rough ETA to entry/t1/t2 (1-hour ATR: trend…random-walk range,
  labelled an estimate), other scenarios folded away. «مين بيشتري» = money flow (MFI, Chaikin, closed-bar close position,
  relative volume) on OANDA + GLD + COMEX GC1! → buyers %, also a school. Spot gold has no order book: said on screen.
  🔔 Push alerts to the OWNER only (ADMIN_IDS, Telegram DM; `cron.gold_owner_job` every minute, every day except Saturday,
  `goldpro.hot`, `state["goldalert"]`): 🔥 «فرصة نار» = strength ≥30, R:R ≥1.5, no trap, price in the entry zone AND money
  flow agrees or a real confirmed candle; ⚡ «جهّز» within 1-hour ATR of the zone; 🕯 real candles (4h/D, 1h if ≥30);
  ⚠️ closed-bar traps; 🔄 strong-side flip. Each once; max 15 a day; every 🔥 is followed to t1/t2/stop and the result
  is always sent (record in `goldalert["record"]`). /goldalerts on|off (owner, private) shows status and record.
  Fix 2026-12-18 (owner: «إشارات عكسية»; real record then: 1 closed = 1 loss, a buy AND a sell open together): no entry
  below 20% strength (lean shown only, `MIN_STRENGTH`); new «🧲 بيع من مقاومة» (rally) scenario so downtrends sell
  bounces, not lows; `exhausted` = day ran ≥0.7 ATR and price at the edge → no breakout/breakdown chase; with-trend
  pullback/rally preferred; `goldpro.fired` = the scenario's condition on the last CLOSED 1h/4h bar — the journal opens
  only then, at the real price (results in R from that fill), 🔥 alerts need it too; a strong opposite call closes a live
  record at market ("flip") and cancels waiting ones. Never two opposite trades at once.
  ⚡ «صفقة دلوقتي» (owner 2026-12-18: «محتاج صفقة بصفقتها في ثانيتها», no waiting for zones): `bot/goldscalp.py`, gold-app
  loop every 3 s + /scalp (same key rules). Market-price entry on the side of a weighted 1m/5m/15m/1h score (EMAs, MACD,
  RSI with exhaustion flip, last closed 5m bar, VWAP); stop = max(1.2·ATR5, beyond the last 5m bar), T1 1.5R (half + stop
  to entry), T2 2.5R, 30-min time exit, 60 s pause after a stop. One scalp at a time; every result kept in R
  (GOLD_SCALP_DB or /data/gold_scalps.json). Page card at the top: live P/L, track bar, sound/vibration on a new scalp.
  🧪 Smarter, tested (owner 2026-12-18: «أكثر ذكاء… نسبة نجاح أقوى»): backtests on real Yahoo candles (`bot/goldind.py` =
  TradingView-formula indicators, `bot/goldbt.py`). Findings: the old any-signal scalps lost (44% wins, −58R in 2 months);
  5-min indicators alone ≈ coin flip; pullback buys and RSI fades lost. What held up (GC=F hourly 2024-07→2026-12, 4 periods
  all positive): 🏆 «الاتجاه الكبير» (`bot/goldtrend.py`): an hourly CLOSE beyond the 5-day (120 h) high/low on the side of
  the 200-hour EMA → market entry, stop 1.5×ATR1h, half at 1R + stop to entry, rest 2R, 48 h max (~55% wins, +0.16R/trade,
  ~2 a week). Source 1 = Yahoo GC=F hourly (gold-app reg_loop, every minute), source 2 = TradingView OANDA=TVC (same side
  of their 200 h EMA, near their 5-day extreme); levels in OANDA spot; record in /data/gold_trend.json. ⚡ Scalps now open
  only on a full A-setup (`goldscalp.setup`: 15 m trend + DI, ADX ≥20, 1 h agrees, no chase, RSI zone, closed 5 m trigger
  bar, session, volatility; 2 of 4 confirmations: MACD, VWAP, DXY, silver) AND only in the direction of a breakout from the
  last 24 h (~59% wins in 60 days); T1 1R + BE, T2 2R, 45 min, spread charged. No breakout → the page says so and shows the
  hourly close level that would trigger it. Backtest recomputed on the server every 12 h (`goldbt.server`) and shown on the
  page («🧪 اختبار على تاريخ حقيقي»). Telegram: `gold_owner_job` polls the app's /scalp with the master key (/goldkey) and
  DMs the owner each new 🏆/⚡ trade and every 🏆 result (`goldalert["app"]`).
  📈 «مع الاتجاه» (owner 2026-12-18: «مش هقعد ساعتين… غباء اصطناعي»): when no breakout trade is open and the big trend is
  clear (direction of the last 5-day breakout = side of the 200 h EMA, `regime()["with"]`), the trend card opens a trade at
  the market price at once (`kind` "with"; same stop/targets; after any exit it waits for the next hourly close). Tested:
  1072 trades, 52.6% wins, +0.04R avg, all 4 periods positive but max drawdown 44R → labelled weaker, smaller size. A trade
  is closed at market if the big trend flips. Extending 5 m scalps to the whole trend LOST out of sample → still 24 h only.
  2026-12-21 (owner: «مش بتتحدث أول بأول، السكالب مش موجود، معادلات رياضية معقدة»): live price every 1 s
  (`gold_app.price_loop` 1.5 s light scan OANDA=TVC → /price; the page polls it and recomputes open-trade P/L).
  🧮 `bot/goldquant.py` on Yahoo GC=F 5 m (refreshed in reg_loop): Hurst from VR(4), ER, Kalman local-linear-trend,
  GARCH(1,1) grid-MLE → 1σ ranges, z-score, autocorr, entropy, OLS slope/R²/t; shown as a description only — tested as
  5 m entry signals they ALL lost after spread. Trade cards show the random-walk first-passage probability of T1/T2 before
  the stop (`odds`; a Kalman-drift version gave 90%+ = overconfident, not shown). Scalps open on every A-setup again:
  tier "trend" (with a <24 h breakout, ~59% wins) vs "test" (54% wins, net ≈ 0), labelled on the page, in the record and
  in Telegram. 💼 Balance card (`gbal` in localStorage): the calculator's default balance used to be $10,000 (now empty);
  no size is suggested until the real balance is typed, and trades too big for the chosen risk say so in $ and %.
  ₿ Bitcoin tab (owner 2026-12-21 «تضيف بيتكوين»): `?a=btc` on /price and /scalp (`gold_app.btc_tick`/`btc_view`, BX).
  Binance BTCUSDT must agree with Coinbase BTCUSD (TradingView, 0.3%); Yahoo BTC-USD hourly → `goldtrend.regime`, 5 m →
  goldquant. Same hourly trend card (breakout + «مع الاتجاه», cost $20/BTC, open every day, /data/btc_trend.json). Tested
  (`goldbt.btc_server`): breakout 287 trades 50.5% wins +0.09R avg but 2 flat periods; with-trend +0.04R; 5 m scalps LOST
  (≈50% wins, −68R) → NO scalps for BTC, said on screen. 1 lot = 1 BTC (check broker). Gold-only sections are hidden on the
  BTC tab (`body.btc .goldonly`). Telegram DMs cover BTC trend trades too (first look only seeds; Saturday included).
  ₿ 2026-12-25 (owner: «تحديث قوي لبيتكوين… صفقات سريعة اكتر»): «⚡ صفقة اليوم» (`goldtrend.Trend(fast=True)`, `BX["f"]`,
  btc_fast.json): an hourly close beyond the last 24 h high/low on the 200 h EMA side AND in the direction of the big
  (120 h) trend, same stop/targets, 24 h max, closed if the big trend flips. Tested BTC-USD 1h 2024-12→2026-12, $20 cost:
  476 trades, 51.7% wins, +0.105R, ~4.6/week, quarters 10.3/−1.4/17.7/23.6 (without the big-trend filter: +0.05R).
  15 m breakouts (29/162 variants positive) and pullback buys (unstable) were rejected; 5 m still lost. 🔍 `bot/btcana.py`:
  4-timeframe read (15m/1h/4h/D), range position, typical moves, ETH / BTC dominance / USDT dominance: description only.
  Every open trade card has a step-by-step plan (size, stop, T1 half + stop to entry, time exit). Telegram DMs cover
  «صفقة اليوم» opens and results.
  ➕ 2026-12-25 (owner: «حاجات أدق… مميزات اخري»): 📒 «صفقتي» card (the owner types the broker trade: side, entry,
  lots, stop, target; saved in localStorage `gmy_gold`/`gmy_btc`; live P/L in $ and % of balance, distance to stop,
  loss at stop, warnings for no stop / >3% risk / stop passed). ⏰ «السوق دلوقتي» (`bot/goldextra.py`): open markets
  (Tokyo/London/NY in their own hours) + average move of each Cairo hour from 60 days of hourly candles. 📅 Big US news
  (TradingView economic calendar, importance high, one source, labelled; `goldengine.cal` every 30 min), a warning on
  the page within an hour of an event and a Telegram heads-up to the owner 30 min before (`goldalert["cal"]`).
  🔔 /galert btc 50600 · /galert gold 3650 (owner, private; `state["palert"]`, max 15): one DM when the confirmed price
  reaches the level (`price_alert_job` every loop pass, using the lowest/highest confirmed price since the last pass).
- 🧰 Command review (owner 2026-12-29 «راجع كل الأوامر»), all tested through `handle()` with live data:
  «أساسيات X» / «السعر العادل X» used to CRASH for every stock (a local `from .symbols import resolve` in
  `personal_text` shadowed the global; never import a module-level name again inside a function that uses it earlier).
  `symbols.resolve`: any of the ~298 listed tickers counts as exact (small letters too, except `TICKER_WORDS` like
  fire/tour/misr); a ticker one letter off a listed one («MTEE» → MTIE) is a guess (`_one_off`). /report and /mudarba
  on demand: `market.latest_closes` = the last FINISHED session from TradingView where it reconciles (Yahoo said
  «آخر إغلاق 27-12» on the 29th). /watch and the personal summaries: `market.last_changes` (live in session, else the
  last close) instead of `P.day_changes`, which showed «مفيش بيانات» outside the session. `P.prices` (alerts, portfolio)
  = TradingView's price when tied to Yahoo; a price alert fires only if a separate TradingView fetch shows today's bar.
  Duplicate alerts refused; «تنبيه COMI 130» = «نبهني». «COMI عامل ايه» = the stock, not a greeting. Franco keeps
  egx30/rsi14/q3 (`franco.KEEP`). Calculator: «اشتريت 100 ب 10 وبعت ب 12». KB live-only lines reworded in Telegram
  (`mika_kb.tg_text`). «egx30» / «المؤشر» → the market report.
- 👥 Group review (owner 2026-12-29 «راجع الجروبات»): any mention of the bot used to get a greeting («hi» is inside
  «Machiavelli»; Franco also turned «Borsa» in the @username into «البورصه») → the @username is removed before
  Franco/understanding, ASCII FAQ keys match whole words only. Addressed in a group: «قارن …», «أساسيات X»,
  «السوق عامل ايه»/«egx30» → compare / free fund card / report; /fund /qima /fair /qaren /trend work in groups (free
  versions). Listed tickers outside the 141 («ICID») answered in groups with stock talk (`find_mention` alias «~SYM»).
  Fuzzy guesses are never posted unasked in a group. Short group stock replies carry the «⚠️ بلّغ» button.
  Anti-spam: a tagged channel / other group / other bot (`promo_mention`, `bot.get_chat`, cached) = an ad; tagging a
  person, our official group or channel is fine. Morning message now logs sent / not confirmed.
- 🗓 Scheduled posts + Facebook review (2026-12-29): every Zapier run of the page webhook finished (scenario, wrap, news,
  pillars all reached the page). Target-hit posts: the confirmation is TradingView's bar dated TODAY (was a Yahoo
  second look with no date). Radar (`build_watch`) and live pulse leaders also need `tv_live_ok`. Facebook: no news from
  crypto sites (`CRYPTO_SRC`, e.g. Beincrypto «SpaceX ×25») or price-hype headlines (`HYPE`); gold/silver posts always
  get the gold/silver explanation. Pre-market «🧲 تجميع هادي» only if the last day moved <3% (MHOT +6.2% had it).
  New log lines: morning sent/not, radar posted, pulse/weekly posted, challenge scored n/m + duel announcement.
- 🎯 target-hit posts for stocks the bot rated 🟢 إيجابي.
- Replies to members who talk about a stock (short confirmed card, 15-min cooldown per stock).
- 🔎 Private understanding (`bot/phonetic.py`, `bot/egx_data/egx_all.json` = all 298 EGX stocks from TradingView):
  any stock by how it sounds in Arabic letters («فيوتشر كير» → Future Care) or English, after the bot's own aliases
  (`symbols.resolve` step 4; chat words in `phonetic.CHAT` never match; 3-letter skeletons must be exact; a short
  piece inside a long sentence doesn't count). Listed stocks without two-source data get an honest «found it, no
  confirmed numbers» reply (single-source TV prices only via tvonly, below). Questions → Mika's ~850 built-in answers (`mika_kb`,
  marker `K:`) before fuzzy stock guesses. Unknown text → «قصدك؟» buttons with the closest topics (`mika_kb.closest`,
  `k:i`), else help with buttons (`HELP_FALLBACK`). Unanswered private texts kept in `state["unknown"]` (last 300, text only)
  → admin /unknown, so answers can be added. AI: the owner can't pay, so the free GEMINI_API_KEY secret (Google AI Studio,
  `ai._gemini`, models from GEMINI_MODEL, 200/day) is used when ANTHROPIC_API_KEY is absent (or the key the owner sent with /aikey in private, `state["aikey"]`,
  message deleted; default model gemini-3.5-flash-lite — 2.5 is closed to new users); same rules + `numbers_ok`.
  Stock card buttons: watch, refresh, alerts, 📰 the stock's news (`n:SYM`, 14 days), 🏭 its sector, 📤 share link.
  `phonetic.TICKER_ALIAS` maps codes people use to ISIN-only listings (FCMD → Future Care; Yahoo has no FCMD.CA).
  Owner's decision (2026-12-16): a listed stock Yahoo gives no data for → private card from TradingView ONLY
  (`bot/tvonly.py`: two separate TV fetches within 1%, bar date shown, labelled «one source, check with your broker»).
  Only for on-demand private cards / Mika's data block — never group alerts, picks or records. 🧠 Anything else in private → Claude (`bot/ai.py`, only if the ANTHROPIC_API_KEY secret is set;
  25/person/day, 1500/day, `state["ai"]`). 🍸 Cocktail (owner 2026-12-26): Claude → ChatGPT (OPENAI_API_KEY secret or /aikey sk-… →
  `state["openaikey"]`, `ai._openai`, OPENAI_MODEL default gpt-5-mini,gpt-4.1-mini,gpt-4o-mini) → Gemini; a reply that breaks a rule
  falls through to the next brain. Egyptian Arabic, no advice/predictions, every number must be in the
  confirmed data block or the question (`ai.numbers_ok`), else dropped → help message.
- 📊 Fundamentals card (`bot/fundcard.py`, owner's format 2026-12-20): /fund SYM, /qima, «أساسيات X» / «السعر العادل X» in
  private, and the «📊 الأساسيات والسعر العادل» stock-card button (`fd:SYM`). 📌 lines: name, hook, close + 52w, revenue,
  net profit, EPS, dividends + yield, P/E + forward P/E, fair-value range (Graham sqrt(22.5·EPS·BV) and EPS × 6/8/10,
  the multiple labelled as an assumption, «تقدير مش هدف»), two questions, sources, «ليست توصية». Price must match
  TradingView vs Yahoo within 0.5%; net profit TTM (TV) vs Yahoo's 4-quarter sum within 2% else no EPS/P/E/fair value
  («المصدرين مش متفقين»); BV within 2% for Graham; 52w shown only if both agree within 1%. 3 h cache. On demand only.
  Button «📊 تحليل السهم بالسعر العادل» on stock cards, «📊 تحليل الأسهم بالسعر العادل» in the main/help menus (`fl:disc`).
  📋 The 180 biggest stocks (TradingView market cap, `fundcard.TOP_N`): `cron.fair_job` computes them in the background
  after the close (session days from 16:30, or at once when the list is empty outside the session; never 09:55–16:30),
  one stock at a time, both sources each, state changed only on the event loop → `state["fair"]` (day/todo/rows/date).
  /fair or «السعر العادل» → list: free = top 5 by price vs fair mid; 👑 Pro (and admins, private only) = top 20 + sort by
  lowest P/E, highest yield, profit growth, price above the high estimate. 👑 Pro card adds: up to 6 methods (Graham,
  P/E 8 TTM, sector median P/E (TV, ≥4 stocks), P/E 8 on analysts' next-year EPS, BV × ROE/26% (T-bill assumption),
  dividends ÷ 8% only if payout ≥40%) + their median, «what the price assumes» (EPS needed for P/E 8), quality ratios
  (ROE, margins, D/E, current ratio, P/B, EV/EBITDA, FCF yield; TradingView, labelled), warning flags, rank among the 180.
  Free card shows one honest line about Pro. In groups the card is always the free one.
- ⚖️ قارن ميكا (`bot/compare.py`, owner 2026-12-27 «تطوير قوي للعام + مخصوص لبرو»): «قارن COMI ETEL» / «قارن فوري جهينة» /
  /qaren in private: `FC.compute` per stock (same two-source checks), side by side, «—» for anything unconfirmed, no winner.
  Free 2 stocks, Pro 4 + quality rows (ROE, margins, D/E, P/B, current ratio, median of methods). `split_syms` = best split
  into exact names. Any of the ~298 listed tickers typed as-is counts (`compare._listed`, «ICID CLHO» used to fall to the
  help text); if a name isn't understood the member is told which word. Yahoo a quarter behind on profit → the P/E
  from TradingView alone, labelled «TradingView بس» (`pe_tv`, no fair value from it). Arabic names for listed stocks
  outside the 141: `symbols.EXTRA_AR`. 🔥 /trend or «الأكثر سؤالا»: stocks asked about in the bot in the last 2 days (`interest.asked`, people
  counted), buttons to confirmed cards. Menu buttons `cmp` / `tr`. 👑 `cron.pro_fair_watch`: once a day (16:30–21:30) after
  today's 180 list is done, each Pro member gets their watch + portfolio stocks vs the fair range (`pro["fairdm"]`).
  One «🆕 الجديد في ميكا» post 2026-12-27 16:10 (CORP_POSTS `new_20261227`: groups + official group + subscribers).
- 🧮 حاسبة ميكا (`bot/calc.py`, private or when addressed in a group): average buy price, profit/loss, % between two
  prices, price ± %, % needed after a loss. Only the member's own numbers; says fees/taxes not included + not advice.
  «اشتريت …» that isn't a portfolio buy goes to the calculator.
- 🔤 Franco-Arabic (`bot/franco.py`): «el borsa 3amla eh» → Arabic letters before understanding (Telegram + the live);
  tickers and unknown Latin words kept as-is for the stock search. `engage.colloq` also folds English trading words
  (ستوب/تارجت/فوليوم…) and no longer clips real doubled letters («مكرر», «egx33»).
- Private follow-ups: anyone who asked about a stock (3 days) gets one DM if it moves ±4% today or
  hits a target (max 3/day/person, mute button, skips people who already watch/hold it).
- 🔬 Deep analysis of the most-requested stocks (ADX, regression, Stochastic, Sharpe, OBV, pivots,
  Fibonacci…): posted once on 2026-12-13, and on demand with /deep (admin, private).
- After the close: from 14:50, every 10 min, wait for the OFFICIAL closes (after the closing auction:
  `market.final_ready` — also requires TradingView's closes unchanged for 8+ minutes, so ~15:00 at the earliest). Then 🔔 session wrap in groups (market + how today's alerted stocks closed +
  targets hit + record), then the private daily report (from 15:30). Nothing by 20:00 → admin is told,
  nothing is posted. Thursday weekly wrap only after that day's wrap.
- 📋 After the wrap (15:10–20:00, once a day, `picks_wrap`, `state["last_picks_wrap"]`): how every stock the bot named
  that day closed — morning scenario picks (`state["scenario_syms"]`) and sent spotlights (`state["spot_sent"]`) —
  up AND down, official closes confirmed by Yahoo-patched history + a second TradingView fetch (`pick_close`).
  Never call a stock «our recommendation» unless it really was one.
- 🧲 Lead finder (`bot/leads.py`, `state["leads"]`, owner 2026-12-29): /leads (ADMIN_IDS only, private) and once a day at 18:00 →
  public Telegram channels/groups about the Egyptian market, for the owner to contact himself. Sources: hand-checked `SEEDS`, channels
  they link to, channels advertised in our groups (posts the anti-spam deletes, `LD.spotted`), and `/leads t.me/x`. Reads public
  t.me pages only (size, description, contact handle written there); ≥200 members, active in the last 30 days. Cards with a
  ready message + ✅/❌ (`ld:`). The bot NEVER messages leads, and never collects members. tgstat/telemetr/search
  engines block bots: don't scrape them.
- 🛰 Customers & subscriptions (owner's «Intelligence System V3» directive, 2026-12-29): `bot/intent.py` (Egyptian Arabic intents:
  rules, then an idea layer; no AI), `bot/crm.py` (`state["crm"]`: leads, consent, tickets, starts, sales, audit; stage read from facts first;
  intent score with 72 h half-life = ranking, not probability), `bot/crm_bot.py` (answers, buttons `cm:`/`cp:`, admin actions, daily job),
  `bot/crm_admin.py` (screens; `data()` = the dashboard's view), `bot/campaign.py` (see below).
  In `handle()` it runs BEFORE the official-group gate. Admin help: /crm. Names already taken: /leads = channel finder, /report = market.
  Never: post a campaign without the admin's publish button, turn follow-ups on in code (`/approve followup`; consent, 1 per 48 h, 2 per week,
  11:00–21:00, one unanswered = stop), activate from a screenshot, log a member's id.
  /pause = emergency stop (follow-ups, campaign posts, Pro promos). Weekly Pro DMs skip opt-outs, refusals and open problems.
  Dashboard = a real private server, no customer data in any HTML (production audit, 2026-12-29): `bot/crm_server.py` + `crm_page.html`
  (memory only, needs CRM_SECRET; `live/Dockerfile.crm`), `bot/crm_link.py` pushes the live view every ~30 s; /crmserver https://host SECRET (owner),
  /dashboard = one-time login link. NOT hosted yet (Railway account inactive). Test data shows a red banner: `CRM.origin` says production only
  inside the bot's GitHub run on main. /audit = aggregates from the live state + the record each came from + the bot's channel rights.
  Products never mix (`CRM.ledger`): ميكا برو = the bot's payment records (149/399; offers 99/299), channel private group = /sale only (535 is the
  owner's figure, not in any bot record). Free Pro (invites, gifts, contest) isn't a subscriber. Score = past interest; `CRM.eligible` = may be
  sold to now (current and former subscribers never in /hot). Events are ordered by Telegram's own message time.
  Staged rollout (owner's order 2026-12-29): `bot/crm_deploy.py` backs up the encrypted state before the first start (`state/backup_before_crm.enc`,
  never delete) and checks every other record is unchanged, else `CB.OFF` = the bot as before. `cfg["stage"]` "admin" = members see the old bot
  (questions only recorded, problems sent to admins) until an admin types /golive (/golive off undoes it). `cfg["paused"]` starts True: no
  follow-ups, no campaign publishing, no Pro promos (weekly included). `CB.guard`: 3 crashes → switches itself off. /audience = real audience
  («مش مسجل» ≠ 0), /segments. Optional menu + consent (`cm:prv/offers/need/ask`). The owner stated 535 / 30 days on 2026-12-29.
  Undo: revert the commit; `state["crm"]` is additive and nothing else reads it. Tests: `python -m unittest discover -s tests` (run before every merge).
- 💚 WhatsApp group = the MAIN product (owner's directives V4 / VIP 535 / contract 6.0, 2026-12-29): private WhatsApp group, 535 EGP / 30 days, official number
  set with /vipnumber (or the WA_NUMBER secret), never in the source. `bot/vip.py` (`state["wa"]`, its own records: requests, inquiries, members, payments; phone = identity), never mixed with ميكا برو.
  The bot can't see the WhatsApp group, link presses or sent messages: an inquiry/payment/entry counts only when an admin records it (/vipask, /vipadd, /vipin, /viprenew,
  /vipout, /viprefund, /vipimport with a review step). Imported amounts are never confirmed revenue; the owner's estimate of current members is never shown as data.
  Links `?start=MR535_TG_CHANNEL|TG_BOT|FB|TRIAL|RENEWAL` → «كلمنا على واتساب» → wa.me with a personal code. Admins get one alert at 7/3/1 days; members are never messaged.
  Screens: /vip /vipleads /vipstats /viprenewals /viprevenue /vipgrowth /vipforecast /vipcampaign /viplinks /vipwho /vipcsv /viphelp. A forecast appears only with 14 days,
  20 sales and 20 renewals due. What members get is quoted only from `/private 535 30 <words>`; until then the bot says «اسأل الإدارة». Wati (`bot/wati.py`) = off, no network
  code (paid, not approved, docs unreachable).
- 🧭 Growth screens: `bot/crm_insight.py` (use counts, checkouts, money, cohorts, segments A1–X2, priority 1–7, next action, journey, problems) and `bot/crm_ops.py`
  (/deepaudit /abandoned /funnel /conversion /products /retention /insights /consents /segments /today /hot /daily, /dashboard = buttons inside Telegram). What people SAY sets the
  priority group, the score only orders inside it; «لأ»/«بعدين» and paying cancel earlier signals. Labels ✅🟡⭕⬜❔ separate verified, partial, zero, not recorded, unknown.
  `bot/replies.py` = ≥5 wordings per question and product, each passes `check()` (our numbers only, no promise, no pressure). `intent.FIRST` = small words that flip the meaning;
  `intent.product()` = which product they mean. Sets: `tests/pairs*.py` (first-run blind scores: 83/127, 25/40, 29/40).
- 📣 Campaigns (`bot/campaign.py`, `bot/vip_campaign.py`): VIP 30 days, PRO 7 days, drafts only. A post needs /resume + its own flag (/vip_campaign_on or /pro_campaign_on) + /preview +
  the publish button. Flags are separate (`promo`, `followup`, `pro_campaign`, `vip_campaign`); /resume opens nothing; /emergency_stop closes all. Weekly Pro DMs go only to people
  who agreed to the «pro» category (`CRM.agreed`), and need /promo_on. Daily report 20:30 (/report_time). /rollback = members back to the old bot, nothing deleted.
  `crm_deploy.VERSION` crm-2 writes its own backup `state/backup_before_crm-2.enc`; never delete either backup. No sales or member counts in this public repo.
- 🧩 Corrective release (owner's directive, 2026-12-29, branch only until the owner approves):
  · `bot/nlu.py` runs before `bot/intent.py`: spelling + Franco repair, clauses, «what they did NOT mean», marketing withdrawal read on its own (polarity, not a
    phrase list), promised-profit questions. `Result.out` = "promo" (offers stop, stock alerts stay) or "all"; obeyed first, in every stage, then the other question is answered without prices.
    Unsure → marketing stops first, then a button asks. A price/trial/join/pay question with no known product → `CRM.which_text` («تقصد ميكا برو ولا جروب الواتساب؟»), no price; the pending
    question is kept in `p["ask"]`. GUARANTEE answers never carry a price or offer. «السهم بكام» → `cron.WHICH_STOCK`. Every selling broadcast needs `promo=True` (checked again at each send).
  · `bot/refunds.py`: `state["pro"]["grants"][uid]` = one line per addition (`pay:12`, `gift:key/host/admin/contest`). Always add days through `PRO.extend(..., src)`. Full refund = preview + admin button,
    takes back only its own unused days. Partial or unexplained → `crm.refq`, admin decides (`/refund 12 days 10` or the button). `PRO.payers` = who really counts as paying.
  · `bot/store.py`: the state is pushed as a git commit built without touching the running files; never over a newer state; retries; unreadable state → last good version or refuse to run (never empty).
    `cron.money_key` = what is pushed before the next message is read. `state["beat"]` / `outages` = signs of life. `.github/workflows/watch.yml` + `bot/watch.py`: starts a run when none is alive, never cancels.
  · /perms (admin, private) = which group lacks which bot right and what that stops; read only.
  · Tests: `tests/test_optout.py` is the critical suite (zero misses allowed); `tests/eval200.py`, `test_context.py`, `test_refunds.py`, `test_reliability.py`. New real wordings that fail go into the suites.
- ♟️ ورشة السهم (owner's Mika-EGX.md, 2026-12-29; merged for admins only on 2026-12-30; only the owner opens it to members with `/ws on`): private only, never in groups.
  `bot/workshop.py` (session in memory 30 min, back / start over, late and double presses dropped, opt-in alerts, `/ws`), `wscreens.py` (one function per screen, buttons `ws:<screen>:<arg>`),
  `wtext.py` (which question a text asks: ideas in any order, then the closest examples in `egx_data/asks.json` = buttons «تقصد واحدة من دي؟», never an answer), `wcalc.py` (Decimal sums), `wsdata.py`
  (one TradingView scan for the exchange, Yahoo candles, last good scan kept 15 min with its read time), `evidence.py` + `egx_data/facts.json` (dated facts with their source; corrections keep the old line), `wcard.py`.
  Stage `state["ws"]["stage"]`: "admin" (default) / "all" / "off" by `/ws on|admin|off`. Quantities and prices a member types are never saved. `/fact SYM field value | date | https link | title`, `/facts SYM`, `/wspreview`.
  A fact is «مؤكد» only from an official document an admin opened; press = «احتمال يحتاج تأكيد». No holder names, order book, rights price or executed trades without a source: say it's missing.
  Workshop answers never carry a price or an offer. Tests: `tests/test_workshop.py`, `tests/test_wcalc.py`.
- 🏢 مركز قرارات الشركات (owner's handover directive 10.0, 2026-12-30; branch `codex/mika-deal-review-20261229`, PR #2, not merged without the owner's approval):
  · `bot/bizcalc.py` (sums only, no network) + `bot/bizdesk.py` (screens, `bz:` buttons, /biz, link `?start=bz_<tool>`): 10 tools (cash, branch, price, ads, rescue, plant, client, subs,
    gone, fx). A missing number is None and named, never zero. People's numbers are NOT stored: they sit in the bot's own message (folded list) and are read back from it on a press; never in
    callback_data, state or logs. `state["biz"]` = stage (admin by default; /biz on · admin · off), daily counts per tool, favourites, and lab notes people agreed to save (/lab, cleared by /forgetme).
  · ♟ `bot/investor_desk.py` + growth/diligence/company_review/deal_review + `bot/revval.py` (/desk /grow /inspect /reverse …): admins only, private.
  · `bot/datum.py` = what every published figure must carry and when two may be compared. Edita was checked against the company report on 2026-12-30.
  · `ai.numbers_ok`: a member's own number is no proof of a price; a move may not be told the other way round. Ordinary small counts still pass.
  · Not built yet: PDF reading, ownership/promise records, peer comparison on real statements, personalisation settings, weekly report, D1/D7/D30 return rates.
  · Tests: `tests/test_bizcenter.py`, `tests/test_desk_routes.py` (through `cron.handle` / `on_button`).
- 🗞 Company wire (`bot/wire.py`, owner 2026-12-30: «فين 298 شركة… تحديث تلقائي»): stake moves, coupons, free shares, splits, rights, capital, management and treasury shares for every listed
  stock, read from two papers that let programs read them (alborsaanews.com, amwalalghad.com; WordPress posts, robots.txt open). Archive `egx_data/wire.json` from 2023-01-01, then every 15 min
  07:00–23:59 into `state["wire"]` (title facts + link only). A company name that isn't certain is dropped, never guessed (`_NOT`, `_OTHER`, `names_press.json`); title and text must agree. Screens: `wh` (who holds),
  `sp` (split/coupon/free), `hm` (stake moves, whole market), `cl` (coming coupons/free shares); follow alerts `fa:SYM|facts` use it too. Mubasher and the EGX site block programs: don't scrape them.
  Egypt has no market maker mechanism yet (FRA: early 2027, `MAKER`); update that sentence when it starts. Buttons: green = sets an alert, red = removes, blue = main next step (`workshop.keyboard`).
- 🧪 Tip checker (`bot/tipcheck.py`, screens `tp`/`tk`, owner 2026-12-30): a member pastes a tip in private → entry/targets/stop read by rules, set beside the live price, a year of the stock's own history
  (`reach`: target or stop first within 20 sessions, a tie counts against the tip), liquidity, published events and words like «مضمون». Never «safe», never buy/sell, never who sent it; the pasted text isn't kept.
  `workshop.is_tip` runs before the subscription answers (a tip that says «VIP» isn't a question about us); a member's own opt-out still wins. Pictures aren't read. Same stage as the workshop (/ws).
  Wire kind `out` = delisting / suspended trading, always first in the checker for 60 days.
- 💵 Wrong prices (owner 2026-12-30: ORAS card said 71.05, market 729): Yahoo repeated one old number for a year with no volume, the bot saw it disagree with TradingView and still showed it as «the last close». Now
  `market.dead_feed` (20 sessions, one close, no volume) and `market.contradicts` (over the session limit away from TradingView) → `get_history` returns None → the card comes from TradingView alone, labelled; no portfolio
  price or alert from it. A one-day move over 21% = the share changed (rights, split): price only, no averages, never called a loss. An unconfirmed price may be shown as «last close» only when it is merely late.
- 🛡 حارس الأرقام (`bot/guard.py`, `state["guard"]`, owner 2026-12-30 after ORAS showed 71 instead of 729; branch only until the owner approves its release):
  session days 08:20 (full report to the admins, before anything is posted), 10:25 and 15:20 (admins hear only about newly stopped stocks). Every listed stock: two
  TradingView reads + the close saved at the last check; the 141 main ones also against Yahoo. A price that breaks away without a published rights/split/free-share event
  goes into `market.STOPPED`, which EVERY price reader must obey (snapshot, bars, quote, analyze, get_history, personal.prices, tvonly, fundcard, wsdata, session): a new price
  reader has to check it too. It comes back when the price is back, or by an admin (`/guard`, `/guard stop SYM`, `/guard ok SYM`, button `gu:ok:`); a manual stop only by hand.
  Never messages members. It can't see a mistake both sources share, and the gold app / TikTok live services don't read the list. Tests: `tests/test_guard.py`.
- 👀 «ميكا بيتابعك» (`bot/follow.py`, `state["follow"]`, owner 2026-12-30: «ابدا واطلاقة لي للكل بس ميكا برو زود شويه تفاصيل»): a member says in private «معايا جهينة وفوري، خليك متابعهم» → a preview they
  confirm, then ONE merged message when something really happened to THEIR stock (move, big-holder change, report, news, last coupon day), and reminders in their words. Followed stocks are skipped by the general big-move DM.
  Free 15 stocks / 10 reminders / 3 messages a day; Pro 50 / 30 / 8 + detail lines (volume vs average, sector, range, own P/L). Service, never marketing: no offers in these messages; every message has «وقف». Stage "all";
  owner: `/follow admin|off|on`. Members: /mika. Tests: `tests/test_follow.py`.
- 💬 «اسأل ميكا» (`bot/qa.py`, owner 2026-12-30: «يرد على كل الأسئلة… كأنه شات»): checked answers (EGX, funds, tax, short selling, risk, scams, freelancing, small business, personal money) with «تفاصيل ومثال», related questions and
  follow-ups («اشرح أكتر», «مثال»; memory only, 30 min). Runs in private before the workshop, never when a stock is named; addressed group messages get the short answer. `CHECKED` = date the rules were verified: tax law 153/2026
  (stamp 0.5‰ each side, 0.25‰ same session), short selling from 17-12-2026 (80 stocks), EGX30 futures from March 2026, deposit rate 20% (17-12-2026). Review those entries when a rule changes. `unsure()` = the ready answer looks
  off the point → the AI first (same daily caps, `ai.answer(known=, talk=)`), ready answer as the fallback. The AI may not name holders or managers or state a current rule from memory. Tests: `tests/test_qa.py`.
- 🔢 Direct number answers (`bot/ask.py`, owner's «Mika 2.0» spec stage 1, 2026-12-30, branch only until the owner approves): «CIB قفل كام», breadth, turnover, market value, biggest
  winner/loser/turnover, EGX30/70/100, shares count, «مين أغلى X ولا Y», the dollar → code only, no AI, number first, runs before `QA.answer`. Every reader returns ok + source + day + at,
  or a named reason (`WHY`: bad_symbol, source_down, no_data, conflict, stopped), never a silent empty. Yahoo with another close for that session = «تعارض», no number. The whole market's volume standing still
  >30 min in a session = «الأرقام متأخرة» before the number. `state["closes"]` = the market's closes of the last 5 sessions (`cron.closes_job` from 15:45, two equal reads); used only when the source is down,
  dated and labelled. Names: the bot's own first (TradingView still calls ARAB «بورتو جروب»). Market value is our sum of the companies whose share count is known, said so. Tests: `tests/test_ask.py`.
