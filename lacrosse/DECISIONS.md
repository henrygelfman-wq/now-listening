# Decisions

Choices made where the brief left room, with the reason. The rule was: pick what is more fun, then what is simpler.

## Rules
- **Ends switch every quarter.** Keeps wind and sun fair, and gives each crowd end some goals.
- **An attackman's penalty sends off a midfielder in the simulation's line-up.** The attack stays whole, which is what teams do in practice by substituting.
- **At most two players per team serve time at once.** A third penalty waits. Five-on-ten is not fun.
- **The 60-second reset only applies when the shot clock is under 60.** It never takes time away.
- **Loose-ball technical fouls give possession, not penalty time.**
- **No calls for** warding, moving picks, goalie interference, or the goalie's four-second count. Each would need the player to learn a rule they cannot see on screen.
- **Offside help is on for human players** (Settings, Game). Your player holds at midfield when crossing would be offside.
- **Restarts happen away from the goal**, so nobody gets a free doorstep shot.
- **Overtime is sudden death** in periods as long as a quarter, with a two-minute minimum.

## Difficulty
- Difficulty changes the opponents. Your own teammates keep one skill level, so a harder game is not also a worse team around you.

## Look
- **Real human bodies.** The players start from the MakeHuman anatomical mesh and its photographic skins. Both are CC0 (public domain), taken from the npm package `ara3d-data`, whose licence file names Data Collection AB, Joel Palmius and Jonas Hauquier as the authors who released them. Everything else, including the kit, helmet, gloves, cleats and sticks, is sculpted by the scripts in `tools/`. Jerseys and shorts are cloth simulations draped over that body.
- **This is the one departure from "all assets in code".** A convincing human face cannot be written by hand, and CC0 is the clearest licence there is. The built files live in `src/assets/`.
- **Silver helmets for every school.** They follow the shape of a modern high-end lacrosse helmet (long vents, swept jaw, separate visor and chin piece). There is no brand name or logo, because the brief asks for fictional marks only. Visor, chin and stripe carry the team colour.
- **Long poles are long.** Close defenders and the long-stick midfielder carry a pole nearly twice the length of an attackman's stick, with a wider head.
- **Every player has their own stick.** Four head shapes by position, eight shaft finishes, dye fades, tape jobs, mesh colours and string patterns, chosen from the player's number and name so they never change.
- Stick heads are a little larger than life so the ball can be read from the broadcast camera.

- **The crowd is pictures of the 3D people.** At kickoff the game photographs the sculpted figures in eight poses and places the pictures in the seats. Thousands of full models would be too slow on a phone.

## Help for human players
- **A receiver runs onto a pass.** While a pass is on its way to you, the stick has less pull, so holding a direction does not carry you off the ball.
- **A pick called too early still counts.** If your defender is standing off, your teammate comes over and waits instead of ignoring you.
- **The shooting lesson gets easier.** The practice goalie drops ten points each time you miss.

## Season
- Eight weeks, then conference tournaments for the top four, then a four-team national bracket.
- Games you do not play are decided by team ratings, scaled to your quarter length so the standings look consistent.

## Phones
- iPhones and iPads start on Medium quality and drop to Low by themselves if they cannot keep up.
- Landscape is recommended. Portrait works.
