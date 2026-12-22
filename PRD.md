# Racing platformer PRD

Dec 22, 2026 · Mark Fourmanovskis

Build a phone-first 3D browser game where a small car drives, drifts and flies across a broken track in the sky, over the ocean and in space. It ships on GitHub Pages.

**The feeling to hit:** flying through the air at high speed with total control, in a world that looks stunning. When two choices compete, pick the one that serves this. Every jump also has a calculated timing window, so the game is hard on purpose and never unfair.

**How to read this:** Sonnet is the builder and Mark is the owner. “Must” means a requirement. Handling numbers are starting values, chosen by simulation, and Mark tunes them by feel at step 1 of the build order.

## What the reference video shows

The clip is 51 seconds of [HELLTYRES](https://store.steampowered.com/app/5001920/HELLTYRES/) by Moleman Studios, an unreleased Steam game (Moleman Studios, n.d.). It compares an early version with a later one.

| What happens on screen | What we take from it |
| --- | --- |
| Chase camera sits high and well behind, so the next two or three platforms are always visible | Same camera distance: the player must see the landing before the jump |
| Car hops gaps between floating road pieces, often straight out of a drift | Jump and drift are the only two skills |
| Fire at the wheels while drifting, dark tyre marks left behind | Clear drift feedback |
| Arrow strips throw up cubes, then the view widens and blurs at the edges | Boost pads with a strong speed effect |
| Vertical loop, wall-like climbs, tilted camera | Track can go upside down, and the camera follows it |
| Finish line bursts into blocks, then time, best and S-rank slam in one by one | Fast, punchy results screen |
| Large checkerboard road, chunky pixels, thick italic lettering | The old-school feel comes from these shapes |

**Do not copy** the HELLTYRES name, logo, lettering, red-and-white car, green checkerboard with floating mushroom islands, or any track layout. Take the genre, not the game.

## Scope

Working title: **Coyote Drift**. It is named after “coyote time”, the grace period for late jumps. A quick web search found no game with this name, but that is not a trademark check.

| In version 1 | Not in version 1 |
| --- | --- |
| Three levels, all open from the start | Unlock grind or paid content |
| One original car, four paint colours | Car stats or garage |
| Steer, drift, jump, boost, loops, glide flights | Weapons, rivals, multiplayer |
| Best time and S, A, B or C rank, saved on the device | Online leaderboard (needs a server) |
| Ghost of your own best run | Level editor |
| Original music and sound per level | Licensed songs |
| Touch, keyboard and gamepad | Native app-store version |

**Who it is for:** Mark’s friends and people browsing his portfolio, mostly on phones. They must be driving within two taps of opening the link.

## Car handling

The car must feel like an extension of the player’s thumb: instant, exact and the same every time.

| Setting | Starting value | Notes |
| --- | --- | --- |
| Cruise speed | 40 m/s (144 km/h) | Throttle is automatic, so thumbs are free for steering and jumping |
| Boost speed | 60 m/s (216 km/h) for 1.2 s | Then eases back to 40 m/s over 0.8 s |
| Acceleration | 25 m/s² | Back to full speed quickly after a mistake |
| Jump take-off speed | 14 m/s upward | One fixed arc on normal jumps |
| Gravity, Sky and Ocean | 35 m/s² | 0.80 s in the air, 2.8 m high |
| Gravity, Space | 22 m/s² | 1.27 s in the air, 4.5 m high |
| Late-jump grace (“coyote time”) | 60 ms | A press just after the edge still counts |
| Early-press memory (jump buffer) | 80 ms | A press just before landing fires on landing |
| Landing forgiveness | 0.4 m | Clipping the far edge pulls the car up onto the road |
| Drift | Speed dips to 35 m/s, turn rate × 1.6 | Holding it 0.5 s or more gives 46 m/s for 0.5 s on release |
| Respawn | 0.6 s to last checkpoint | The clock keeps running |
| Full restart | Under 0.3 s | No loading, no menu |

### Control rules

- **Instant response:** steering reaches 90% of the thumb’s position within 80 ms. The car visibly reacts on the very next frame.
- **Stops when you stop:** centre the thumb and sideways movement ends within 100 ms. No sliding, no wobble.
- **Full steering in the air:** the same sideways control as on the road. The player chooses exactly where to land, left or right. The jump press alone decides whether the car reaches.
- **Fine near the middle, fast at the edge:** small thumb movements make small corrections; a full slide gives full turn.
- **Clean landings:** in the last 0.15 s before touching down, the car straightens itself to the road. Landing never bounces or spins the car.
- **The car looks alive:** it banks up to 25° into turns in the air, lifts its nose on take-off, dips it before landing and squashes its suspension on touchdown. This is looks only and never changes where the car goes.

### Flight sections

These are the signature moments. A launch ramp throws the car into 2 to 4 seconds of open air, small fins fold out of its sides, and the player flies it through rings to a landing far ahead.

*Diagram: Hold to glide, release to dive onto the landing strip (Flight section, side view)*

Sky flight section. Side view, height drawn at double scale.\
Hold Jump: glide\
Release at 1.5 s: dive\
Never held: 76 m\
Held all the\
way: 189 m\
Landing strip, 130 to 180 m\
Launch ramp

|  | Sky and Ocean | Space |
| --- | --- | --- |
| Speed and lift at launch | 60 m/s forward, 22 m/s up | Same |
| Hold Jump: glide | Gravity drops to 14 m/s² | Gravity drops to 11 m/s² |
| Release: dive | Gravity returns to 35 m/s² | Gravity returns to 22 m/s² |
| Never holding | Falls short at 76 m | Falls short at 120 m |
| Holding the whole way | Overshoots at 189 m | Overshoots at 240 m |
| Landing strip | 130 to 180 m from the ramp, 16 m wide | 170 to 220 m from the ramp, 16 m wide |
| Hold time that lands, one long hold | 0.97 to 2.45 s | 1.0 to 2.55 s |

- Holding again after a release glides again, so the player can shape the whole flight.
- Show a soft glowing marker on the landing strip where the car will touch down. It moves live as the player steers and glides.
- Five rings trace the best line, up to 8 m to each side. Missing one costs nothing. Hitting all five gives an extra boost on landing.
- Sideways speed in flight reaches 18 m/s, so big sweeping moves feel great.
- Distances come from the same simulation as the jump windows. `npm test` must check them too.

**Run-up zone (must have).** Every gap has at least 32 m of straight road before it. Inside that zone, ease the car to exactly 40 m/s (or 60 m/s after a boost pad), and stop steering or drift from slowing it. Taking off 2 m/s slow cuts the hardest window from 110 ms to under 50 ms, so take-off speed must never be luck.

**How to move the car (must have).** Do not use a physics engine. Store the car as distance along the track, sideways offset, height above the road and heading angle. “Down” is always the road’s own surface, which makes loops simple and stops the car from falling off upside down. Run this at a fixed 120 steps per second and smooth the drawing between steps, so a slow phone gets the same jump as a fast one.

## Jump difficulty

How hard a jump is comes down to its **timing window**: how many milliseconds the player has to press Jump and still land. Windows shrink from about 320 ms on the first jump to 110 ms on the last, and no jump may go below 100 ms.

*Diagram: A press anywhere in the 250 ms window lands the jump (Jump timing window, side view)*

Sky, jump 3, at 40 m/s. Side view, height drawn at double scale.\
Earliest press\
Latest press\
Too early: falls short\
Press here: 250 ms\
last 60 ms is past the edge\
24.8 m gap\
Lands here

```latex
W = 1000 \left( T - \frac{G - 0.4}{v} + 0.06 \right), \qquad T = \frac{14 + \sqrt{196 - 2gh}}{g}
```

W is the window in ms, G the gap length in m, v the speed in m/s, g gravity in m/s², and h how much higher the landing is in m (negative if lower).

| Jump | Sky: gap m (rise m) | Window ms | Ocean: gap m (rise m) | Window ms | Space: gap m (rise m) | Window ms |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 22.0 | 320 | 25.2 | 240 | 44.9 | 220 |
| 2 | 23.6 | 280 | 24.8 (+0.4) | 220 | 45.7 | 200 |
| 3 | 24.8 | 250 | 26.8 | 200 | 69.6 boost | 180 |
| 4 | 23.0 (+0.6) | 250 | 26.0 (+0.4) | 190 | 42.2 (+1.5) | 170 |
| 5 | 38.8 boost | 220 | 41.2 boost | 180 | 47.3 | 160 |
| 6 | 26.4 | 210 | 25.5 (+0.8) | 170 | 50.0 (−1.0) | 160 |
| 7 | 28.2 (−0.5) | 200 | 28.0 | 170 | 71.4 boost | 150 |
| 8 | 41.2 boost | 180 | 27.2 (+0.4) | 160 | 48.1 | 140 |
| 9 | – | – | 43.0 boost | 150 | 43.4 (+1.5) | 140 |
| 10 | – | – | 28.0 (+0.4) | 140 | 72.6 boost | 130 |
| 11 | – | – | – | – | 48.9 | 120 |
| 12 | – | – | – | – | 49.3 | 110 |

Windows are rounded to the nearest 10 ms and were checked with a 120-step-per-second simulation. “Boost” means take-off at 60 m/s. For bobbing Ocean platforms, the rise shown is the worst case.

**Estimated chance of clearing every jump in one run, no falls:**

| Player (typical timing error) | Sky | Ocean | Space |
| --- | --- | --- | --- |
| New (60 ms) | 61% | 22% | 6% |
| Average (45 ms) | 89% | 58% | 28% |
| Skilled (30 ms) | Nearly 100% | 95% | 81% |

The timing errors are assumptions, not measured players, and the estimate ignores steering mistakes and flight sections, so real rates will be lower. Checkpoints mean a fall costs seconds, not the run.

**Fairness rules**

- The landing must be visible for at least 1.5 s before take-off.
- In Sky, paint a bright launch strip on the road covering the exact window. In Ocean, show it on the first three jumps only. In Space, show none.
- Never put a turn, obstacle or camera tilt inside the run-up zone.
- Place a checkpoint after every two or three jumps.
- Keep the first 25 m after every landing free of obstacles.
- Offer an **Assist** switch that raises late-jump grace to 140 ms. Assisted times are saved but earn no S-rank.

**Automatic checker (must have).** `npm test` computes W for every gap, compares it with this table within 15 ms, and fails on anything under 100 ms. It then drives each level with a bot that presses at the centre of every window. A level that the bot cannot finish must not ship.

## The three levels

Mark asked for space and ocean. Sky is the assumed third theme because it is closest to the video. Each level adds one new idea.

|  | 1. Sky | 2. Ocean | 3. Space |
| --- | --- | --- | --- |
| Difficulty | Learn it | Hard | Very hard |
| Track length | About 1,500 m | About 1,850 m | About 2,400 m |
| Road width | 12 m | 11 m | 10 m |
| Timed jumps | 8 | 10 | 12 |
| Flight sections | 1, off a cloud ramp near the end | 2, one skims the wave tops, one clears the ship | 3, the last dives through the ring station |
| New idea | The basics: jump, drift, boost, one loop | Platforms that bob on the waves | Low gravity, corkscrew, long floating jumps |
| Road look | Cream and terracotta tile over stone | Wet white and teal deck panels, foam at the edges | Dark glass with thin glowing edge lines |
| Scenery | Sunrise above a sea of clouds, hot-air balloons, wind turbines | Rolling waves, lighthouse, a container ship you drive across, a loop that dips below the surface | Blue planet below, ring station, slow asteroids |
| Light | Low warm sun, long shadows, sunbeams through cloud | Bright sun with a storm on the horizon, sparkle on the water | Hard white sun, black sky, blue glow from the planet |
| Wow moment | Bursting out of a cloud into full sunrise | Spray on the camera as the car skims a wave | The planet filling the screen mid-flight |
| Falling off | Vanish into cloud | Splash and spray | Drift away, silent |

**Bobbing platforms:** move up and down 0.4 m on a repeating 2-second cycle that restarts with each run, so players can learn them.

**Track shape rules:** gaps sit on straight pieces only. A landing may be up to 3 m to the left or right. Curves are wide enough to take flat out with a drift, but not without one. Loops have an 18 m radius and always hold the car.

**Track data:** each level is a short list of pieces such as `straight(60)`, `curve(-70, 60)`, `gap(22.0)`, `boost()`, `flight(130, 180)`, `loop(18)` and `checkpoint()`. Mark can then fix a level by changing one number.

**Ranks:** the bot’s time sets them. S is within 3% of the bot, A within 10%, B within 25%, and C is any finish.

## Look, controls and sound

### Graphics: the quality bar

A paused frame from any level should look good enough to use as a poster. Realism comes from light, materials and air; the old-school feel comes from big checker tiles, bold lettering and simple, clean shapes.

- **Light first.** Each level has one strong sun and a sky that lights everything. Use the sky picture for reflections and soft fill light, filmic colour, and a colour grade per level.
- **Car.** Clear-coat paint that mirrors the sky, tinted glass, glowing brake lights, metal wheel rims, spinning and steering wheels, fold-out fins. At least 8,000 triangles, with rounded edges that catch light.
- **Road.** Real surface texture with small bumps, bevelled edges and visible thickness. Wet panels in Ocean and glass in Space reflect the sky.
- **Air you can feel.** Haze that thickens with distance, soft clouds the car punches through, dust and light specks close to the camera. This gives depth and makes speed visible.
- **Water.** Moving waves with foam, sun sparkle and colour that shifts with depth.
- **Planet.** Thin glowing atmosphere, slow cloud layer, night side with faint light.
- **Shadows.** One crisp shadow under the car, always visible in mid-air, because players judge landings by it. Darken corners and undersides by baking it into the models.
- **Glow.** Only on things that should glow: brake lights, boost pads, rings, fins, sun. Never on the whole picture.
- **Sharpness.** Edge smoothing on. The road, car and next landing stay in focus at all times.
- **Retro switch.** A menu option that draws the game in chunky pixels. Off by default.

**Not acceptable:** plain untextured shapes, flat grey lighting, visible sky seams, flickering edges, scenery popping in, or empty space around the track.

### What makes it feel fast

Speed is mostly an illusion built from these, so all of them are required.

| Cue | On the road | Boost | In flight |
| --- | --- | --- | --- |
| Field of view | 65° | 85° | 95°, easing in over 0.3 s |
| Camera distance behind car | 8 m | 11 m | 12 m, dropping lower to show the depth below |
| Close scenery passing by | Posts or lights every 8 m, so five a second | Same posts, now 7 or 8 a second | Clouds, spray or rocks within 6 m of the path |
| Streaks | None | Wind lines at screen edges | Vapour trails from the fins |
| Edge blur | None | Outer 20% of the screen | Outer 15% |
| Sound | Engine and tyre hum | Engine rises, wind joins | Engine fades, wind roars, music opens up |

### Camera

- About 3.5 m above the car, looking 20 m ahead on the road and at the landing strip in flight.
- The camera follows with a small delay of about 0.12 s, so the player feels the car move first.
- It tilts up to 8° with the car’s banking in flight, and dips 0.15 m on landing. It never shakes before a jump.
- In loops, the camera’s “up” follows the road.
- A reduced-motion setting turns off blur, tilt and view stretch.

### Touch controls

*Diagram: Left thumb steers, right thumb jumps and drifts (Phone layout, landscape)*

Car\
Steer · Thumb down anywhere, · slide left or right\
Jump\
Drift\
Timer · Progress\
Pause\
Next landing in view

- **Left half of the screen:** put a thumb down anywhere and slide left or right to steer. Full lock at 60 px.
- **Right side:** a large Jump button, at least 96 px, with a smaller Drift button above and to its left.
- Jump fires the moment the thumb touches, not when it lifts. In flight sections, hold Jump to glide and release to dive. Steer, drift and jump must all work at once.
- Block page scroll, zoom, text selection and long-press menus during play. Keep buttons clear of the notch and home bar.
- Landscape is best. Portrait must still work with a wider view, because many people will open the link that way.
- Offer left-handed layout and three button sizes.
- **Keyboard:** arrows or A and D to steer, Space to jump, Shift to drift, R to restart, Esc to pause.

### Menus

1. **Title:** the car idling on a track, one Play button.
2. **Level select:** three large cards you swipe or tap. Each shows a live or pre-drawn picture of the level, difficulty, best time and rank.
3. **In game:** timer, small progress bar, pause. Nothing else.
4. **Results:** time, best and rank slam in one after another. Retry is the biggest button, then Next level.

### Music and sound

| Level | Style | Tempo |
| --- | --- | --- |
| Sky | Bright liquid drum and bass, warm pads, quick piano | 172 BPM |
| Ocean | Rolling breakbeat, deep bass, sound goes muffled under water | 140 BPM |
| Space | Dark drum and bass with fast synth patterns, sparse and wide | 174 BPM |

- Music never restarts when the player respawns.
- Boost pads open up a filter so the track gets brighter and louder. In flight, the drums drop out and the melody soars, then the beat slams back in on landing.
- Sounds needed: engine that follows speed, drift screech, jump, landing thump, boost, checkpoint, fall, finish.
- Build a simple version of each track in code first, so the game is never silent. Use the Gemini tracks when those files exist.
- Separate music and effects volume, plus mute.

## Technical plan

Use Three.js with its standard WebGL renderer, and build everything into one `index.html` for GitHub Pages. Pictures and music stay as optional files beside it.

| Part | Choice | Why |
| --- | --- | --- |
| 3D library | `three` pinned to 0.187.0 | 0.188.0 came out on December 21, 2026, one day before this plan |
| Renderer | `WebGLRenderer`, not WebGPU | Safest choice for older phones |
| Build | `vite` with `vite-plugin-singlefile` | Small source files to edit, one file to publish |
| Physics | Custom, as described under Car handling | Exact, repeatable jumps |
| Saving | `localStorage`, wrapped in try/catch | Game still runs if storage is blocked |
| Tracking | None | No cookies, no accounts |

A test build of the renderer, bloom, pixel, sky and water parts came to 575 kB, or 141 kB compressed. The engine will not be the slow part of loading; pictures and music will.

```
coyote-drift/
  src/
    index.html
    main.js          start-up and game loop
    car.js           movement and jump rules
    tuning.js        every handling number, nothing hard-coded elsewhere
    track.js         turns track pieces into road
    levels/          sky.js, ocean.js, space.js
    look/            lighting, materials, effects, camera
    ui/              menus, touch controls
    audio.js
  test/              jump-window checker and bot
  docs/              published by GitHub Pages
    index.html       built single file
    assets/          pictures and music
  README.md
```

### Speed budget

Three quality levels let good phones and laptops look their best without breaking older ones.

| Item | Low | Medium | High |
| --- | --- | --- | --- |
| Aimed at | Older phones | Most phones | New phones and laptops |
| Drawing sharpness (pixel ratio limit) | 1.25 | 1.75 | 2 |
| Triangles on screen | 150,000 | 300,000 | 600,000 |
| Draw calls | 100 | 150 | 250 |
| Car shadow map | 1024 px | 1024 px | 2048 px |
| Glow | Off | Half size | Full |
| Cloud and spray layers | 40 | 120 | 250 |
| Water | Moving waves, sky reflection | Adds foam and sparkle | Adds reflections of nearby objects |

- **Frame rate:** steady 60 per second at every level. Control depends on it, so frame rate always beats extra detail.
- **Choosing a level:** run a 2-second hidden test on first launch. If frames average over 18 ms for 2 seconds during play, drop drawing sharpness first, then one quality level. Let the player choose by hand too.
- **Download size:** 4 MB or less before the first level is playable, without music. 15 MB or less for everything.
- Draw repeated scenery with instancing. Never slow the game clock or change the car to save speed.

These limits are design targets, not measured results.

### Tuning panel

Opening the page with `?debug=1` shows sliders for every number in `tuning.js`, the live timing window of the next gap, and how early or late the last jump was in ms. A Copy button gives Mark the settings to paste back to Sonnet.

## Gemini assets

Start with three **target pictures**, one per level, before any art is built. Sonnet can look at a picture and compare its own screenshots with it, which works far better than the words “make it look good”. They guide the look only and never ship in the game.

Target picture (Sky shown; swap in the road, scenery and light from the level table for the others):

```
In-game screenshot of a high-end stylized-realistic arcade racing game, landscape 16:9. Chase camera low behind a small original two-door sports car in glossy deep blue paint, mid-flight high above a sea of clouds at sunrise, small fins folded out from its sides leaving thin vapour trails. Ahead, a broken floating road of large cream and terracotta checker tiles with thick bevelled stone edges, a glowing ring and a distant landing strip. Hot-air balloons and wind turbines in the haze. Low warm sun, sunbeams, crisp reflections on the paint, strong sense of speed at the screen edges, road and car perfectly sharp. No text, no logos, no interface, no real car brand.
```

Make the remaining files at steps 4 and 6 of the build order, once the game plays well in grey. The game must run with any of them missing. Gemini is useful here for flat pictures and music; build the car and scenery shapes in code or from a free model.

| File in `docs/assets/` | What to ask for | Size to save |
| --- | --- | --- |
| `sky-clouds.webp` | Wide sunrise cloud sea | 4096 × 1024, under 500 kB |
| `ocean-horizon.webp` | Wide ocean horizon with a distant storm | 4096 × 1024, under 500 kB |
| `space-planet.webp` | Planet surface seen from orbit | 2048 × 2048, under 400 kB |
| `road-sky.webp`, `road-ocean.webp`, `road-space.webp` | Flat road surface textures | 1024 × 1024, under 200 kB each |
| `music-sky.mp3`, `music-ocean.mp3`, `music-space.mp3` | One instrumental per level | 60–90 s loop, under 2 MB each |
| `cover.png` | Link preview picture; a real game screenshot is better | 1200 × 630 |

**Prompts to paste**

Sky background:

```
Ultra-wide panoramic photograph above a sea of clouds at sunrise, horizon exactly at mid-height and perfectly level, warm low sun at centre, soft layered cumulus, no land, no birds, no aircraft, no text. Left and right edges must match in colour and cloud height so the image can wrap around.
```

Ocean background:

```
Ultra-wide panoramic photograph of open ocean, horizon exactly at mid-height and perfectly level, clear bright sky on the left and right edges, one distant storm cell at centre, no boats, no land, no text. Left and right edges must match so the image can wrap around.
```

Planet:

```
Realistic view of an invented blue ocean planet, full disc centred on a pure black background, thin bright atmosphere line, swirling white clouds, no recognizable continents, no stars, no text.
```

Road texture (change the material for each level):

```
Seamless tileable texture, straight top-down view, evenly lit with no shadows, fine-grained terracotta stone tile with light wear, no perspective, no border, no text.
```

Music (change the style and tempo for each level):

```
Instrumental liquid drum and bass at 172 BPM, bright warm pads, quick piano phrases, deep rolling bass, steady energy with no intro build and no fade-out, suitable for looping in a retro racing game. No vocals.
```

**Sonnet must clean these up:** blend the left and right edges of panoramas, fix texture seams, cut music to whole bars, set exact loop points, and compress every file.

**Car model fallback:** if the code-built car looks too blocky, start from Kenney’s Car Kit, which is released under CC0 (Kenney, n.d.), and add the glossy paint and reflections on top.

## Build order

Sonnet stops after every step, gives Mark a build to try on his phone, and waits for a yes. Feel comes before looks.

1. **Feel test, all grey.** One track with five gaps and one flight section, plus touch controls, camera, field-of-view changes, wind lines, passing posts and the tuning panel. *Done when Mark says it feels like flying, and that the car goes exactly where he wants, on his phone.*
2. **Tracks and checker.** Track pieces, loop, boost pads, flights, checkpoints, all three levels in grey, `npm test` passing.
3. **Difficulty pass.** Mark and two friends play all three. Adjust gap lengths, not gravity or jump strength.
4. **Beauty test.** Finish just 300 m of Sky plus its flight section to final quality, with the finished car. Sonnet puts its screenshots beside the target picture, lists the five biggest differences, fixes them and repeats at least three times. *Done when Mark would post a screenshot of it.*
5. **Rest of Sky, then menus and saves.** Title, level select, results, settings, ghost.
6. **Ocean and Space** to the same bar, using the same screenshot comparison.
7. **Phone pass.** Quality levels, loading, notches, portrait, sound on and off.
8. **Publish.** README, link preview picture, GitHub Pages.

### Pass or fail checks

- [ ] From link to driving takes two taps.
- [ ] The bot finishes all three levels and every gap is within 15 ms of the table.
- [ ] The same recorded inputs give the same finish time at 30, 60 and 120 frames per second.
- [ ] Steering, drifting and jumping all work at the same time on a real phone, and the car reacts on the frame after a touch.
- [ ] Retry puts the player back in control in under 0.3 s.
- [ ] Ten minutes of play on Mark’s phone stays at 60 frames per second without a visible slowdown.
- [ ] The game runs with the `assets` folder deleted, and with storage blocked.
- [ ] Sound starts after the first tap on iPhone and Android, and pauses when the app is in the background.
- [ ] No console errors, and nothing in the game copies HELLTYRES.

* [ ] In a flight section, a player can hit all five rings on purpose after ten tries.
* [ ] Three people who have not seen the game are asked what it feels like. At least two mention speed or flying without a hint.
* [ ] One screenshot from each level holds up beside its target picture.

### README must include

- Play link, one short clip or screenshot, controls, and how the timing windows work.
- Credits: inspired by HELLTYRES by Moleman Studios, code written with Claude, pictures and music made with Gemini, and any CC0 models used.
- Mark’s other apps: [Design Modularity Slider](https://markfourman.github.io/design-modularity-slider/), [Cargo Voyage](https://markfourman.github.io/cargo-voyage/), [Canada FTA Map](https://markfourman.github.io/canada-fta-map/).

## Limitations

The two biggest risks are feel and phone power. Sonnet cannot sense whether flying feels good, and the best-looking effects are the ones that slow phones down. Steps 1 and 4 of the build order test both early.

| Limitation | What it means | Plan |
| --- | --- | --- |
| Sonnet cannot feel the controls | The first version will probably feel floaty or twitchy | Tuning panel, and several rounds at step 1 |
| Sonnet’s first art pass usually looks plain | Code-built shapes come out flat, grey and empty without a clear target | Target pictures, and at least three rounds of screenshot comparison at step 4 |
| Strong speed effects can cause motion sickness | A 95° view, tilt and edge blur will bother some players | Reduced-motion setting, on by default if the phone asks for it |
| “Really realistic” and “old school” pull apart | Full realism looks like a modern racer and loses the charm | Realistic light on simple shapes, plus the Retro switch |
| The original had far more time | The clip’s file name says 7 months of work | Three short levels, one finished to a high bar before the others |
| Phones heat up and slow down | Clouds, water, reflections and glow cost the most, and lost frames ruin the control | Three quality levels, with frame rate always winning over detail |
| iPhone has no full screen for games in the browser | WebKit’s request to add it is still open (WebKit Bugzilla, 2020) | Design around the browser bar; suggest Add to Home Screen |
| iPhone browsers have no vibration | Safari on iOS is listed as unsupported (Can I Use, n.d.) | Use sound and screen effects; vibrate on Android only |
| Browsers block sound until a tap | Audio must be resumed after the player acts (Greenaway & Choi, 2018) | Start audio on the Play button |
| Gemini pictures are flat | Panoramas may show a seam, textures may not tile, and nothing arrives as a 3D model | Clean-up steps; shapes built in code |
| Gemini output is watermarked | Pictures and music carry an invisible SynthID mark (Google, n.d.-a, n.d.-b) | Say in the README that AI made them |
| AI music can sound generic and loop badly | Tracks run up to 3 minutes and are not made as loops | Generate several, keep the best, cut to whole bars |
| GitHub Pages only serves files | No shared leaderboard without another service | Local best times and ghost |
| GitHub Pages has traffic limits | 1 GB per site and a soft 100 GB per month (GitHub, n.d.), or about 6,600 full downloads at 15 MB | Keep files small |
| Too close to HELLTYRES | Copying its look or levels could bring a complaint and would hurt a portfolio piece | Original name, car, art and tracks, with credit given |
| Long chats drift | Sonnet may quietly change numbers or rewrite working code | One step per chat, small files, this plan kept in the repo |

## Sources

All retrieved December 22, 2026. Jump windows, success rates and the build size are our own calculations.

- Can I Use. (n.d.). *Navigator API: vibrate*. [Page](https://caniuse.com/mdn-api_navigator_vibrate) · [Archive](https://web.archive.org/web/20260515072109/https://caniuse.com/mdn-api_navigator_vibrate)
- GitHub. (n.d.). *GitHub Pages limits*. GitHub Docs. [Page](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) · [Archive](https://web.archive.org/web/20261216061637/https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)
- Google. (n.d.-a). *Nano Banana image generation*. Google AI for Developers. [Page](https://ai.google.dev/gemini-api/docs/image-generation) · [Archive](https://web.archive.org/web/20261031163411/https://ai.google.dev/gemini-api/docs/image-generation)
- Google. (n.d.-b). *Music generation*. Gemini. [Page](https://gemini.google/overview/music-generation/) · [Archive](https://web.archive.org/web/20261215174511/https://gemini.google/overview/music-generation/)
- Greenaway, T., & Choi, H. (2018). *Web Audio, autoplay policy and games*. Chrome for Developers. [Page](https://developer.chrome.com/blog/web-audio-autoplay) · [Archive](https://web.archive.org/web/20261208130241/https://developer.chrome.com/blog/web-audio-autoplay)
- Kenney. (n.d.). *Car Kit*. [Page](https://kenney.nl/assets/car-kit) · [Archive](https://web.archive.org/web/20261208180755/https://kenney.nl/assets/car-kit)
- Moleman Studios. (n.d.). *HELLTYRES*. Steam. [Page](https://store.steampowered.com/app/5001920/HELLTYRES/) · [Archive](https://web.archive.org/web/20261221202306/https://store.steampowered.com/app/5001920/HELLTYRES/)
- three.js authors. (2026). *three* (Version 0.187.0) \[Computer software\]. npm. [Page](https://www.npmjs.com/package/three)
- WebKit Bugzilla. (2020). *Bug 206854: Add Fullscreen API to iOS*. [Page](https://bugs.webkit.org/show_bug.cgi?id=206854) · [Archive](https://web.archive.org/web/20260312045723/https://bugs.webkit.org/show_bug.cgi?id=206854)
