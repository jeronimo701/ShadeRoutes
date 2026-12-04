import json,pathlib,urllib.request,urllib.parse,xml.etree.ElementTree as ET,concurrent.futures
s,w,n,e=55.666,37.877,55.691,37.928
bbox=f'{s},{w},{n},{e}'
q='[out:json][timeout:30];(way["building"](%s);way["highway"](%s);way["leisure"="park"](%s);way["natural"="water"](%s););out geom;' % ((bbox,)*4)
def get(site,mode):
 try:
  path=site+('?' + urllib.parse.urlencode({'data':q}) if mode=='json' else f'?bbox={w},{s},{e},{n}')
  req=urllib.request.Request(path,headers={'User-Agent':'ShadeRoutes Prototype 0.1 - interactive OSM region'})
  with urllib.request.urlopen(req,timeout=55) as r: raw=r.read(25000000)
  if mode=='json': d=json.loads(raw)
  else:
   root=ET.fromstring(raw)
   nodes={int(x.attrib['id']):dict(lat=float(x.attrib['lat']),lon=float(x.attrib['lon'])) for x in root.findall('node')}
   a=[]
   for x in root.findall('way'):
    t={z.attrib['k']:z.attrib['v'] for z in x.findall('tag')}
    if not ('building' in t or 'highway' in t or t.get('leisure')=='park' or t.get('natural')=='water'):continue
    ids=[int(y.attrib['ref']) for y in x.findall('nd')]
    if len(ids)<2 or not all(i in nodes for i in ids):continue
    a.append(dict(type='way',id=int(x.attrib['id']),tags=t,nodes=ids,geometry=[nodes[k] for k in ids]))
   d=dict(elements=a)
  assert not d.get('remark') and len(d['elements'])>100
  d['shadeBounds']=[s,w,n,e]
  return site,d
 except Exception as err:
  print(site,type(err).__name__,str(err)[:90],flush=True)
  return None
with concurrent.futures.ThreadPoolExecutor(4) as ex:
 jobs=[ex.submit(get,host,m) for host,m in [('https://overpass.private.coffee/api/interpreter','json'),('https://www.openstreetmap.org/api/0.6/map','xml'),('https://api.openstreetmap.org/api/0.6/map','xml'),('https://overpass.osm.ch/api/interpreter','json')]]
 for f in concurrent.futures.as_completed(jobs):
  r=f.result()
  if not r:continue
  site,d=r
  pathlib.Path('assets/lubertsy.json').write_text(json.dumps(d,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
  print('READY',site,len(d['elements']),flush=True)
  break
 else: raise SystemExit('No demo data')
