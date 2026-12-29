"""USDA FoodData Central public domain source -> compact personal app index."""
import csv, io, json, math, re, sys, zipfile
from collections import defaultdict
from pathlib import Path
def rows(z,name):
 p=next(n for n in z.namelist() if n.endswith('/'+name))
 with z.open(p) as f: yield from csv.DictReader(io.TextIOWrapper(f,encoding='utf-8-sig'))
def number(x):
 try:
  v=float(x)
  return round(v,3) if math.isfinite(v) and v>=0 else None
 except (TypeError,ValueError): return None
def portions(a):
 seen=set(); out=[]
 for name,weight in a:
  name=re.sub(r'\s+',' ',str(name)).strip()
  w=number(weight)
  if not name or w is None or w<=0 or 'guideline' in name.lower() or name.lower()=='racc' or (name,w) in seen: continue
  seen.add((name,w));out.append([name[:100],w])
 return out[:12]
foods=[]
def add(key,desc,kind,ns,ps):
 energy=next((ns[i] for i in [1008,2048,2047] if ns.get(i) is not None),None)
 values=[energy,*[ns.get(i) for i in [1003,1005,1004]]]
 if not desc or any(v is None for v in values):return
 if energy>1000 or any(v>110 for v in values[1:]):return
 foods.append([int(key),desc,kind,*values,portions(ps)])
with zipfile.ZipFile(sys.argv[1]) as z:
 nutrients=defaultdict(dict);ps=defaultdict(list)
 for r in rows(z,'food_nutrient.csv'):
  k=int(r['nutrient_id'])
  if k in [1008,1003,1004,1005,2047,2048]:
   v=number(r['amount'])
   if v is not None:nutrients[r['fdc_id']].setdefault(k,v)
 units={r['id']:r['name'] for r in rows(z,'measure_unit.csv')}
 for r in rows(z,'food_portion.csv'):
  unit=units.get(r['measure_unit_id'],'')
  name=r['portion_description'] or ' '.join(x for x in [r['amount'],unit if unit!='undetermined' else '',r['modifier']] if x)
  ps[r['fdc_id']].append((name,r['gram_weight']))
 for r in rows(z,'food.csv'):
  add(r['fdc_id'],r['description'],'SR Legacy',nutrients[r['fdc_id']],ps[r['fdc_id']])
for path,kind in [(sys.argv[2],'Survey Foods'),(sys.argv[3],'Foundation')]:
 with zipfile.ZipFile(path) as z:d=json.loads(z.read(next(n for n in z.namelist() if n.endswith('.json'))))
 for f in next(iter(d.values())):
  ns={n['nutrient']['id']:number(n.get('amount')) for n in f.get('foodNutrients',[]) if 'nutrient' in n}
  ps=[]
  for p in f.get('foodPortions',[]):
   unit=p.get('measureUnit',{}).get('name','')
   label=p.get('portionDescription') or ' '.join(str(x) for x in [p.get('amount',''),unit if unit!='undetermined' else '',p.get('modifier','')] if x)
   ps.append((label,p.get('gramWeight')))
  add(f['fdcId'],f['description'],kind,ns,ps)
foods.sort(key=lambda f:(f[1].lower(),f[0]))
assert len({r[0] for r in foods})==len(foods) and len(foods)>10000
out=Path('foods.json');out.write_text(json.dumps(foods,separators=(',',':'),ensure_ascii=False),encoding='utf-8')
print(len(foods),out.stat().st_size)
for q in ['Chicken, broilers or fryers, breast, meat only, cooked, roasted','Bananas, raw','Milk, NFS']:
 print(next((r for r in foods if r[1]==q),None))
