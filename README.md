# arundanielk.com

A small Boston-inspired city in 3D pixel art that you explore by car and on foot, with everything about me placed around it. Built with Three.js, TypeScript and Vite, hosted on Firebase.

The professional portfolio lives at [arundanielk.dev](https://arundanielk.dev). The plan, design decisions and progress are in [PLAN.md](PLAN.md).

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
```

To try it on other computers or phones on the same network, run it with `npm run dev:lan` (or `npm run preview:lan` for the built site). Vite prints a `Network:` address such as `http://10.0.0.52:5173/` to open on the other device. Only do this on a network you trust: anyone on it can load the dev server.

```bash
npm run typecheck  # TypeScript only
npm run build      # type-check, then build to dist/
npm run preview    # serve the built dist/
```

## Deploy

```bash
npm run build
firebase deploy --only hosting
```

Firebase serves `dist/`. Hashed files in `dist/assets/` are cached for a year; the HTML is always rechecked.

## Code

```
src/
  main.ts       start-up and the frame loop
  cities/       cities as data: Boston's street grid, the map of what fills each square, and
                where the billboards, ads and signs go
  content/      everything about me shown in the city (billboards, ads, signs, info cards)
  core/         keyboard controls, and the sky clock (real Boston time, or a chosen hour in the lab)
  entities/     you on foot (Walker), the car you drive, the Player that switches between them,
                and the lab's autopilot
  render/       pixel renderer, isometric camera, toon shading, look presets and palette,
                daylight, window lights, skid marks, the pool of real shadow-casting lights,
                instancing (many copies of a model in a few draws) and see-through buildings
  world/        the city plan (which streets exist, blocks, parks) and the builder that makes it
                3D, collisions on the ground (circles and boxes, raised sidewalks, on a grid),
                and the sun's real position over Boston
  gen/          everything built in code: textures, the pixel font, buildings, props, the car,
                the character
  ui/           HUD: the sky dial, the Settings menu (graphics, controls), the "[E] ..." prompt,
                the controls hint and the info card you read at a sign
  lab/          the small test block (open with ?block) and the developer sliders
```

Add `?lab` to the URL (for example http://localhost:5173/?lab) to open the developer sliders: every look setting, plus a time machine (pick the day and hour, or fast-forward) to check the lighting at any time of day, a lights-and-speed panel (real light count, an autopilot that drives laps, lit windows, shadow redraws, and a frame-time test), and a car-handling panel (top speed, acceleration, brakes, steering, grip and the handbrake's grip, spin and slowing, with live speed and slide-angle readouts, a "Copy handling" button and a reset). Lab tuning is saved in your browser and only affects `?lab`; to make it the real setting, copy the numbers into `COUPE` in `src/entities/car.ts`. In the lab, `retroCity` in the browser console gives you the player, the level, the clock, the lights, the camera, the renderer, `frame(dt)` to step the game by hand and `applyLook(settings)`. Add `?block` to play in the small test block instead of the city.

Static files that are copied into the build as-is (favicon, icons) live in `static/`. The old `public/` folder only holds a gitignored font pack from the previous site; Vite is pointed away from it on purpose so it never gets deployed.
