import json, pathlib, urllib.request, urllib.parse
box='55.660,37.870,55.704,37.945'
q='[out:json][timeout:60];(way["building"](%s);way["highway"](%s);way["leisure"="park"](%s);way["natural"="water"](%s););out geom;' % ((box,)*4)
for host in ('https://overpass.kumi.systems/api/interpreter','https://overpass-api.de/api/interpreter','https://overpass.openstreetmap.fr/api/interpreter'):
 try:
  req=urllib.request.Request(host+'?'+urllib.parse.urlencode({'data':q}),headers={'User-Agent':'ShadeRoutesPrototype/0.1 (interactive regional download)'})
  with urllib.request.urlopen(req,timeout=70) as r: data=json.load(r)
  a=data.get('elements',[])
  assert not data.get('remark') and len(a)>100
  pathlib.Path('assets/lubertsy.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
  print(host,len(a),pathlib.Path('assets/lubertsy.json').stat().st_size);break
 except Exception as e: print(host,type(e).__name__,str(e)[:130],flush=True)
else: raise SystemExit('No regional data downloaded')
