# aryanptel.github.io

Personal website of **Aryan Patel**, a physicist working on flight dynamics and control, synchronization of coupled systems, and drone swarms.

**Live:** https://aryanptel.github.io

The homepage is a small flight world. You fly a fixed-wing aircraft across an illustrated topographic map, and each airport is a section of the site: About Me, Research, Engineering & Projects, Wildlife Photography, Hobbies, Contact. A conventional scrolling version is at [`/simple/`](https://aryanptel.github.io/simple/).

Every curve on the site comes from an equation: Kuramoto phase locking, the Lorenz attractor, the Van der Pol limit cycle, potential flow past a Joukowski airfoil, and the phugoid of a trimmed aircraft.

## Controls

| Input | Action |
|---|---|
| ← → or A D | turn |
| ↑ or W | take off from a runway |
| ↓ or S | land on the runway below |
| Space | back to the plane (closes any open panel) |
| Click the map | fly there and circle the point |
| Click an airport | open its card ("Open section" or "Fly there") |
| 1 – 6 | open a section directly |
| Phone | virtual stick, tap the map, tap an airport |

## Structure

```
index.html            flight world (homepage)
css/flightWorld.css   styles for the flight world
js/flightWorld.js     map, aircraft, labels and interface (one class, plain JavaScript)
js/siteContent.js     links, photographs and short texts: edit this file to update the site
simple/index.html     scrolling version of the site
js/simpleSite.js      live figures and gallery for the scrolling version
photos/               wildlife photographs (add your files here)
favicon.svg
```

There is no build step and there are no dependencies. The site is static HTML, CSS and JavaScript, served by GitHub Pages from the `main` branch.

## Updating content

- **Links and CV:** fill in `links` in `js/siteContent.js`. Empty values are hidden.
- **Photographs:** put compressed images (`.webp` or `.jpg`, about 1600 px on the long side, location data removed) in `photos/`. Then fill `src`, `species`, `place` and `alt` in `js/siteContent.js`.
- **Never commit:** phone numbers, referees' contact details, private documents, or photos with GPS metadata.

## Run locally

Any static file server works, for example:

```
python -m http.server 8000
```

Then open http://localhost:8000.

## How the flight world works

- **Camera:** a fixed north-up pinhole camera, tilted about 48° down. The map texture is drawn in 2-pixel perspective strips.
- **Flight:** the aircraft flies in 2D at a constant cruise speed. Its bank follows the coordinated-turn relation tan φ = V·ω/g. Clicking the map makes it fly to the point and circle it at radius R, with turn rate V/R.
- **Terrain:** a sum of Gaussian hills plus fractal noise, with ridged noise on high ground. Contours are traced with marching squares, and the relief is shaded with light from the north-west.
- **Code order:** state updates (`step…`) run before drawing (`draw…`) every frame. Values with physical units carry a unit suffix (`x_m`, `speed_mps`, `heading_rad`).

## Licence

© 2026 Aryan Patel. All rights reserved. The code, design and content may not be copied, reused or adapted without written permission. See `LICENSE`.
