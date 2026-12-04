"""Create a portable ShadeRoutes area from one or more bounded OpenStreetMap XML extracts."""
import argparse
from collections import Counter
import json
import math
from pathlib import Path
from tempfile import NamedTemporaryFile
import xml.etree.ElementTree as ET

GREEN_LEISURE = {"park", "garden", "nature_reserve"}
GREEN_LANDUSE = {"forest", "grass", "meadow", "village_green", "recreation_ground"}
NATURAL = {"wood", "water", "tree_row", "scrub", "grassland"}
WATER_LINES = {"river", "canal", "stream", "ditch", "drain"}
HEIGHT_KEYS = {"height", "building:levels", "building:part", "min_height", "building:min_level",
               "roof:height", "roof:levels"}
STYLE_KEYS = {"roof:shape", "roof:orientation", "roof:direction", "roof:angle", "roof:material",
              "roof:colour", "building:material", "building:colour", "width", "lanes",
              "lanes:forward", "lanes:backward", "est_width", "layer", "level", "bridge", "tunnel",
              "covered", "service", "tracktype", "lit", "sidewalk", "cycleway", "embankment",
              "waterway", "water", "intermittent", "seasonal", "tidal"}
KEYS = {"building", "highway", "name", "name:ru", "leisure", "natural", "landuse", "place",
        "oneway", "oneway:bicycle", "access", "foot", "bicycle", "junction", "area", "surface",
        "smoothness", "diameter_crown", "leaf_type", "leaf_cycle", "species", "genus", "taxon", "railway", "station", "subway"} | HEIGHT_KEYS | STYLE_KEYS
NODE_KEYS = {"natural", "height", "diameter_crown", "leaf_type", "leaf_cycle", "species", "genus", "taxon", "name", "name:ru", "place", "railway",
             "station", "subway"}

def tags(elem, keys):
    return {x.attrib['k']: x.attrib['v'][:240] for x in elem.findall('tag') if x.attrib.get('k') in keys}

def land(t):
    return (t.get("leisure") in GREEN_LEISURE or t.get("natural") in NATURAL
            or t.get("landuse") in GREEN_LANDUSE or t.get("place") == "square"
            or t.get("waterway") == "riverbank")

def landmark(t):
    return bool(t.get('name') or t.get('name:ru')) and (
        t.get("place") in {"neighbourhood", "suburb", "quarter", "square"}
        or (t.get("railway") == "station" and (t.get("station") == "subway" or t.get("subway") == "yes")))

def way(t):
    return ("building" in t or "building:part" in t or "highway" in t or land(t)
            or t.get("waterway") in WATER_LINES
            or (bool(t.get("name")) and t.get("landuse") == "residential"))

def validate(box):
    s,w,n,e = box
    if not (-82 <= s < n <= 82 and -180 <= w < e <= 180 and n-s <= .08 and e-w <= .15):
        raise ValueError("unsupported bounds")
    return box

def read_tile(source):
    raw = source.read_bytes()
    if len(raw) > 25_000_000 or b'<!DOCTYPE' in raw.upper():
        raise ValueError(f"invalid XML or size: {source}")
    root = ET.fromstring(raw)
    if root.tag != "osm":
        raise ValueError("OSM extract expected")
    b = root.find("bounds")
    if b is None:
        raise ValueError("OSM bounds missing")
    return root, validate([float(b.attrib[k]) for k in ("minlat", "minlon", "maxlat", "maxlon")])

def store_latest(table, x, *parts):
    key = int(x.attrib["id"])
    version = int(x.attrib.get("version", 0))
    if key not in table or table[key][0] <= version:
        table[key] = (version, *parts)

def segment_rings(segments):
    """Join all referenced ways, accepting either orientation and no fabricated edges."""
    waiting = dict(enumerate(segments))
    end_index = {}
    for i, seq in waiting.items():
        for end in (seq[0], seq[-1]):
            end_index.setdefault(end, set()).add(i)
    result = []
    while waiting:
        i, path = waiting.popitem()
        path = path.copy()
        while path[0] != path[-1]:
            opts = end_index.get(path[-1], set()).intersection(waiting.keys())
            if len(opts) != 1:
                return []
            follow = waiting.pop(opts.pop())
            path.extend(follow[1:] if follow[0] == path[-1] else follow[-2::-1])
        if len(path) >= 4:
            result.append(path)
    return result

def parse_many(sources):
    boxes, points, ways, rels = [], {}, {}, {}
    for source in sources:
        root, box = read_tile(source)
        boxes.append(box)
        for x in root.findall("node"):
            p = {"lat":float(x.attrib["lat"]), "lon":float(x.attrib["lon"])}
            if not math.isfinite(p["lat"]) or not math.isfinite(p["lon"]):
                continue
            store_latest(points, x, p, tags(x, NODE_KEYS))
        for x in root.findall("way"):
            store_latest(ways, x, [int(z.attrib["ref"]) for z in x.findall("nd")], tags(x, KEYS))
        for x in root.findall("relation"):
            t = tags(x, KEYS | {"type"})
            if t.get("type") != "multipolygon" or not (land(t) or "building" in t):
                continue
            t.pop("type")
            store_latest(rels, x, t, [(m.attrib.get('type'), int(m.attrib['ref']), m.get('role',''))
                                       for m in x.findall('member')])
    box = validate([min(z[0] for z in boxes), min(z[1] for z in boxes),
                    max(z[2] for z in boxes), max(z[3] for z in boxes)])
    s,w,n,e = box
    out = [dict(type="node", id=k, tags=t, **p) for k, (_,p,t) in sorted(points.items())
           if (t.get('natural') == 'tree' or landmark(t)) and s <= p['lat'] <= n and w <= p['lon'] <= e]
    complete = lambda refs: len(refs) >= 2 and all(i in points for i in refs)
    geom = lambda refs: [points[i][1] for i in refs]
    for k, (_,refs,t) in sorted(ways.items()):
        if way(t) and complete(refs):
            out.append(dict(type="way",id=k,tags=t,nodes=refs,geometry=geom(refs)))
        elif t.get("waterway") in WATER_LINES:
            # At a tile boundary nodes may be missing. Keep only contiguous real subsequences;
            # joining across a missing node would fabricate an unmapped river segment.
            start = 0
            for i in range(len(refs) + 1):
                if i == len(refs) or refs[i] not in points:
                    if i - start >= 2:
                        part = refs[start:i]
                        out.append(dict(type="way", id=f"{k}-line-{start}", tags=t, nodes=part, geometry=geom(part)))
                    start = i + 1
    # Multipolygon rings with holes require separate renderer support; never fill them as solid.
    for k, (_,t,members) in sorted(rels.items()):
        if not members or any(typ != 'way' or role not in ('outer','') or wid not in ways
                              or not complete(ways[wid][1]) for typ,wid,role in members):
            continue
        for j, refs in enumerate(segment_rings([ways[wid][1] for _,wid,_ in members])):
            out.append(dict(type="way",id=f"relation-{k}-{j}",tags=t,nodes=refs,geometry=geom(refs)))
    if not out:
        raise ValueError("empty extract")
    return {"shadeBounds":box,"elements":out,"attribution":"OpenStreetMap contributors - ODbL"}

def parse(source):
    return parse_many([source])

def dump(path,data):
    raw = json.dumps(data,ensure_ascii=False,separators=(",",":"))
    # Atomic replacement keeps a previous map usable if a build or export fails.
    with NamedTemporaryFile(mode="w",encoding="utf-8",dir=path.parent,delete=False) as temp:
        tmp = Path(temp.name)
        temp.write(raw)
    try:
        tmp.replace(path)
    finally:
        tmp.unlink(missing_ok=True)
    counts = Counter()
    for o in data["elements"]:
        t=o["tags"]
        if "building" in t and t["building"] != "no":
            counts["buildings"] += 1
            counts["height_tag"] += int("height" in t)
            counts["levels_tag"] += int("building:levels" in t)
        counts["building_parts"] += int("building:part" in t)
        counts["roads"] += int("highway" in t)
        counts["waterways"] += int(t.get("waterway") in WATER_LINES)
        counts["roof_shapes"] += int("roof:shape" in t)
        counts["roof_heights"] += int("roof:height" in t)
        counts["roof_materials"] += int("roof:material" in t)
        counts["facade_materials"] += int("building:material" in t)
        counts["trees"] += int(t.get("natural") == "tree")
        counts["rows"] += int(t.get("natural") == "tree_row")
        counts["woods"] += int(t.get("natural") == "wood" or t.get("landuse") == "forest")
        counts["parks_and_gardens"] += int(t.get("leisure") in GREEN_LEISURE)
        counts["green_spaces"] += int(land(t) and t.get("natural") not in {"water","tree_row"})
        counts["landmark_nodes"] += int(o["type"] == "node" and landmark(t))
    print(path.name,path.stat().st_size,"elements",len(data["elements"]),json.dumps(counts,sort_keys=True))

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("xml",type=Path);p.add_argument("package",type=Path)
    p.add_argument("--tile",type=Path,action="append",default=[],
                   help="Additional overlapping XML tile; repeat (tiles must cover their full bounds)")
    p.add_argument("--district",nargs=4,metavar=("LAT","LON","NAME","OSM_SOURCE"),
                   help="Demo annotation at a known coordinate with source URL")
    p.add_argument("--demo",type=Path,help="Also publish the complete package as an app asset")
    args=p.parse_args()
    data=parse_many([args.xml,*args.tile])
    if args.district:
        y,x,name,source=args.district
        lat,lon=float(y),float(x)
        s,w,n,e=data["shadeBounds"]
        if not (s<=lat<=n and w<=lon<=e):
            p.error("district annotation must be in the map bounds")
        data["shadePlaces"]=[dict(lat=lat,lon=lon,name=name,kind="district",source=source)]
    dump(args.package,data)
    if args.demo:
        dump(args.demo,data)
