# Coyote Drift

A 3D racing platformer for phones: short, brutal Hardcore obstacle courses, plus fast tracks to drive, drift, jump and glide along in the sky, over the ocean and in space.

**Play:** https://markfourman.github.io/coyote-drift/

![Coyote Drift](docs/assets/cover.png)

## Controls

| Action | Phone | Keyboard |
|---|---|---|
| Steer | Slide a thumb left or right on one side | Arrows or A / D |
| Jump | Touch anywhere on the other side | Space |
| Glide (in a flight) | Hold Jump. Let go to dive | Hold Space |
| Drift (Relax, Turbo, Endless) | Hold the Drift button in a tight bend | Shift |
| Brake (Hardcore) | Hold the Brake button. It works in the air too | Shift, S or down arrow |
| Restart / pause | Retry button (Hardcore) or Pause button | R / Esc |
| Camera zoom | Slider on the pause screen or in Settings | - zooms out, = zooms in |

Play in landscape if you can. Gamepads work too.

## Rides

Pick one from **Garage** on the title screen, or **Ride** on the track screen. It is used in every mode, and they all drive the same, so best times stay fair.

- **Drift Coupe** (choose its paint in Settings)
- **Sport Sedan:** powder blue, black wing, red trim
- **Trail Pickup:** white crew cab on chunky black wheels
- **City SUV:** slate grey with black wheels
- **Kick Scooter:** matte black with an orange cable

## Hardcore

Seven short courses where you steer freely and every fall starts you over, instantly. They are drawn in a chunky low-poly style.

- **Tap Jump** for a short hop, **hold it** for a long one.
- Yellow and black stripes mark where to take off.
- Jump at an orange wall to ride it, then press Jump again to kick off.
- The car accelerates by itself. Brake before tight corners and moving hazards.
- When you finish, every try you made replays at once.

| Course | Difficulty | S-rank under |
|---|---|---|
| First Cut | Hard | 12.50 s |
| Switchback | Harder | 10.50 s |
| Crumble Run | Harder | 11.63 s |
| Meat Grinder | Brutal | 11.13 s |
| Wall Street | Brutal | 12.50 s |
| Lift Off | Savage | 13.50 s |
| Hell's Kitchen | Nightmare | 16.38 s |

The tests include a solver that finds a route through every course, so none of them is impossible.

## Track modes

Pick **Relax**, **Turbo** or **Endless** above the track cards. Each has Sky, Ocean and Space. A painted strip and a READY / JUMP! prompt show when to press, and in flights it says when to hold or let go. You can turn these off with **Jump prompts** in Settings.

**Relax**

| Track | Length | Jumps | Flights | Timing window |
|---|---|---|---|---|
| Sky | 1.7 km | 8 | 1 | 320 down to 180 ms |
| Ocean | 2.3 km | 10 | 2 | 240 down to 140 ms |
| Space | 3.1 km | 12 | 3 | 220 down to 110 ms |

**Turbo** (twice the speed)

| Track | Length | Jumps | Flights | Timing window |
|---|---|---|---|---|
| Sky | 3.8 km | 10 | 1 | 240 down to 180 ms |
| Ocean | 4.8 km | 12 | 2 | 210 down to 160 ms |
| Space | 6.7 km | 14 | 3 | 190 down to 140 ms |

**Endless** has no finish and no timer. The road is laid as you go from hand-made stretches in a random order, jumps give you at least 300 ms, a fall only costs a couple of seconds, and your longest distance is saved.

The timing window is how long you have to press Jump and still make it. The tests check it for every jump.

**Assist** (in Settings) gives more grace after the edge, and slightly kinder hazards in Hardcore. Assisted runs keep their own best times and cannot earn an S rank.

## Run it yourself

```bash
npm install
npm run dev      # play locally
npm test         # checks every jump, flight, track and course can be completed
npm run build    # writes the game to docs/index.html
```

## Put it on GitHub Pages

1. Make a repository called `coyote-drift` and upload these files.
2. Open **Settings → Pages**.
3. Under **Build and deployment**, pick **Deploy from a branch**, then branch `main` and folder `/docs`.

## Tuning

Add `?debug=1` to the address to get sliders for every handling number, the next jump's window, and how early or late your last press was.

## Pictures and music

Everything you see and hear is made by code. To swap in your own pictures or music, see [docs/assets/README.txt](docs/assets/README.txt).

## Credits

- Inspired by HELLTYRES by Moleman Studios. This is an original game with its own code, art, tracks and music.
- Designed and built with Claude.
- [three.js](https://threejs.org) (MIT licence).

## More of my work

- [Integrated vs. Modular Slider](https://markfourman.github.io/design-modularity-slider/)
- [Cargo Voyage](https://markfourman.github.io/cargo-voyage/)
- [Canada's Free Trade Map](https://markfourman.github.io/canada-fta-map/)
