# arundanielk.com: Retro City

A small Boston-inspired city in 3D pixel art that visitors explore by car and on foot. Everything about me is part of the city: projects on billboards, skills on bus-stop ads, fun facts around the playground, and my work and school inside real 3D rooms.

arundanielk.com is the fun, interactive site; [arundanielk.dev](https://arundanielk.dev) stays the professional one, and the city always links to it.

## Decisions so far

| Area | Decision |
|---|---|
| Look | **3D pixel art**: a real 3D scene rendered at low resolution and scaled up with hard edges, with stepped (toon) lighting, dark outlines and a limited palette. Pixel size is adjustable (around 2-3 screen pixels per pixel), so it reads as pixel art without being blocky. |
| Camera | **Isometric follow**: fixed angled orthographic view that follows the player, snapped to whole pixels so edges don't shimmer. |
| Player | **One character and one vehicle** to start. You drive between areas, hop out to walk into buildings, parks and bus stops, and hop back in. Built so outfits, colours and other vehicles can be added later. |
| City | **One Boston-inspired city** with four areas: Northeastern campus, Charles River and Esplanade, Boston Common, and the Back Bay skyline. Cities are defined as data, so more (for example Chennai) can be added later. |
| Buildings | **Real 3D rooms** you can walk around inside, with details on walls, screens and desks. |
| Models | **Built in code**: simple shapes plus generated pixel textures. No downloaded assets, everything original. |
| First-version extras | Day/night cycle, chiptune music and sound effects (with mute), and traffic and pedestrians. |
| Graphics setting | The four looks from the style lab are a **Graphics** option in the in-game Settings menu: Crisp, Balanced (default), Chunky (lightest to run) and Smooth 3D. The choice is remembered. The full slider lab is still there for development at `?lab`. |
| Time of day | **Boston's real sun.** The sun's direction and height come from the actual time in Boston, so shadows move through the day and change with the seasons. The light's colour and strength, the fill light and the sky blend with the sun's height: white at midday, gold then orange at sunset, purple twilight, blue moonlight at night. Lamps and headlights light up after sunset. Every window glows on its own schedule: they all come on one by one as it gets dark, start going out at 21:00, are down to 9 per area (a square about one screen across) by midnight, then go out one at a time until the last one at 4:00. Which windows stay up late is reshuffled every night. |
| Real lights | Streetlights and the car's lamps light their surroundings and cast shadows. The car has one light per lamp: two headlight pools in front, two short red taillight pools behind. Lit windows only glow for now; their light spill onto the street is built but switched off (`WINDOWS_LIGHT_STREET` in `render/windowLights.ts`), to come back to later. Real lights are costly, so a fixed pool of shadow-casting spot lights goes to the strongest sources near the middle of the screen, fading as they swap. The car's four lamps always get theirs first, so a pair never loses one half. Shadows are drawn once and only redrawn when a light moves or something moving (the car) is near it. The car's lamps are only on while someone's in it, and the taillights brighten when braking. Pool size per graphics setting: 6 (Chunky: 4, just the car), at most 10 (a GPU texture limit). A small dial (top left) shows Boston time and the sun's path today. |
| Devices | Desktop (keyboard) and mobile (on-screen joystick and buttons), plus a "skip to arundanielk.dev" link and a plain-text version for browsers without WebGL. |
| Controls | **On foot:** WASD or arrows walk relative to the screen (W is up the screen), Shift runs, E gets in the car when you're next to it. **Driving:** W accelerates, S brakes then reverses, A/D steer (relative to the car), Space is the handbrake (turn while holding it to drift), E gets out (at speed it brakes to a stop first). R reads signs, on foot or from the car. A "[E] Get in" prompt floats over the car, a key hint along the bottom fades once you've got the hang of each mode, and the Settings menu lists the controls. Touch controls come in step 10. |
| Code | Three.js with Vite and TypeScript, in this repo. The old site here is already archived as v3.3 on old.arundanielk.com. |
| Hosting | Firebase Hosting (existing project in `.firebaserc`), serving the Vite build. |

## Where the details about me go (first draft, easy to change)

| Place in the city | What's there |
|---|---|
| **Back Bay towers** | Big billboards for projects: King's Garden Church, Kambaz + Pazza, Photo Drop, RisenLN, and a skills board. |
| **Bus stops** (along the streets) | Small "ads": skills and tools, a "Hiring? Full-time from Summer 2027" ad, GitHub and LinkedIn. |
| **Northeastern campus** | A 3D room (classroom or lab): MS in Computer and Informational Science, coursework, GPA; a framed photo nod to SVCE. |
| **Office buildings** | 3D rooms for Eternosoft and AVRL: roles, products, results; smaller plaques for Skopsys and the SVCE websites. |
| **Boston Common playground** | Fun facts and interests: astronomy, electronics, the hackathon trophy, volunteering, languages. |
| **Charles River and Esplanade** | Scenic drive; a boathouse or post office for contact (me@arundanielk.dev, LinkedIn, GitHub) and a kiosk to view or download the resume and CV. |

All text lives in one typed file (`src/content/content.ts`), taken from the website, resume and CV, so it's edited in one place.

## How the code will be organised

```
src/
  main.ts            start-up and the game loop
  core/              input (keyboard + touch), timing, events, asset cache
  render/            pixel renderer (low-res target, outlines, palette), camera, lighting, day/night
  gen/               procedural models (buildings, trees, benches, vehicle, character) and pixel textures
  world/             city loader, roads and sidewalks, colliders, points of interest
  cities/boston/     the Boston city as data: street grid, areas, building and content placement
  entities/          player character, vehicle, traffic cars, pedestrians
  interiors/         room builder and room definitions
  content/           everything about me, typed
  ui/                interaction prompts, info panels, loading screen, menu, touch controls
  audio/             small chiptune synth and sequencer, sound effects
```

No physics engine at first. The city is flat, so driving uses a simple arcade model, and collisions are circles against boxes on the ground plane. A physics library (Rapier) can come in later if it's needed.

## Steps

Each step ends with something you can try in the browser and approve before the next one.

**Progress:** steps 0 to 3 are done (the looks became the Graphics setting; you can walk and drive across the Boston city), step 4 is built and waiting for your OK, and step 7 is partly done early (the real Boston sun, time-of-day lighting, night glows).

0. ✅ **Project setup.** Replace the old site files with a Vite + TypeScript + Three.js project, Firebase config pointing at the build, and a README. *Done when:* `npm run dev` shows an empty 3D scene.
1. ✅ **Look test ("style lab").** A small block (road, a few buildings, trees, the car) with the isometric camera and the pixel renderer, plus live sliders: pixel size, outline thickness, lighting steps, palette, dithering. *Done when:* you've picked the look and the settings are locked in. *Outcome:* the presets became the visitor Graphics setting; the sliders live on at `?lab`.
2. ✅ **Character and vehicle.** Code-built character with a walk cycle and a retro car; keyboard controls, arcade driving, getting in and out, camera follow, collisions. *Done when:* you can drive and walk around the test block. *Built:* a blocky character (red top, backpack; colours in one `Outfit` object) that walks and runs with swinging arms and legs and steps up onto sidewalks; the car accelerates, brakes, reverses and steers harder at low speed, and has momentum: it carries its speed into corners and runs a little wide (about 8 degrees) when taken fast. The handbrake locks the back wheels: it scrubs off speed in proportion to how fast you're going (from top speed to a stop in about 1.3 seconds, even with the throttle held; the foot brake is still about twice as strong), turning while holding it swings the back out into a drift (about 25 degrees, straightening a third of a second after you let go), and the back tyres leave dark skid marks that fade away over 2 seconds. Skid marks are left out of the outline pass, so they never get light edges. How much a car slides and drifts is set per car (`Handling` in `entities/car.ts`; the coupe is the first). It also has turning front wheels, a lean in corners, brake lights, and lamps that are only on while someone's in it; you get in and out by the doors (or the back or front if a door is blocked); everything solid (buildings, trees, poles, benches, the bus stop, the parked car) stops you; the camera looks a little ahead of where you're going. The lab has an autopilot that drives laps, for screenshots and speed tests, and a "Car handling" panel with a slider for every handling number (to come back to: tuning the braking ratios and the rest). *Still open:* whether the character should look like you, and tuning the handling (in the lab).
3. ✅ **The city, first pass.** The Boston layout as data: streets, sidewalks and road markings, the four areas, the river, the Common, and generated buildings, trees, streetlights, benches and bus stops. *Done when:* you can drive across the whole city. *Built:* the city is a grid of streets with a character map of what fills each square (`src/cities/boston.ts`), about 530 by 380 units (33 seconds edge to edge at top speed), with roomy streets and sidewalks: rowhouses stand in groups of one to three with gaps between them, set back from the sidewalk, and trees, lamps and bus stops are well spaced. The Charles and the Esplanade along the top with buildings across the river; the Back Bay grid (Beacon, Marlborough, Commonwealth Avenue with its tree-lined mall, Newbury's shops, Boylston); Copley Square with a fountain and the towers along Boylston; the Public Garden with its lagoon and the Common with Frog Pond, the bandstand and diagonal paths; the Back Bay Fens; Northeastern's brick buildings round a quad past Huntington; the South End below. About 380 generated buildings, crossings with zebra stripes, sidewalks you step up onto, about 300 streetlights (all real lights at night through the pool), street trees on the far side of each street so they never hide the road, bus stops facing the camera, and woods past the edges. Buildings actually between you and the camera (sight lines from your middle, head and the edges of your outline pass through them; never one you're standing in front of) fade to almost nothing (12% opacity), and while one is in the way you (on foot or the car you're in) get a thin yellow outline. The test block is still there at `?block`.
4. **Content in the city.** Billboards, bus-stop ads and plaques showing real content; walk-up prompts and info panels with links. *Done when:* every outdoor detail from the table above is in place. *Built:* all text is in `src/content/content.ts` (from arundanielk.dev and the resume; me@arundanielk.dev, no phone number), and the city data says where each piece goes. Billboards for King's Garden Church, Kambaz + Pazza, Photo Drop and RisenLN on the tower plazas along Huntington, and six "My skills" boards round town (Copley Square, two on the Esplanade, the Fens, the Public Garden, the Common), each showing two or three skills and all opening the same skills card. Bus-stop ads ("For hire from 2027", GitHub, LinkedIn, my skills) in turn at the stops, which stand on the far side of wide streets, open to the road, with the ad inside. Name signs over doors: AVRL and Eternosoft on the pair of towers, the SVCE websites and Skopsys on Newbury, Northeastern on its quad. Sign faces light up at night. Walk up to any of them and E opens a card with details and links (new tab); from the car, R reads the nearest sign within reach (the car brakes to a stop while the card is open). E, R, Escape, Close or a click outside closes it, and the game ignores movement keys while it's open. Sign text uses the pixel font at the world's texture density, so it's crisp but short; the cards carry the detail. *Waiting on:* your OK on the wording and where things are.
5. **Interiors.** Doors that take you into 3D rooms with a short transition: Northeastern, Eternosoft and AVRL first. *Done when:* you can walk into those three buildings, read everything and walk back out.
6. **Playground and the river.** The Boston Common playground with fun facts, plus the Esplanade contact and resume spots. *Done when:* all content is somewhere in the city.
7. **Day/night cycle.** Sun and moon, sky colours, lit windows and streetlights at night. *Done when:* the city looks good at every time of day. *Already in:* real sun position over Boston, light and colour blending by sun height, glowing lamps and headlights, the window-light schedule (per area), real shadow-casting lights for streetlights and the car's four lamps (window light spill built but switched off), the sky dial, and lab controls to jump to any hour or season. *Still to do:* the real moon (position and phase), bringing back light spill from lit windows, and tuning light strength and the light pool once the full city exists.
8. **Traffic and pedestrians.** Cars following lanes and stopping for each other, and people walking on sidewalks. *Done when:* the city feels alive without getting in your way.
9. **Music and sound.** Original chiptune loops and sound effects made with Web Audio, a mute button, and sound starting only after the first click or tap. *Done when:* it sounds right and is easy to silence.
10. **Mobile.** Touch joystick and buttons, performance tuning (pixel size, fewer effects), portrait and landscape. *Done when:* it runs smoothly on a phone.
11. **Polish and launch.** Loading screen, quick how-to-play, the plain-text fallback, SEO and social-preview tags, performance pass, deploy to Firebase. *Done when:* it's live on arundanielk.com.

## Later

- Customisation: vehicle types and colours, character outfits
- More cities (for example Chennai), and travelling between them
- Minimap, collectibles or small quests, photo mode
- More 3D interiors

## Things to watch

- **Interiors are the biggest chunk of work.** Starting with three rooms keeps it manageable.
- **Pixel shimmer:** an orthographic camera moving in sub-pixel steps makes pixel art crawl, so the camera snaps to whole pixels.
- **City cost:** the whole city (night, car driving, 836x827 window, M1) takes 6.6 ms per frame in Balanced and 8.6 ms at pixel size 1 with 6 real lights. Real lights add about 2 ms, the sun's shadow about 2 ms. If phones struggle, the next savings are merging each block's rowhouses into one mesh (one texture atlas) and fewer real lights.
- **Phones:** low-resolution rendering helps a lot, but outlines and shadows may need a cheaper mobile setting. Measured on an M1 MacBook at 1440x900 with the car driving at night: Balanced 2.9 ms per frame with no real lights, 3.3 ms with 6, 3.6 ms with 10; Smooth 3D 4.1, 5.0 and 6.6 ms. With only streetlights and the car's four lamps (836x827 window, car driving): pixel size 2 at 2.6 ms with no real lights, 3.0 ms with 6; pixel size 1 at 3.1 and 3.9 ms. After step 2 (walking, driving and collisions in; car on autopilot at night, same window): pixel size 3 at 3.1 ms with no real lights, 3.7 ms with 6; pixel size 1 at 3.7 and 4.7 ms. A 60 fps frame is 16.7 ms. Phones need checking in step 10 (the lab has a "Measure frame time" button).
- **Real places, no logos:** buildings and areas are Boston-inspired shapes; no official logos or trademarked branding.
- **Recruiters in a hurry:** the "skip to arundanielk.dev" link stays visible at all times.
