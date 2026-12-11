# Talaria Dynamics

Static site for Talaria Dynamics and the Talaria Jet, an individual Boom Prize entry.

- `index.html`: the whole page. Styles are in `site.css`; Three.js loads from jsDelivr.
- `mach.js`: the hero animation (side view accelerating through Mach 1). Illustrative, not simulation output.
- `talaria-jet-profile.webp`: side-profile render of the airframe skin.
- `cfd/m085.webp` … `cfd/m102.webp`: frames for the CFD button, one per Mach number (pressure on the skin and on the centre plane, from an inviscid CFD sweep). Loaded only when the button is pressed.

Netlify: no build command; publish directory is the repo root (set in `netlify.toml`).
