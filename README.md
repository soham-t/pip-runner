# Pip Runner

Apple has stolen the briefcase full of cash, and Pip is giving chase. Run, jump, punch and shoot your way through an endless world.

**Play:** https://<username>.github.io/pip-runner/

## How to play

| Action | Keyboard | Phone / tablet |
|---|---|---|
| Move forward / back | → / ← or D / A | ▶ / ◀ buttons |
| Jump (hold for higher) | Space, ↑ or W | Jump button |
| Punch (Fire during Apple fights) | X or J | Punch / Fire button |
| Pause | P or Esc | ❚❚ |
| Mute | M | — |

- **Move** forward to reach coins sooner (riskier), or drop back for more time to react. The world keeps scrolling either way.
- **Jump** over spikes, gaps and rolling barrels.
- **Punch** through cracked walls and spiky Grumbles. They're too tall to jump.
- **Coins:** collect them along the ground, in arcs over gaps, and on floating platforms.
- **Apple fights:** Apple comes back every so often. Obstacles stop and Pip draws a blaster. Every hit takes a chunk off Apple's life bar at the top and pushes him back. Empty the bar and he flies off. If he reaches you with the poison bottle, it's game over.

**Score** = metres + 10 per coin + 25 per punch + 5 per banknote + 100 per Apple fight survived.

## High scores

Every run goes on the game-over leaderboard, which has two tabs: **All time** (every saved run, best first) and **This session**. Beat every earlier run and you'll see **New all-time best!** Press **End session & save** to save the session.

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

## Credits

All characters, art and sound are original and generated in code.
