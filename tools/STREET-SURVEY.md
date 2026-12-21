# Kutchery Chowk street survey

The comparison covers a 10,000 game-metre radius around (1595.2, −3846), including roads that cross the boundary. Source data is [© OpenStreetMap contributors, ODbL](https://www.openstreetmap.org/copyright), from [Geofabrik Eastern Zone](https://download.geofabrik.de/asia/india/eastern-zone/eastern-zone-261220.osm.pbf), replication time 2026-12-20 21:21:20 UTC. This is a map comparison. It does not certify official street names or verify every label in the Mapz renderer.

All 19,416 original in-radius game ways matched source geometries within 0.15 game metres by discrete Hausdorff distance. Of these, 521 had names, 159 had route references only and 18,736 had neither. Ways are pieces of roads, so several can belong to one street.

- OSM ways [563617340](https://www.openstreetmap.org/way/563617340) and [983502957](https://www.openstreetmap.org/way/983502957) now use the primary labels Road Number 1 and बूटी मोड़. Both English aliases remain searchable.
- Local corrections take priority over imported labels. Only otherwise unnamed ways use route references.
- Added the in-radius portion of unnamed tertiary way 175787699. Parallel SH2 and NH43 carriageways 425725569 and 982718483 already follow the game's two-way corridors. Seven named non-car features appear on the street map only. Unnamed paths, construction and steps are excluded from vehicle routing.

After merging carriageways and applying local corrections the game has 19,333 in-radius ways. 491 have names, 142 use route references and 18,700 have no label.

Run from the repository root with Python, osmium and Shapely 2 installed.

```sh
python tools/verify-streets.py eastern-zone-261220.osm.pbf
node tools/audit-streets.mjs --list
npm test
```

Use the Python command with --write to regenerate the survey module from the same snapshot. Review source changes before switching snapshots. IDs used in the game are tied to the order of map-data/roads-*.json.

## 43 junction neighbourhoods

The counts above describe the earlier citywide import. For the current junction pass run

```sh
node tools/audit-chowks.mjs
node tools/audit-chowks.mjs --json > chowks.json
python tools/check-chowks.py eastern-zone-261220.osm.pbf chowks.json
```

Use --write on the last command only to regenerate chowk-directions.mjs from the pinned extract. The JS check covers 250 m around each junction, including segments that cross the disc without an interior vertex. Neighbourhoods overlap. All 1,347 distinct original ways match the source within 0.15 m. The game keeps their original centre lines and shared vertices through corridor merging. It retains the Kutchery gameplay roundabout and custom local labels. East Jail Road Chowk has a separate four-way node near the Nucleus Mall junction.

The extract supplies 208 one-way ways for NPC traffic and routing, including implicit roundabout directions. This does not model all turn restrictions or prohibit the player from driving against traffic. Ten additional residential ways touch the southern Chandni Chowk neighbourhood just outside the city crop. The remaining unmatched features are 14 paths, four footways and one rest area. They are excluded from driving. This checks map geometry and connectivity, not road surface conditions or street-level imagery.

Kantatoli Chowk is the 43rd junction. The extra flyover is a gameplay reconstruction and excluded from the counts above. The deck follows the midpoint of two chains of OSM ways between the southern and northern splits. Width (15 m), clearance to the road surface (6.4 m), gradients and pier spacing are game design parameters. Both original surface routes remain in the map. In Places select either Kantatoli Flyover ramp to approach the deck, or Kantatoli Chowk to visit the ground crossing.
