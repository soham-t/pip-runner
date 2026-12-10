# Pip Runner

Apple has stolen the briefcase full of cash, and Pip is giving chase. Run, jump, punch and shoot your way through 20 levels and 10 worlds, then beat Apple in a boss fight to get it back.

**Play:** https://soham-t.github.io/pip-runner/

## How to play

| Action | Keyboard | Phone / tablet |
|---|---|---|
| Move forward / back | → / ← or D / A | ▶ / ◀ buttons |
| Jump (hold for higher) | Space, ↑ or W | Jump button |
| Punch (Fire during Apple fights) | X or J | Punch / Fire button |
| Shield (Apple fights, level 5+) | Hold C | Shield button |
| Pause | P or Esc | ❚❚ |
| Mute | M | — |

- **Move** forward to reach coins sooner (riskier), or drop back for more time to react. The world keeps scrolling either way.
- **Jump** over spikes, gaps and rolling barrels.
- **Punch** through cracked walls and spiky Grumbles. They're too tall to jump (but you can stomp them from above).
- **Coins:** collect them along the ground, in arcs over gaps, and on floating platforms.
- **Levels:** every 500 m is a new level (20 in all), a little faster each time. The world changes every two levels: meadow, sunset hills, night town, misty forest, desert canyon, snow peaks, river delta, seaside docks, volcano and Apple's fortress. Expect steps and ledges, and from level 13 water and lava to hop across on logs, piers and stones.
- **Power-ups:** magnet, double coins, star (smash anything) and extra hearts (up to 5).
- **Combo:** keep collecting and punching without a break for ×2 up to ×5 points.
- **Sky doors:** from level 2, a glowing door hides a 12-second bonus stage full of coins.
- **Apple fights:** once per level. From level 5 Apple fires back (hold C to shield; you can't fire while shielding), later he wears armour, fires bursts and lobs bottles. Grab ⚡ capsules to upgrade your gun (see gun tiers below). At 10 km comes the three-phase boss; beat him to win.
- **Stomp Grumbles.** Land on a Grumble from above and it squashes: Pip bounces and it scores like a punch. Touching one any other way still hurts.
- **Sky stages fight back.** From level 4, Pip drops back from a sky stage onto Grumbles (stomp them!), and from level 13 there is a pit or spikes after them. Cloud hops get longer and clouds narrower as levels rise; from level 12 some clouds drift.
- **Upgrade your gun in fights.** From level 3, ⚡ capsules float in during Apple fights. Each one raises the gun a tier: Blaster → Rapid → Double → Spread (its high shot pops Apple's bottles) → Power. Every hit that costs a life drops a tier, and each fight (and the boss as a whole) starts at the Blaster. The top tier rises with level: Double up to level 6, Spread up to level 12, Power from 13.
- **It gets hard.** Levels 1-3 are gentle; from level 4 hazards come closer together and in chains (spikes then a pit, a barrel then a wall...). From level 8 Apple's fights run longer too, up to 100 hits instead of 50. Reaching Apple's last stand at 10 km takes real skill.

**Score** = metres + points (coins, punches and banknotes times your combo, plus 100 per fight, 50 per armour broken and 5000 for beating the boss).

## High scores

Every run goes on the game-over leaderboard, which has two tabs: **All time** (every saved run, best first) and **This session**. Beat every earlier run and you'll see **New all-time best!** Press **End session & save** to save the session.

The board shows the level each run reached; 👑 marks runs that beat the boss. Older score files keep working and pick up the two new columns (level, champion) the next time you save.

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
Browser tests (art and game): open http://localhost:8771/tests/tests.html.

Robot players prove the difficulty curve: `tests/course-robots.test.js` (a skilled robot clears every level, a relaxed one runs out of lives in levels 6-10) and `tests/robots.test.js` (fights). To see the curves while tuning:

    node tests/tools/tune.mjs course
    node tests/tools/tune.mjs fights

## Credits

All characters, art and sound are original and generated in code.
