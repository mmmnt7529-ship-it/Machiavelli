# Product marketing context — Machiavelli Borsa bot (ميكافيلي / ميكا)

Read by the marketing skills in `.claude/skills/` (social, copywriting, copy-editing, referrals,
community-marketing, marketing-psychology; MIT, from coreyhaines31/marketingskills). CLAUDE.md rules win
over anything a skill suggests.

## Product
- Free Telegram bot + groups for the Egyptian stock market (EGX), plus a Facebook page and a TikTok live.
- What members get (all real, all free): stock cards with prices confirmed by two sources (Yahoo +
  TradingView), the 09:45 morning message, the pre-session scenario, session status, live risers/fallers,
  filtered Egyptian market news, alerts on watched stocks, ~760 built-in answers about investing basics.
- Paid (optional): ميكا برو 149 EGP / 30 days or 399 / 90 days, inside the bot. The channel's separate private group is
  reported as 535 / 30 days: quote it only once an admin confirmed it with /private. Free reward: 14 days in the private VIP group for every 3 friends who are NEW to
  the bot and pick their type (investor / trader / beginner) — `bot/mika.py`.

## Audience
- Egyptian retail investors and traders, many beginners, mostly on phones, reading in Egyptian Arabic.
- Common pain: buying on tips («حد قالي»), late to moves, unsure which numbers to trust.

## Voice
- Egyptian colloquial Arabic, warm and plain, like a friend who knows the market. Short sentences.
- No emojis at the start of every line (owner asked). One emoji in a title is fine.

## Hard limits (override any skill advice)
- Never a buy/sell recommendation; market posts say «مش توصية».
- No profit promises, no "about to explode", no fear/FOMO, no fake scarcity or fake urgency.
  From marketing-psychology use only honest models: reciprocity, social proof with real numbers,
  goal-gradient (real progress), commitment, clarity. Loss-aversion / scarcity framings are off.
- Every number in copy must be real (state, confirmed data). Otherwise write no number.
- The track record shows misses too.
- Don't flood the groups: respect the existing once-per-day / rate limits.

## Learnings
- 2026-12-16: reminder texts (`mika.REMIND`) rewritten with the copywriting + referrals skills: the
  "new friend + picks a type" condition is now stated (a dropped condition is an unsupported claim),
  what the friend gets is said (double-sided value), contrast reveals and friend-shaming removed.
- 2026-12-16: Facebook page rebalanced with the social skill: news capped at 16/day, six non-news pillar
  slots a day (question, lesson, humor, rule, how-the-bot-works), the daily session wrap posted on the page.
  Bot link only in the «من جوه ميكا» pillar (links in the body cut Facebook reach). Check reach/comments per
  pillar after ~2 weeks before changing the mix again.
- 2026-12-26: community posts in the groups (`bot/community.py`), every day incl. Fri/Sat, written with the
  community-marketing idea of rituals and participation: questions about members' own experience, quizzes, polls,
  real market-history stories, humor, one bot tool at a time. Check replies/poll votes per kind after ~2 weeks.
