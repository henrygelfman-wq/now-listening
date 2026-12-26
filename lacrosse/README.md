# Rivalry Saturday

A 3D college men's lacrosse game that runs in the browser. Twelve fictional schools, six stadiums, full ten-on-ten rules.

## Run it

```
npm install
npm run dev        # http://localhost:5173
npm run build      # one self-contained page in dist/index.html
npm test           # rules, physics, season and random-input tests
npm run typecheck
npm run sim        # 112 computer-against-computer games, with league averages
```

## Modes
Quick Match, Tutorial, Practice (shooting, dodging, faceoffs, clearing and more), Season, and two players on one machine.

## Controls

Every key and button can be changed in Settings, Controls. On-screen prompts follow whatever you last touched.

| | Keyboard and mouse | Gamepad (Xbox names) | Touch |
|---|---|---|---|
| Move | WASD or arrows | Left stick | Drag on the left half |
| Sprint | Shift | Right trigger | Push the stick to its edge |
| Shoot: hold, aim, release | J or left mouse, aim with the mouse | X, aim with the right stick | Hold Shoot and drag |
| Pass | K or right mouse | A | Pass |
| Lob pass | L or middle mouse | Y | Lob |
| Dodge, or body check on defense | Space | B, or flick the right stick to dodge | Dodge, Body |
| Protect the stick, ready stance | E | Left trigger | Protect, Ready |
| Fake | F | D-pad down | |
| Stick lift | F | Y | |
| Call a pick | C | Left bumper | |
| Call a slide | C | D-pad down | Slide |
| Switch player | Q | Left bumper | Switch |
| Change shot style | R | D-pad up | Style |
| Switch hands | X | D-pad left | |
| Pass to a certain teammate | 1 to 6 | | |
| Change camera | V | View | |
| Pause | Esc or P | Start | Pause button |

The Controls screen in the game lists every action, including checks and faceoff moves.

**On an iPhone:** open it in Safari, turn the phone sideways, and use Share, Add to Home Screen for a full-screen view.

## How it is put together
- `src/sim` is the match: rules, physics and AI at 60 steps a second. It is seeded, has no graphics, and runs in Node.
- `src/render` draws it. `src/game` handles input, sound, drills and the season. `src/ui` is the menus.
- `src/config.ts` holds every number worth tuning.
- `tools/` builds the player models offline with Blender's Python module. You only need it to change the models; the results are in `src/assets`.
- Press the backquote key for the debug overlay. `window.__game` has hooks for tests.

To rebuild the models: `pip install bpy pillow scipy scikit-image`, unpack the npm package `ara3d-data` into `tools/cache/ara3d-data/`, then `python tools/build_player.py player staff sticks`.

## Credits
Base body mesh and skin photographs: MakeHuman, CC0. Fonts: Graduate and Barlow Condensed, SIL Open Font License. Rendering: three.js, MIT. Schools, players, crests and stadiums are invented.
