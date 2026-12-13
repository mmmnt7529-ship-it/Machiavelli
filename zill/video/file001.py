"""FILE 001 script: 7 boxes, hidden word SEALED (one letter per box 1-6)."""
BOXES = [
 # n, emoji, answer, letter, clues, reveal line, note
 ("01", "☕", "COFFEE", "S",
  ["Billions of people start their day with me.", "I am bitter first. Then I'm sweet.", "Some people can't say a word until they've had me."],
  "Coffee. Every coffee brand on earth wants to be the first thing you think of in the morning.",
  None),
 ("02", "📱", "SMARTPHONE", "E",
  ["You touched me before you touched anyone today.", "I know where you are, right now.", "There is a good chance you are holding me."],
  "A smartphone. You're watching this on one of them, aren't you?",
  "Whoever opens this... I know you looked at the tag."),
 ("03", "🕶️", "SUNGLASSES", "A",
  ["I make strangers look mysterious.", "Famous people hide behind me.", "The sun is my only enemy."],
  "Sunglasses. Fitting. I hide too.",
  None),
 ("04", "🎮", "CONTROLLER", "L",
  ["I have buttons, but I am not a shirt.", "Grown adults lose sleep because of me.", "With me in your hands, you are a hero for an hour."],
  "A game controller. Which company made it? You already have an opinion. That's exactly why brands love this game.",
  "Stop counting the boxes. Start reading the tags."),
 ("05", "🚗", "CAR", "E",
  ["I carry you, and you feed me.", "I have a horn, but I am not an animal.", "You never forget your first one."],
  "A car. Picture the logo on the front. You just did, didn't you?",
  None),
 ("06", "⚽", "FOOTBALL", "D",
  ["Twenty-two people chase me at once.", "Billions of people watch me every four years.", "The best-paid players in the world spend their lives kicking me."],
  "A football. And if a player sent this box, their fans would have found them in three clues.",
  None),
]

def scenes():
    S = []
    add = lambda s, say='', **k: S.append(dict(s=s, say=say, **k))
    # ---- cold open / hook (first 30 s) ----
    add('row', "Seven boxes arrived this week.", t="Seven boxes<span class='dot'>.</span>", ch="00 · THE DELIVERY", sfx='thud')
    add('row', "Six of them have something inside. One of them is empty.", t="One is *empty*<span class='dot'>.</span>", ch="00 · THE DELIVERY", open='1')
    add('hook', "And somewhere in this video, I hid a word.", t="I hid<br>a *word*<span class='dot'>.</span>", fs=170, ch="00 · THE DELIVERY")
    add('hook', "One letter in each box. Find all six, and you'll know what the word is.", t="Six boxes.<br>Six *letters*<span class='dot'>.</span>", fs=140, ch="00 · THE DELIVERY")
    add('hook', "Most people miss the fourth letter. Don't be most people.", t="Most people miss<br>letter *four*<span class='dot'>.</span>", fs=120, ch="00 · THE DELIVERY")
    # ---- rules ----
    add('note', "Here are the rules. Three clues per box. After the third clue, you get five seconds. Pause, and guess. Then I open it.",
        a="THE RULES", t="1. Three clues per box.<br>2. Five seconds to guess.<br>3. Then I open it.<br>4. <u>Read every tag.</u>", ch="01 · THE RULES")
    add('note', "And if you're a brand, or someone famous, stay for box seven. It's for you.",
        a="THE RULES", t="5. Brands and famous people:<br>&nbsp;&nbsp;&nbsp;&nbsp;wait for box seven.", ch="01 · THE RULES")
    for i, (n, emo, ans, letter, clues, line, note) in enumerate(BOXES):
        ch = f"{i+2:02d} · BOX {n}"
        add('title', f"Box {int(n)}.", n=n, ch=ch, sfx='thud')
        for k, c in enumerate(clues, 1):
            add('clue', f"Clue {['one','two','three'][k-1]}. {c}", n=n, k=str(k), t=c, letter=letter, ch=ch)
        for k in '54321':
            add('count', '', n=n, k=k, dur=1.0, sfx='tick', ch=ch)
        add('reveal', line, n=n, e=emo, a=ans, t="Which <em>brand</em> did you picture?", ch=ch, sfx='thud')
        if i == 0:
            add('letter', "And look closer at the tag. There's your first letter. From now on, I won't point at them.", n=n, letter=letter,
                t="First letter. From now on, *you're on your own*.", ch=ch)
        add('slot', "If a brand had sent this box, its name would be right here. Hidden until the very last second. And you would have kept watching to find out.",
            n=n, t="Hidden until the last second.<br>And you *kept watching*.", ch=ch)
        if note:
            add('note', "There was a note in this one. " + note.replace('...', ','), a=f"NOTE FOUND IN BOX {n}", t=note, ch=ch)
    # ---- box 7 ----
    ch = "08 · BOX 07"
    add('title', "Box seven.", n="07", ch=ch, sfx='thud')
    add('empty', "It's empty.", t="Empty<span class='dot'>.</span>", ch=ch)
    add('empty', "This box is reserved. For a brand that wants to be the answer millions of strangers are trying to guess.",
        t="Reserved for *a brand*.", ch=ch)
    add('empty', "Or for someone famous. Give me three clues about yourself. Your fans will find you in seconds. Everyone else will be desperate to know who it was.",
        t="Or for *someone famous*.<br>Three clues. Your fans find you.", ch=ch)
    add('hook', "If that's you, the address is on the screen and in the description. I read everything.",
        t="thezillfiles<em>@</em>gmail.com", fs=96, ch=ch)
    # ---- payoff of file 000 + word ----
    ch = "09 · ANSWERS"
    add('note', "Now, file zero. I have keys, but open no locks. The answer is a keyboard. Or a piano. Both count. Some of you got it in under a minute.",
        a="FILE 000 · ANSWER", t="“I have keys but open no locks.”<br><br>A *keyboard*. Or a piano.<br>Both count.", ch=ch)
    add('hook', "And the hidden word? I'm not telling you. Write it in the comments. Backwards. So you don't spoil it for the others.",
        t="The word?<br>Comment it *backwards*.", fs=150, ch=ch)
    add('hook', "Next friday, file two. One of the boxes is already here. It's heavier than the others.",
        t="File 002.<br>It's *heavier*<span class='dot'>.</span>", fs=140, ch=ch)
    add('end', "I'm Zill. Someone sent me a box.", ch="", dur_min=20.0)
    return S
