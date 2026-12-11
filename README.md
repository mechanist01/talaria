# Talaria Dynamics

Static site for Talaria Dynamics and the Talaria Jet, an individual Boom Prize entry.

- `index.html`: the whole page. Styles are in `site.css`; Three.js loads from jsDelivr.
- `mach.js`: the hero animation (side view accelerating through Mach 1). Illustrative, not simulation output.
- `talaria-jet-profile.webp`: side-profile render of the airframe skin.
- `cfd/f*.png` and `cfd/s*.webp`: pressure data from an inviscid CFD sweep, one pair per Mach number (air on the center plane as a gray-level map, skin seen from the side). They color the wind streaks and light up the pressure hot spots on the jet, fading in as it nears Mach 1. Loaded shortly after the page opens.

Netlify: no build command; publish directory is the repo root (set in `netlify.toml`).
