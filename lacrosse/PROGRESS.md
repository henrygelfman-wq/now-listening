# Progress

Everything in the brief is built. This file says how it is checked and what is left.

## Checks
| Check | Command |
|---|---|
| Types | `npm run typecheck` |
| Rules, physics, season, random input | `npm test` |
| League numbers over 112 games | `npm run sim` |
| Whole game by real keys, tutorial, drills, season, gamepad, touch, settings | `node scripts/e2e.mjs <url>` |
| Every keyboard and mouse control | `node scripts/controls.mjs <url>` |
| Pictures of the real page | `node scripts/show.mjs <url>` |

## Not checked
- A real iPhone or any real phone. Touch was tested in an emulated iPhone 13.
- Speed on real graphics hardware. The build machine draws in software.
- A real gamepad. Tests feed the browser's gamepad interface.
- Sound by ear.
