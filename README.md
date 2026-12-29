# Ranchi Open World · Shunya Shahar · शून्य शहर

Street traffic and pedestrian update for Kartik's Ranchi game. Based on the public City Drive 16 snapshot at commit `52b23a9`. The included source runs a local server with multiplayer. The separate HTML build runs in single-player mode.

Use **P** to visit DESHPRAN GALI or Bihari Lal Collection opposite Reliance Fresh Road. The lane follows the bundled street geometry. The shop positions are estimates based on the directions supplied. Garden walls and trees use mapped open space and leave room for roads and drains.

## जल्दी शुरू करें

**New Story** से शुरू करें। Guest खेल सकते हैं या **Create profile** से इसी ब्राउज़र में प्रोफ़ाइल बनाएँ। अगली बार उसी प्रोफ़ाइल में **Log in → Continue** चुनें। नारंगी निशान मौजूदा मिशन की दिशा दिखाता है। **C** से गाड़ी बुलाएँ और **F** से बैठें या उतरें।

**Esc → Game** में कहानी, दुकान, गाड़ी, कचहरी का सेफ़ हाउस, मौसम, Save Game और Save & Exit मिलते हैं। Exit आपको टाइटल स्क्रीन पर वापस लाता है। हर 10 सेकंड, मिशन पूरा होने पर और पेज छोड़ते समय गेम सेव करने की कोशिश करता है।

Local profiles require HTTPS or localhost. Each has one save per browser and site. The password gates the local UI. Clearing site data deletes local progress.

### Online play

- **Online profile** appears when the server database is ready. Use a unique game password. Copy the private recovery code shown on registration. **Forgot password?** takes your username, a new password and that code. Resetting invalidates old sessions and replaces the code.
- **Save Game** and wait for **Cloud saved** before changing devices. Log in with the same online name and password and choose **Continue**. **Save & Exit** signs you out. Closing a tab during a save can lose the last few seconds. Two tabs cannot overwrite each other’s revision. If a conflict appears, sign in again to load the server copy. Local and online slots are independent.
- **Game → Offline backup** makes a local copy of online progress. Use **Open offline copy** on the same browser to play it independently. Anyone with access to that browser can open this copy. Clearing site data removes it.
- **Game → Co-op** lets up to six players on the same chapter enter a shared 6–12 character code. Pick a hard-to-guess code. The first member leads. Resume play on the leader’s device to advance objectives, time and the police simulation. A teammate can reach the target for everyone. Each member receives the chapter reward. Police pursue the suspect, with fines applied to the leader’s wallet. Anyone with the code and matching chapter can join. Public player movement stays visible. Traffic, money and property are individual. Leaving the crew preserves earned progress. If the leader disconnects, the crew returns to solo play.
- **Places → Sal Forest Trail** opens a fictional 440 m dirt track in 3D. Try the Thar or Defender in Copper. If you arrive on foot, press **F** or tap **Baith** to enter your car. **Auto** weather brings rain here in solo play. Select **Clear** or **Fog** in Game to override it. Use **Places** to return to the city. High adds mirrored puddles, depth-based mist, light bloom and colour grading on compatible devices. Lite keeps the textured trail and rain with simplified water and lighting.
- **Places** includes four fictional safe houses and three vehicle showrooms. **Game → Shop & garage** lets you choose a location, buy vehicles on foot or buy a house. Return to an owned home to refuel and repair. At two or three wanted stars, watch for orange roadblocks on the minimap. Drive around them.

**Multiplayer** के लिए इस source folder में Node.js 18 या नया version और npm चाहिए। पहले से शामिल Ranchi map के लिए कोई अलग download नहीं है।

```sh
npm ci
npm start
```

[Local game](http://localhost:3000) को दो tabs में खोलें। दोनों में अलग गाड़ी चुनकर **Enter Ranchi** दबाएँ। Server बंद करने के लिए terminal में Ctrl+C दबाएँ। Windows पर `Play-on-Windows.cmd` भी इसी folder से चला सकते हैं।

### Rebuild the single-file game

```sh
npm run offline
```

This writes `Ranchi-Open-World.html` in the project root. Open it directly in a modern browser. The map, footprints, four GLBs, Three.js, loader, styles and game modules are embedded. The file is large because it includes all characters. A file viewer may display the HTML as text or disable scripts. Download it first. The offline build never connects to multiplayer. The server version must be started through Node because it serves a combined map.

## Controls

| Task | Keyboard / mouse | Touch |
| --- | --- | --- |
| Walk, steer, accelerate or reverse | WASD or arrows | Drag on the left |
| Run | Hold Shift | Tap Run |
| Look, zoom | Drag or Q / E, scroll wheel | Drag on the right, pinch with two fingers on the right |
| Jump or brake | Space | Jump or hold Brake |
| Handbrake drift | Hold Shift while steering | Hold Drift while steering |
| Summon a vehicle, enter or leave it | C, then F, stop before exiting | Car bulao, Baith, Utar |
| Switch character | V on foot | Character |
| Face view or cockpit | B | Face or Cockpit |
| Lights, radio and horn | L, R, H | Lights, Music, Horn |
| Map, fast travel and places | M, P | Mini map, Map or Places |
| Enter a mall or refuel | I, G when available | Context button |
| Controls | ? or F1 | ? |

The orange bearing shows straight-line distance to the current objective. Go around buildings. The 2037 overlay is for viewing proposed corridors only. Fast travel is locked during the race and police searches. A flashing red and blue dot marks the patrol. Keep more than 18 metres away to run down the search timer. Staying within 6 metres for three seconds triggers a fine.

## Traffic and pedestrians

Enter Ranchi to face the eastern approach to Kutchery Chowk. Traffic follows left-hand lanes, brakes at red signals, follows the roundabout clockwise and queues behind a stopped vehicle. Look along the curb to see walkers step away from an approaching vehicle. Walkers patrol short clear stretches of road and turn back at obstacles. They do not cross streets or enter buildings.

The game simulates nearby streets on each device, with up to 18 traffic vehicles and 22 walkers. Touch devices and Lite mode use up to 10 vehicles and 12 walkers. The same simulation powers 3D, the 2D fallback and the standalone HTML build. It uses no remote AI service. Online players still exchange their movements, but traffic is local and may differ between players.

The map supplies geometry and road widths. The game infers lanes and turns, so one-way rules and all real-world junction restrictions are not represented. Collision checks are approximate and close vehicles may clip at tight merges.

## What changed

- Live 3D garage preview, four existing HumanForge characters with adjusted proportions, selectable outfit tints, and eight paint finishes. Garage preferences persist on the same browser when storage is available.
- Smoother running, landing compression, paired front doors, staged seat transitions, steering response, throttle ramp, braking, two-wheeler lean, and a speed and fuel or battery display.
- Camera clearance against nearby building footprints, speed-sensitive field of view, touch zoom and independent brake input. Opening the map, places or help stops local motion and releases held inputs.
- Directional sunlight, sky and haze, road and ground textures, revised vehicle interiors, an adaptive graphics mode and explicit Lite and High modes. Lite skips real-time shadows. When WebGL is unavailable the game switches to a playable 2D map.
- The server relays the selected vehicle ID independently of colour. It also sends the character, clothing tint, height, steering, brakes and lights. Nearby players can use the same skeletal models. Distant players use simpler geometry.
- Shunya Shahar has 11 chapters. Race from Ratu Road, solve the Kutchery signal puzzle, recover the receiver and follow the bells at Pahari Mandir. In co-op the leader handles puzzles and chooses the ending. Each ending unlocks free roam. Earlier saves keep their inventory and move to the corresponding chapter. Start a new guest or profile to see the full story.

The designs and handling are illustrative. The scene uses procedural geometry and the four supplied rigs. Some clipping can occur at the doors, on slopes and with different seat heights. Frame rate and texture memory depend on the device. The graphics are still stylized.

## Code and map

- `public/index.html` contains the HUD and garage controls. `public/src/game.mjs` coordinates the city, streaming, interactions, camera and main loop.
- `street-life.mjs` builds lanes, plans routes, checks signals and handles evasive steps. `street-view.mjs` pools vehicles and animated walkers and draws the 2D fallback.
- `characters.mjs`, `vehicles.mjs` and `drive.mjs` contain skeleton animation, vehicle meshes and driving physics.
- `interface.mjs`, `base.css`, `interface.css`, `navigation.mjs` and `atmosphere.mjs` handle the garage, HUD, mission guidance, camera obstruction and sky.
- `multiplayer.mjs`, `models.cjs` and `server.js` handle the WebSocket relay at `/ws`. The server is intended for casual shared play.
- The server joins the included `map-data` snapshot at startup. The offline builder uses that same snapshot. The legacy `npm run map` tool writes a separate file. It does not update the live split dataset. Update `public/src/city-data.mjs` together with changes to the indexed snapshot.
- Keep the map and model credits in the distribution. See `public/blocks/license.txt` for OpenStreetMap and Microsoft building data. Heights are estimated.

## Checks

`npm test` runs the core and street simulation tests, including stop lines, queues, turns, reversing, elevation, obstacle clearance and travel resets. The optional browser integration check uses Playwright. Start the server and run the following in another terminal from this folder.

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tests/browser.cjs
node tests/story.cjs
```

The browser test steps the game clock for deterministic movement and skips most rendering. Set the optional SHOTS environment variable to a filename prefix to render selected frames. GAME_URL can point to the local server or an absolute file URL of the offline build. MOBILE=1 enables simulated touch and LANDSCAPE=1 changes its orientation. FLAT=1 simulates WebGL being unavailable.

## Render

Use the existing Node web service with `npm ci` as the build command, `npm start` as the start command and `/healthz` as the health path. Deploy the complete source together, including the server, map, assets and modules. The separate offline HTML is unnecessary on Render.

Set **RCC_DATABASE_URL** as a server-side secret with a dedicated PostgreSQL connection string. Use the provider’s private connection or certificate-verified TLS. Use one web instance for the in-memory crew relay. Restart the service. The database role needs permission to create two tables in the selected schema on first use. The readiness endpoint `/api/cloud` returns `{"enabled":true}` when ready. Keep database credentials outside Git and the client. Without this setting, guest play, local saves and co-op still work.
For temporary databases, set RCC_DATABASE_EXPIRY to the provider’s expiration date to show a warning before signup.

Run `node tests/cloud.cjs` against a disposable local test database only. Set RCC_DATABASE_URL on both the test server and the test process to enable the cross-browser part of `node tests/story.cjs`. These tests create test accounts. The story scenario positions actors at the objective markers and exercises gameplay logic, purchases and saving. It does not drive the full routes.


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
