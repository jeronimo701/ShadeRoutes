"""Build the offline DEM examples using bounded public AWS Terrain Tiles DEM and OSM extracts."""
import argparse, gzip, json, math, struct
from pathlib import Path
import xml.etree.ElementTree as ET

SOURCE='Mapzen Terrain Tiles (SRTM/GMTED2010 terrain data courtesy of the USGS)'
CASES={
 'abkhazia':((43.458,40.505,43.510,40.590),('terrain-abkhazia.osm',)),
 'mashuk':((44.032,43.054,44.079,43.105),('terrain-mashuk-west.osm','terrain-mashuk-east.osm','terrain-mashuk-north.osm')),
 'zheleznovodsk':((44.127,43.018,44.148,43.056),('terrain-zheleznovodsk.osm',)),
}
KEYS=set('building highway name leisure natural landuse height building:levels oneway oneway:bicycle access foot bicycle junction area surface smoothness diameter_crown leaf_type water tourism place'.split())
GREEN={'forest','meadow','grass','recreation_ground','village_green'}
LEISURE={'park','garden','nature_reserve','recreation_ground'}
NATURAL={'wood','water','tree_row','peak'}

def tags(el):
    return {x.attrib['k']:x.attrib['v'] for x in el.findall('tag') if x.attrib.get('k') in KEYS}

def osm_elements(paths,bounds):
    elements={}
    for path in paths:
        xml=path.read_bytes()
        if b'<!DOCTYPE' in xml.upper(): raise ValueError('Unexpected XML')
        root=ET.fromstring(xml)
        pts={}
        for x in root.findall('node'):
            i=int(x.attrib['id'])
            p=dict(lat=float(x.attrib['lat']),lon=float(x.attrib['lon']))
            pts[i]=p
            if not (bounds[0]<=p['lat']<=bounds[2] and bounds[1]<=p['lon']<=bounds[3]):continue
            t=tags(x)
            if t.get('natural') in ('tree','peak') or ('name' in t and t.get('tourism')=='viewpoint'):
                elements['node',i]=dict(type='node',id=i,tags=t,**p)
        wa={}
        for x in root.findall('way'):
            i=int(x.attrib['id'])
            refs=[int(z.attrib['ref']) for z in x.findall('nd')]
            if len(refs)<2 or not all(r in pts for r in refs):continue
            geo=[pts[r] for r in refs]
            wa[i]=geo
            t=tags(x)
            if not ('building'in t or 'highway'in t or t.get('leisure') in LEISURE or t.get('landuse') in GREEN or t.get('natural') in NATURAL):continue
            elements['way',i]=dict(type='way',id=i,tags=t,nodes=refs,geometry=geo)
        for x in root.findall('relation'):
            t=tags(x)
            if t.get('natural')!='water' and not (t.get('landuse') in GREEN or t.get('leisure') in LEISURE):continue
            if not t.get('name') and t.get('natural')!='water':continue
            i=int(x.attrib['id'])
            rings=[wa.get(int(m.attrib['ref'])) for m in x.findall('member') if m.attrib.get('type')=='way' and m.attrib.get('role')=='outer']
            if not rings or any(r is None for r in rings):continue
            pending=[r[:] for r in rings]
            ix=0
            while pending:
                ring=pending.pop()
                while ring[0]!=ring[-1]:
                    match=next(((j,g) for j,g in enumerate(pending) if ring[-1] in (g[0],g[-1])),None)
                    if match is None:break
                    j,g=match;pending.pop(j)
                    ring.extend((g if g[0]==ring[-1] else g[::-1])[1:])
                if len(ring)>3 and ring[0]==ring[-1]:
                    synth=-(i*100+ix);ix+=1
                    elements['way',synth]=dict(type='way',id=synth,tags=t,geometry=ring)
    return list(elements.values())

def dem(bounds):
    s,w,n,e=bounds
    lat0,lon0=math.floor(s),math.floor(w)
    assert math.floor(n)==lat0 and math.floor(e)==lon0
    key=f"N{lat0:02d}E{lon0:03d}"
    raw=gzip.decompress(Path('out',key+'.hgt.gz').read_bytes())
    side=math.isqrt(len(raw)//2)
    assert side in (1201,3601) and len(raw)==side*side*2
    def read(x,y):
        z=struct.unpack_from('>h',raw,(y*side+x)*2)[0]
        if z==-32768:raise ValueError('DEM void')
        return z
    def sample(lat,lon):
        x=(lon-lon0)*(side-1);y=(lat0+1-lat)*(side-1)
        i=math.floor(x);j=math.floor(y);u=x-i;v=y-j
        return round((1-v)*(read(i,j)*(1-u)+read(i+1,j)*u)+v*(read(i,j+1)*(1-u)+read(i+1,j+1)*u))
    rows=math.ceil((n-s)*111195/100)+1
    cols=math.ceil((e-w)*111195*math.cos(math.radians((n+s)/2))/100)+1
    values=[sample(s+(n-s)*j/(rows-1),w+(e-w)*i/(cols-1)) for j in range(rows) for i in range(cols)]
    return dict(bounds=bounds,rows=rows,cols=cols,values=values,source=SOURCE,
        sourceUrl='https://registry.opendata.aws/terrain-tiles/',
        attributionUrl='https://github.com/tilezen/joerd/blob/master/docs/attribution.md',
        sourceTile=key,nominalSampleMeters=100)

def main():
    p=argparse.ArgumentParser()
    p.add_argument('name',choices=CASES)
    a=p.parse_args()
    bounds,names=CASES[a.name]
    elements=osm_elements([Path('out',name) for name in names],bounds)
    assert elements
    print('OSM',a.name,len(elements),sum(x['tags'].get('natural')=='water' for x in elements),flush=True)
    terrain=dem(bounds)
    mapped=dict(shadeBounds=bounds,elements=elements,shadeTerrain=terrain,attribution='OpenStreetMap contributors - ODbL')
    if a.name=='zheleznovodsk':
        # Starting view: Smirnovsky Spring at the top of Cascade Staircase.
        mapped.update(shadeName='Железноводск · Каскадная лестница',shadeHome=[44.137274,43.036878],shadeStartScale=0.36)
    path=Path('assets',a.name+'.json')
    tmp=path.with_suffix('.tmp')
    tmp.write_text(json.dumps(mapped,separators=(',',':'),ensure_ascii=False),encoding='utf-8')
    tmp.replace(path)
    print(a.name,'bytes',path.stat().st_size,'rows',terrain['rows'],'cols',terrain['cols'],'min',min(terrain['values']),'max',max(terrain['values']),flush=True)
if __name__=='__main__':main()

