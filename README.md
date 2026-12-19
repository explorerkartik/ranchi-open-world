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
- Shift: run. C: call your car. F: get in / out. Space: jump on foot or brake while driving. V: switch character. B: face view.
- M: full map (tap a spot to travel there). P: places list.
- Phone: left thumb moves, right side looks, RUN and CAR buttons bottom right.

## Files
- `public/index.html` game entry point
- `server.js` static server and multiplayer relay (WebSocket at /ws, up to 60 players)
- `tools/fetch-osm.js` map downloader

## Assets
Four playable characters in `public/characters` were generated with HumanForge using [CC0 MakeHuman / MPFB2 assets](https://github.com/abdulrehman043/humanforge/blob/main/LICENSE.ASSETS.md). The Three.js r128 runtime and GLTFLoader are served locally under the following license.

```
The MIT License

Copyright © 2010-2021 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

```
