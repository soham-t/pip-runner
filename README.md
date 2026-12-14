# Pip Runner

Apple has stolen the briefcase full of cash, and Pip is giving chase. Run, jump, punch and shoot your way through 20 levels and 10 worlds, then beat Apple in a boss fight to get it back.

**Play:** https://soham-t.github.io/pip-runner/

## How to play

| Action | Keyboard | Phone / tablet |
|---|---|---|
| Move forward / back | → / ← or D / A | ▶ / ◀ buttons (left thumb) |
| Jump (hold for higher) | Space, ↑ or W | Jump button (left, above the walk buttons) |
| Punch (Fire during Apple fights) | X or J | Punch / Fire button (right thumb) |
| Crouch (on the ground) | Hold ↓ or S | Crouch button |
| Shield (Apple fights, level 3+) | Hold C | Shield button (right thumb) |
| Pause | P or Esc | ❚❚ |
| Mute | M | — |

- **Move** forward to reach coins sooner (riskier), or drop back for more time to react. The world keeps scrolling either way.
- **Jump** over spikes, gaps, rolling barrels and low bats. **Crouch** (hold ↓) under birds, swooping hawks and high rockets. Watch for a shadow on the ground from level 13: a rock is about to fall there, so move.
- **Punch** through cracked walls and spiky Grumbles. They're too tall to jump (but you can stomp them from above).
- **Coins:** collect them along the ground, in arcs over gaps, and on floating platforms.
- **Levels:** every 500 m is a new level (20 in all), a little faster each time (levels 1 to 5 start quick: 4.6 up to 5.4). The world changes every two levels: meadow, sunset hills, night town, misty forest, desert canyon, snow peaks, river delta, seaside docks, volcano and Apple's fortress. Expect steps and ledges, and from level 13 water and lava to hop across on logs, piers and stones.
- **Level picker.** On the name screen, pick the level to start from (1 to 20). The furthest level you have reached is saved for each name in this browser (`localStorage`, key `pip-runner-progress`). Names are trimmed and not case-sensitive. Levels past your furthest stay locked. The picker starts on your furthest level. A level counts as reached when you enter it. Levels a name reached in runs already on this device (saved runs, the scores file and the current session) count too, so a returning player keeps their place.
- **Starting at level N.** The run begins at that level's start, with the same speed, hazards, weather and fights as anyone who ran there. Like any new run, it starts with 3 lives, the Blaster, 0 coins, small Pip, a full shield and every tip unseen. There is no intro: that plays only from level 1. Your score counts only from that level's start, so starting late never beats a full run just on metres. The board shows "(from L N)" next to such runs. Starting at level 1 is the normal run.
- **Weather.** Every level has its own look. Levels 2, 4, 6, 8, 10, 11, 12, 14, 16, 17, 18, 19 and 20 also add an effect (13 in all). The level banner names it, a HUD icon shows it, and the first time one turns up a tip explains it.
  - **Wind** (levels 2, 4, 10, 12, 16, 18, 20) pushes Pip sideways in the air. A gust lasts 4 to 7 seconds and changes only when Pip is on the ground, so you can plan a jump. A headwind on its own never pushes Pip back past a spot a little behind where he starts (x 140), which keeps him clear of the phone Jump button; walking back can still take him to the left edge.
  - **Fog** (levels 6, 8, 10, 12, 14, 16, 17, 19, 20) hides the world far ahead, with a soft edge. Hazards appear late, but never too late to react at that level's speed. Lightning (levels 14 and 20) lifts the fog for a moment.
  - **Ice** (levels 11 and 12) makes Pip slide when he lands, and he speeds up and slows down slowly when walking.
  - All weather is off in Apple fights (from the warning until the fight ends), in sky stages and in the intro.
- **Power-ups:** magnet, double coins, star (smash anything) and extra hearts (up to 5).
- **Combo:** keep collecting and punching without a break for ×2 up to ×5 points.
- **Sky doors:** from level 2, a glowing door hides a 12-second bonus stage full of coins.
- **Apple fights:** once per level. From level 3 Apple fires back: hold C to raise the shield, and keep firing behind it. The shield runs on energy (the bar under your hearts): about 3 seconds from full, and once it's empty it stays down until it has refilled a quarter. From level 6 he also fires rockets, high (crouch) or low (jump), with a flashing arrow first; from level 15 they come in pairs. Later he wears armour, fires bursts and lobs bottles. Grab ⚡ capsules to upgrade your gun (see gun tiers below). At 10 km comes the three-phase boss; beat him to win.
- **Stomp Grumbles.** Land on a Grumble from above and it squashes: Pip bounces and it scores like a punch. Touching one any other way still hurts.
- **Brick ledges are solid.** Jump up into one and you bonk your head; run into its front mid-jump and it hurts. Get on top by jumping before you reach it. (Ledges laid over an Apple fight arena are one-way: you can jump up through them.)
- **The power brick.** About once a level, a row of three bricks has a glowing one in the middle. Bonk any brick in that row from below and the glowing one shatters, and a seed falls. (Once it is gone, it leaves a hole in the row.) Grab the seed (it drifts ahead, so chase it with →) to **go big**: Big Pip jumps much higher, clears walls and Grumbles, and stomps Grumbles easily. Their caps slide ahead, knock out other Grumbles and barrels, and float on the next pool as a stepping stone. A hit shrinks Big Pip back instead of costing a life (a fall still costs one).
- **Sky stages fight back.** From level 4, Pip drops back from a sky stage onto Grumbles (stomp them!), and from level 13 there is a pit or spikes after them. Cloud hops get longer and clouds narrower as levels rise; from level 12 some clouds drift.
- **Upgrade your gun in fights.** From level 3, ⚡ capsules float in during Apple fights. Each one raises the gun a tier: Blaster → Rapid → Double → Spread (its high shot pops Apple's bottles) → Power. Every hit that costs a life (or shrinks Big Pip) drops a tier, and each fight (and the boss as a whole) starts at the Blaster. The top tier rises with level: Double up to level 6, Spread up to level 12, Power from 13.
- **It gets hard.** Each of levels 1-5 is harder than the one before. Level 1 has no chains or birds; from level 2 hazards come closer together and in chains (spikes then a pit, a barrel then a wall...), up to four in a row from level 4. From level 8 Apple's fights run longer too, up to 100 hits instead of 50. Reaching Apple's last stand at 10 km takes real skill.

**Score** = metres + points (coins, punches and banknotes times your combo, plus 100 per fight, 50 per armour broken and 5000 for beating the boss).

## High scores

Every run goes on the game-over leaderboard, which has two tabs: **All time** (every saved run, best first) and **This session**. Beat every earlier run and you'll see **New all-time best!** Press **End session & save** to save the session.

The board shows the level each run reached; 👑 marks runs that beat the boss. Runs that started above level 1 show "(from L N)". Older score files keep working: 10- and 12-column files load with start level 1 and pick up the new columns the next time you save. The CSV has 13 columns now; the last is `start_level`.

- **Chrome / Edge on a computer:** pick your Downloads folder once, and scores are added to `pip-runner-highscores.csv`. The browser asks you to confirm on each new visit.
- **Safari, Firefox and phones:** a CSV file is downloaded instead.

All-time scores come from that CSV file and from a copy the browser keeps of every saved run. If Chrome hasn't been given access to the folder on this visit, the All time tab shows **Load all-time scores from your folder**; one click and one "Allow" brings in the file.

If you close the tab before saving, the game offers to save that session next time.

## Run locally

```bash
python3 -m http.server 8771
```
Then open http://localhost:8771. The game uses ES modules, so it needs a web server; opening `index.html` directly won't work.

## Tests

```bash
node tests/run-node.mjs
```
The robot players (`tests/robots.test.js`, `tests/course-robots.test.js`) crouch, hop rockets and bats, and manage shield energy. They prove the difficulty curve while the game stays beatable and hard:

- `tests/course-robots.test.js`: a skilled robot clears levels 1-20 without losing a life on seeds 1-5; a relaxed one runs out of lives within levels 3-7 on at least 7 of seeds 1-10, and never dies in levels 1-2. Both play under the weather and see only up to the fog edge; lightning gives them nothing extra.
- `tests/robots.test.js` (fights): a good robot that takes capsules wins every fight and the boss with Apple never closer than 80 px. One that fires only half the time loses most fights from level 2; one that never takes capsules loses most from level 8.

To see the curves while tuning:

    node tests/tools/tune.mjs course    # lives lost by level
    node tests/tools/tune.mjs fights    # Apple's closest approach and losses by level (weather is off in fights)
    node tests/tools/tune.mjs           # both

Browser tests (art and game): open http://localhost:8771/tests/tests.html.

## Credits

All characters, art and sound are original and generated in code.
