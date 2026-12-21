# Ranchi Open World · Ranchi Crime City

Street traffic and pedestrian update for Kartik's Ranchi game. Based on the public City Drive 16 snapshot at commit `52b23a9`. The included source runs a local server with multiplayer. The separate HTML build runs in single-player mode.

Use **P** to visit DESHPRAN GALI or Bihari Lal Collection opposite Reliance Fresh Road. The lane follows the bundled street geometry. The shop positions are estimates based on the directions supplied. Garden walls and trees use mapped open space and leave room for roads and drains.

## जल्दी शुरू करें

**New Story** से शुरू करें। Guest खेल सकते हैं या **Create profile** से इसी ब्राउज़र में प्रोफ़ाइल बनाएँ। अगली बार उसी प्रोफ़ाइल में **Log in → Continue** चुनें। नारंगी निशान मौजूदा मिशन की दिशा दिखाता है। **C** से गाड़ी बुलाएँ और **F** से बैठें या उतरें।

**Esc → Game** में कहानी, दुकान, गाड़ी, कचहरी का सेफ़ हाउस, मौसम, Save Game और Save & Exit मिलते हैं। Exit आपको टाइटल स्क्रीन पर वापस लाता है। हर 10 सेकंड, मिशन पूरा होने पर और पेज छोड़ते समय गेम सेव करने की कोशिश करता है।

Local profiles require HTTPS or localhost. Each has one save per browser and site. Use a unique game password. The password gates the local UI, and the saved state is readable in browser storage. Clearing site data deletes local progress. There is no cloud sync or password recovery. Multiplayer shares player appearance and movement. Each player keeps their own missions, weather, police and wallet.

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
- The mission distributes ten pickups along roads, marks them on the full map, and guides the player on the mini map.

The designs and handling are illustrative. The scene uses procedural geometry and the four supplied rigs. Some clipping can occur at the doors, on slopes and with different seat heights. Frame rate and texture memory depend on the device. The graphics are still stylized. Progression and police pursuits are outside this update. Saving the garage choices does not save mission progress.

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
```

The browser test steps the game clock for deterministic movement and skips most rendering. Set the optional SHOTS environment variable to a filename prefix to render selected frames. GAME_URL can point to the local server or an absolute file URL of the offline build. MOBILE=1 enables simulated touch and LANDSCAPE=1 changes its orientation. FLAT=1 simulates WebGL being unavailable.

## Render

Use the existing Node web service with `npm ci` as the build command, `npm start` as the start command and `/healthz` as the health path. Deploy the complete source together, including the server, map, assets and modules. The separate offline HTML is unnecessary on Render. The public repository and live service have not been updated by this package.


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
