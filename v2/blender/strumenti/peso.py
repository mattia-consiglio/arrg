import json,struct,sys,glob,os
for f in sys.argv[1:]:
    d=open(f,'rb').read(); n=struct.unpack('<I',d[12:16])[0]; g=json.loads(d[20:20+n]); sz={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}; by={5126:4,5125:4,5123:2,5121:1}; q={}
    def b(i): a=g['accessors'][i]; return a['count']*sz[a['type']]*by[a['componentType']]
    for m in g['meshes']:
        for p in m['primitives']:
            for k,i in p['attributes'].items(): q['fermo '+k]=q.get('fermo '+k,0)+b(i)
            q['indici']=q.get('indici',0)+b(p['indices'])
            for t in p.get('targets',[]):
                for k,i in t.items(): q['pose '+k]=q.get('pose '+k,0)+b(i)
    print(os.path.basename(f),round(len(d)/1e6,1),'MB pose',len(g['meshes'][0]['primitives'][0].get('targets',[])),{k:round(v/1e6,1) for k,v in q.items() if v>2e5})
