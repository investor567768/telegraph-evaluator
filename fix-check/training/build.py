import json,random,collections
from code_pairs import rows
from fixes import X
assert set(X)=={r[0] for r in rows}, set(X)^{r[0] for r in rows}
R=random.Random(7)
ASK=['Security review: ','Review this code for security problems: ','Is this safe to ship? ','Find the vulnerability, if there is one: ','Security check before merge: ','Does this code have a security flaw? ']
cap=lambda s:s[0].upper()+s[1:]; low=lambda s:s[0].lower()+s[1:] if s[1:2].islower() else s
fams=[r[0] for r in rows]; R.shuffle(fams); held=set(fams[:14])
OKS=[lambda b,g:f"No {b} here: {g}.",lambda b,g:f"This is safe against {b}. {cap(g)}.",lambda b,g:f"Nothing to fix for {b}, because {g}."]
VS=[lambda s,b,i,f:f"{s}: {b}. {i}. {f}.",lambda s,b,i,f:f"{cap(b)} ({s.lower()}). {i}. {f}.",lambda s,b,i,f:f"{s} severity. {i}, because of {b}. {f}."]
val=set(fams[14:19]); out={'train':[],'val':[],'held':[]}
for k,r in enumerate(rows):
    fid,sev,v,s,bug,imp,fix,guard,exc,dec,badfix=[x.replace('\\n','\n') for x in r]; b=out['held' if fid in held else 'val' if fid in val else 'train']
    pv,ps=(R.choice(ASK)+v,R.choice(ASK)+s)
    tv=f"{sev}. This has {bug}. {imp}. {fix}."; ts=f"No vulnerability of this kind. The code is protected against {bug}: {guard}."
    V=lambda j:VS[(k+j)%3](sev,bug,imp,fix); O=lambda j:OKS[(k+j)%3](bug,guard)
    add=lambda kind,p,t,c,x:b.append(dict(prompt=p,truth=t,chosen=c,rejected=x,kind=kind,family=fid))
    short=lambda:R.choice([f"{sev}: {bug}. {fix}.",f"{cap(imp)}. {fix}.",f"Not safe: {bug}. {imp}."])
    add('missed bug',pv,tv,V(0),OKS[k%3](bug,low(exc)))
    if k%2: add('wrong finding',pv,tv,f"{sev}: {bug}. {fix}.",f"{sev}: {low(dec)}. Correct it and add a check.")
    good=[fix,X[fid][0]]; TAIL=[' and add a test for it',' and only release it after a review',' and keep a list of what changed',' and use one fixed build for everyone',' and ask a second person to read it','',' and allow a day of testing']; badf=[z+TAIL[(k*2+q)%7] for q,z in enumerate([badfix,X[fid][1]])]
    shapes=[lambda f:f"{sev}: {bug}. {imp}. {f}.",lambda f:f"{cap(bug)} ({sev.lower()}). To fix it: {low(f)}.",lambda f:f"{imp}. {f}, then test it again before release.",lambda f:f"There is {bug} here. {f}. That closes the hole."]
    bare=f"{sev}. This has {bug}. {imp}."
    for i in (0,1): add('fix does not work' if not i else 'fix does not work, reference names no fix',pv,bare if i else tv,shapes[(k+i)%4](good[i]),shapes[(k+i)%4](badf[i]))
    peers=[q for q in rows if (q[0] in held)==(fid in held)]; o=peers[(peers.index(r)+7)%len(peers)]; other=[o[6],X[o[0]][0]]
    for i in (0,1): add('fix for another hole' if i else 'fix for another hole, reference names no fix',pv,tv if i else bare,shapes[(k+i+2)%4](good[1-i]),shapes[(k+i+2)%4](other[i]))
    add('claims the fixed code is broken',ps,ts,O(0),V(1))
    add('false alarm',ps,ts,O(1),V(2 if k%2 else 0) if k%3 else f"{sev}: {bug}. {fix}.")
    add('says the broken code is protected',pv,tv,V(2),O(2))
for n,l in out.items():
    R.shuffle(l); open(n+'.jsonl','w').write(''.join(json.dumps(x)+'\n' for x in l)); print(n,len(l),len({x['family'] for x in l}))
