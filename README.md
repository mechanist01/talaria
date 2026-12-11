# Talaria Dynamics

Static site for Talaria Dynamics and the Talaria Jet, an individual Boom Prize entry.

- `index.html`: the whole page. Styles are in `site.css`; Three.js loads from jsDelivr.
- `mach.js`: the hero animation (side view accelerating through Mach 1). Illustrative, not simulation output.
- `talaria-jet-profile.webp`: side-profile render of the airframe skin.
- `cfd/f*.png` and `cfd/s*.webp`: pressure data from an inviscid CFD sweep, one pair per Mach number (air on the centre plane as a grey-level map, skin seen from the side). The CFD button uses them to colour the wind, cloud and jet. Loaded only when the button is pressed.

Netlify: no build command; publish directory is the repo root (set in `netlify.toml`).
