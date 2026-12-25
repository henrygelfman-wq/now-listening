# MISSION
Build "Rivalry Saturday", a 3D college men's lacrosse game that runs in the browser.
Work autonomously from start to finish. Don't ask me questions or wait for approval.
When something is unclear, pick the option that makes the game more fun, note it in
lacrosse/DECISIONS.md, and move on.

The bar: a stranger opens the link, is playing within 30 seconds, understands it
within 2 minutes, and wants a rematch. Depth on the field beats a long feature list.
Ten things that feel superb are better than forty that merely exist.

# GROUND RULES
- Put everything in `lacrosse/`. Don't touch the existing "Now Listening" zip files.
- Work on this session's assigned branch. Commit and push after every working
  milestone, since the container is temporary. Don't open a PR or touch main.
- Stack: TypeScript, Vite, Three.js. Write the gameplay physics yourself; only add
  a library if it clearly earns its place.
- Make all assets in code: models, textures, animation, crowd, sound. No paid
  services or generation credits, no downloads with unclear licenses.
- Use fictional schools, mascots, logos and players only.
- The repo is public: no secrets or personal information in it.
- Keep lacrosse/PROGRESS.md current (done, next, known bugs) and save this prompt as
  lacrosse/BRIEF.md. If your context is ever summarized, reread both first.

# ARCHITECTURE
- Keep the simulation separate from rendering. It runs at a fixed 60 Hz, uses a
  seeded random generator, and can run with no graphics. Rendering interpolates.
- Humans and AI control players through the same input interface. AI gets no hidden
  speed or accuracy boosts; difficulty changes reaction time, decisions and error.
- Put all tuning values in one config file.
- Add a debug overlay (AI state, assignments, passing lanes, ball state) and
  `window.__game` hooks so automated tests can set up situations and send input.

# THE SPORT
Real NCAA men's field lacrosse, simplified only where realism hurts fun:
- 10 a side: 3 attack, 3 midfield, 3 defense, 1 goalie. Long poles on defense, plus
  a long-stick midfielder and a faceoff specialist who substitute in.
- Field 110 x 60 yards, goals 80 yards apart with playable space behind them, 6x6 ft
  goals, 9 ft radius crease, midline, restraining lines, wing lines, sub box.
- Faceoffs with wing players, after goals and at the start of quarters.
- 80 second shot clock, with a 60 second reset when the offense recovers a shot
  that hit the goalie or pipe. 20 seconds to clear past midfield.
- Offside, crease violations, and the backed-up-shot rule: when a shot goes out of
  bounds, the player nearest to where it went out gets possession for their team.
- Penalties: 30 second technicals (push, hold, offside) and 1 minute personals
  (slash, trip, illegal body check), with real man-up and man-down play.
- Four quarters, adjustable length (default 3 minutes), sudden-victory overtime.
- Check any rule you're unsure of. List deliberate simplifications in DECISIONS.md.

# CONTROLS
Keyboard and mouse, plus gamepad, fully remappable, with prompts that match the
device in use. Also simple touch controls, so it is playable on a phone.
- Offense: move, sprint (stamina), cradle/protect, dodges (split, roll, face, bull),
  pass to the player you aim at, icon passing, lob, quick-stick, fake, call for a
  pick, switch hands.
- Shooting: hold to charge, aim within the goal; overhand, sidearm, underhand and
  bounce shots; time-and-room, on-the-run and diving shots. Accuracy depends on
  feet, angle, pressure, stamina, charge and which hand is used.
- Defense: switch player, contain/breakdown stance, poke, slap and body checks,
  lift, call for a slide, intercept, scoop ground balls, box out.
- Goalie: AI by default with optional manual saves; outlet passes after a save.
- Faceoff: a quick timing contest with clamp, rake and jump counters. Not a button
  masher.
- Input buffering, forgiving catch windows, and response within 100 ms.

# BALL AND CONTACT
The ball is a real object in flight: gravity, drag, bounce, pipes, net, sticks and
bodies. It is carried in the stick head, can be knocked loose, and rolls in the grass
for ground-ball scrums. Passes can be tipped, dropped or picked off. Checks depend on
timing, angle, momentum and ratings, and bad ones draw flags. The ball must always
be easy to see: trail, ground shadow, edge-of-screen marker.

# AI, THE HEART OF THE GAME
- Team level: settled offense (2-3-1, 1-4-1, 2-2-2), fast break, riding, clearing,
  man-up, man-down, late-clock and protecting-a-lead behavior.
- Offense: spacing, off-ball cuts, picks and rolls, dodging from X and up top,
  drawing a slide and moving the ball to the open player, backing up shots.
- Defense: on-ball approach angles, adjacent and crease slides, recovery, two-slide,
  zone as an alternative, correct matchups, knowing where the ball is.
- Goalies: position on the arc, react to the release with human delay, get beaten by
  good placement and quick ball movement, sometimes make a huge save.
- Players have ratings and tendencies you can notice while playing.
- Four difficulties. No crowding the ball, freezing, jitter, or easy exploit shots.

# PRESENTATION
- Stylized, cohesive look with strong silhouettes, not failed photorealism.
  Players have helmets, gloves, pads, numbered jerseys and sticks with visible mesh.
- Smooth blended procedural animation: run, strafe, cradle, dodge, pass, catch,
  shoot, scoop, check, stumble, fall, save, celebrate. Feet should not slide.
- Six venues that look and feel different: classic campus stadium, wooded
  small-college field, coastal field at sunset, night game under lights, snowy
  early-season game, and a huge championship stadium. Each has its own layout,
  lighting, weather and crowd size. Weather mildly affects footing and bounce.
- Living sidelines: animated crowd, benches, coaches, referees who signal calls.
- Broadcast camera by default, plus a behind-the-player option. The camera must
  never lose the ball or hide the play.
- Goal moments: net ripple, shake, brief slow motion, crowd eruption, skippable
  replay, celebration.
- Synthesized sound: stick clacks, pipe pings, whistles, hits, crowd that reacts to
  the game, stadium horn, original menu music. Separate volume sliders.
- Clean broadcast-style scoreboard with score, clocks, penalties and stamina.

# MODES
1. Quick Match: teams, venue, difficulty, weather, quarter length.
2. Interactive tutorial that teaches by doing, with each step skippable.
3. Practice: shooting, dodging, faceoffs, free play.
4. Season: schedule, standings, conference tournament, national championship,
   simulated results for other games, player stats, awards, local saves.
5. Local two-player with gamepads, versus or co-op.
Twelve fictional teams with their own colors, mascot, roster, ratings and play style.
Also: pause menu, box score, settings, colorblind-safe kits, reduced motion.

# BUILD ORDER
Each stage must be playable before the next begins.
1. Field, one player, ball, pass, catch, shoot. Stay here until movement and
   shooting are fun on their own.
2. Goalie, defenders, checks, ground balls, 3v3.
3. Full 10v10 with rules, faceoffs, penalties, clocks and full AI.
4. Animation, players, camera, sound, goal moments.
5. Venues, teams, menus, tutorial, practice.
6. Season mode and two-player.
7. At least three full polish passes, as described below.
If time runs short, cut from the bottom of MODES. Never cut feel, AI or stability.

# PROVE IT WORKS
Don't assume. After each stage:
- Run type checks and tests for rules, clocks, ball physics and possession.
- Simulate 100+ AI vs AI games without graphics. No crashes, stuck states or NaNs.
  Scaled to a full 60 minutes, aim for 9-15 goals a team, 25-35% shooting, 45-58%
  saves, and better teams usually but not always winning. Tune until it holds.
- Play it in the real browser with Playwright using actual key presses: finish a
  match from the menu through the final box score, and exercise every control.
- Take screenshots of every venue, menu and key animation, plus frame sequences for
  motion. Look at them critically, list what looks amateur, and fix it.
- Performance: aim for 60 fps on an ordinary laptop. This container has no real GPU,
  so track draw calls, triangles, memory and simulation time, and add quality
  settings. Don't claim a frame rate you couldn't measure.

Polish pass: play as a harsh reviewer, write down the 10 weakest things in the whole
game, fix them, recheck, repeat. Ask each time: is it fun, readable, responsive?
Does it look like one coherent game? Would I notice this was unfinished?

# DONE MEANS
- A production build with no console errors, all tests passing, no placeholder
  art, dead buttons or "coming soon" screens.
- Every mode listed works start to finish, or is removed from the menu and reported.
- lacrosse/README.md explains how to run and play it.
- Everything is committed and pushed, and the game is bundled into a single page
  and published as a private Claude artifact so I can play from a link. Test the
  bundled version itself.
- Then send me a short report: the link, controls, what's in it, what you verified
  and how, and an honest list of what is weak, missing or untested.

Don't stop at a plan, a prototype or the first version that runs. If you get stuck,
try another approach, log it, and keep going. Start now.
