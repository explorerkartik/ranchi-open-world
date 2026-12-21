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
