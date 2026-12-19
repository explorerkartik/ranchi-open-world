# Ranchi Open World

Walk, drive and race on the Ranchi Ring Road. Browser game (Three.js) with a small Node multiplayer server.

## Run on your PC
1. Install Node.js 18 or newer from nodejs.org
2. In this folder: `npm install`
3. Download the real Ranchi map (internet needed, takes a few minutes):
   `npm run map`
   This writes `public/ranchi_map.json` from OpenStreetMap. At the end it prints how many km of Ring Road it found
   (Wikipedia says about 86 km). If it is much lower, run `node tools/fetch-osm.js --radius 28`.
4. `npm start` and open http://localhost:3000. Open it in two tabs to see multiplayer.

Without `ranchi_map.json` the game starts with a small demo city.

## Put it online for everyone (Render)
1. Push this folder to a GitHub repo (keep `public/ranchi_map.json` in it. If it is over 90 MB run `node tools/fetch-osm.js --core 2.5` for a smaller file).
2. render.com > New > Web Service > pick the repo. Build command `npm install`, start command `npm start`. The included `render.yaml` has the same settings.
3. Share the URL. Everyone who opens it is in the same world. The free plan sleeps after idle time, so the first load can be slow.

## Controls
- Move: W A S D. Look: mouse (click the game once to lock it), Q / E, or drag on phone.
- Shift: run. C: call your car. F: get in / out. Space: handbrake.
- M: full map (tap a spot to travel there). P: places list.
- Phone: left thumb moves, right side looks, RUN and CAR buttons bottom right.

## Files
- `public/index.html` the whole game
- `server.js` static server and multiplayer relay (WebSocket at /ws, up to 60 players)
- `tools/fetch-osm.js` map downloader
