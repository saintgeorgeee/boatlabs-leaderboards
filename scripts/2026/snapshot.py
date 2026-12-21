"""Rebuild the frozen recap with Python, SciPy and NumPy.
Run python scripts/2026/snapshot.py .leaderboard-cache.json before locking the final snapshot.
"""
import sys, statistics, collections
from pathlib import Path
from scipy.stats import rankdata
import json,collections as c,math
d=json.load(open(sys.argv[1]));b=d['builders'];s=d['snapshot']
owner={x['command']:b['profiles'].get(x['owner'],{}).get('name') or x['owner'] for x in b['tracks']}
tracks=c.defaultdict(list); by=c.defaultdict(lambda:c.defaultdict(list)); love=c.defaultdict(lambda:c.defaultdict(list))
for r in s['performances']:
 r['ms']=round(1000*sum(float(x)*60**i for i,x in enumerate(reversed(r['time'].split(':')))))
 tracks[r['trackId']].append(r)
catalog=c.Counter()
for rs in tracks.values():
 rs.sort(key=lambda r:r['position']);o=owner[rs[0]['commandName']];catalog[o]+=1
 seen=set();un=[]
 for r in rs:
  p=r['player']
  if p in seen:continue
  seen.add(p);by[p][o].append(r)
  for a in un[-3:]:
   gap=r['ms']-a['ms'];diff=r['position']-a['position']
   if diff>3:continue
   bonus=1+{2:.15,3:.08}.get(r['position'],0)+.1*max(0,1-gap/rs[0]['ms']/.005)
   love[p][a['player']].append(([0,1,.3,.1][diff]*bonus,diff,a['position']))
  un.append(r)

# Adaptive reciprocal matching and leaderboard buddies
import statistics as st,itertools,numpy as np
from scipy.optimize import milp,LinearConstraint,Bounds
from scipy.sparse import coo_matrix
R=c.defaultdict(list);D=c.defaultdict(dict)
for x in s['performances']:
 p=x['player'];R[p].append(x);k=x['trackId'];D[p][k]=min(x['position'],D[p].get(k,21))
names=sorted(p for p in R if len(D[p])>=5)
def hist(l):return {k:n/len(l) for k,n in c.Counter(l).items()}
def stats(p):
 r=R[p];t=[tracks[x['trackId']][0]['ms'] for x in r]
 return [sum(x['points'] for x in r),len(r),hist([sum(x['position']>i for i in [1,3,10]) for x in r]),hist([x['difficulty'] for x in r]),.005+st.median(max(0,x['ms']/u-1) for x,u in zip(r,t)),hist([sum(u>=i for i in [30000,60000,120000,180000]) for u in t]),0,set(by[p]),math.log1p(sum(x['position']==1 for x in r))]
P={p:stats(p) for p in names}
def sim(a,b):
 if isinstance(a,dict):return sum(min(a[k],b.get(k,0)) for k in a)
 if isinstance(a,set):return len(a&b)/len(a|b)
 return min(a,b)/max(a,b) if max(a,b) else 1
B=c.defaultdict(list);E=[];S=[]
lo=np.array([10,10,5,10,10,10,40,3,2]);hi=np.array([15,10,10,15,15,10,15,5,5])
for i,j in itertools.combinations(range(len(names)),2):
 p,q=names[i],names[j];a,b=D[p],D[q];g=[a[k]-b[k] for k in a.keys()&b.keys()];n=len(g);m=min(P[p][1],P[q][1])
 if n==0 and m<10:continue
 align=0
 if n:
  pr=2*n/(len(a)+len(b));cl=1-sum(map(abs,g))/(19*n);bal=2*min(sum(x>0 for x in g),sum(x<0 for x in g))/n
  sc=(65*pr+25*cl+10*bal)*n/(n+3)
  B[p].append((sc,q,n));B[q].append((sc,p,n));align=pr*cl
 f=list(map(sim,P[p],P[q]));f[6]=align
 w=lo+(hi-lo)*min(1,(m-5)/25)
 E.append((i,j));S.append(w@f)
N=len(names);M=len(E)
A=coo_matrix((np.ones(M*3),(np.array([(i,j,N) for i,j in E]).flatten(),np.repeat(np.arange(M),3))),shape=(N+1,M)).tocsc()
sol=milp(-np.round(np.array(S)*10000),integrality=np.ones(M),bounds=Bounds(0,1),constraints=LinearConstraint(A,np.r_[np.zeros(N),N//2],np.r_[np.ones(N),N//2]),options={'mip_rel_gap':0})
T={}
for k in np.flatnonzero(sol.x>.5):
 p,q=map(names.__getitem__,E[k]);T[p]=q;T[q]=p
L={p:max(love[p],key=lambda q:sum(x[0] for x in love[p][q])) for p in names if love[p]}
for p in names:B[p].sort(reverse=True)

# Fought tracks: percentile scores for adjacent gaps, field density and opponent strength.
ts=collections.defaultdict(list);tt=collections.Counter()
for r in s['performances']:
 r['ms']=round(1000*sum(float(x)*60**i for i,x in enumerate(reversed(r['time'].split(':')))))
 ts[r['trackId']].append(r);tt[r['player']]+=r['points']
rows=[]
for t,rs in ts.items():
 rs.sort(key=lambda r:r['position'])
 if len(rs)<2:continue
 base=rs[0]['ms']
 gaps=[(y['ms']-x['ms'])/base for x,y in zip(rs,rs[1:])]
 density=statistics.median(gaps)
 for i,r in enumerate(rs):
  adj=rs[max(i-1,0):i]+rs[i+1:i+2]
  near=statistics.mean(abs(a['ms']-r['ms'])/base for a in adj)
  power=statistics.mean(math.log1p(tt[a['player']]-a['points']) for a in adj)
  rows.append((r,adj,near,density,power,len(rs)))
def pct(j,sign):return (rankdata([sign*a[j] for a in rows])-1)/(len(rows)-1)
x,y,z=pct(2,-1),pct(3,-1),pct(4,1)
assert sol.success
similarity = {}
for k in np.flatnonzero(sol.x > .5):
    for i in E[k]:
        similarity[names[i]] = round(float(S[k]), 2)
fights = c.defaultdict(list)
for k,(r,adj,*_) in enumerate(rows):
    pos = r['position']
    grade = np.interp(pos,[1,2,3,4,5,10,15,20],[100,95,88,75,65,30,12,0])
    score = .4*grade + 30*x[k] + 15*y[k] + 15*z[k]
    fights[r['player']].append((score,r['track'],pos,r['time']))
drivers = {}
for p in names:
    places = sorted(D[p].values())
    cutoff = places[max(5,math.ceil(len(places)/4))-1]
    best = {}
    for score,track,pos,time in sorted(fights[p],reverse=True):
        if pos <= cutoff and pos == min(a['position'] for a in R[p] if a['track']==track):
            best.setdefault(track,[track,pos,time])
    t,l = T.get(p), L.get(p)
    buddy = None
    if B[p]:
        top = B[p][0]
        if top[1] in (l,t):
            top = next((v for v in B[p] if v[1] not in (l,t) and v[0]>=top[0]*.9 and v[2]>=2),top)
        buddy = top[1:]
    drivers[p] = dict(rank=sum(v>=tt[p] for v in tt.values()),
        results=[sum(v<=n for v in places) for n in (1,3,10,20)],
        tracks=list(best.values())[:3],buddy=buddy,
        love=[l,sum(x[1]==1 for x in love[p][l]),len(love[p][l]),
              sum(x[1]==2 for x in love[p][l]),sum(x[1]==3 for x in love[p][l]),
              sum(x[1]==1 and x[2]==1 for x in love[p][l])] if l else None,
        twin=[t,similarity[p]] if t else None)
data=dict(date=s['fetchedAt'][:10],total=len(tt),drivers=drivers)
Path(__file__).with_name('report.json').write_text(json.dumps(data,separators=(',',':'))+'\n')
print(len(drivers),drivers.get('SaintGeorgee'))
