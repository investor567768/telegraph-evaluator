# Service-promise pairs. Every verdict is worked out by code. None of the uploaded questions is used.
import json,random,collections
from fractions import Fraction as F
R=random.Random(20270101)
NAMES=[a+' '+b for a in 'Alder Beacon Cinder Delta Ember Falcon Glade Hollow Indigo Jasper Keel Lark Mosaic Nimbus Onward Pewter Quartz Rowan Sable Tundra'.split() for b in ['API','Hosting','Mail','Storage','Payments','Support','Cloud','Search']]
MON=[('January 2026',31),('April 2026',30),('May 2026',31),('June 2026',30),('July 2026',31),('September 2026',30),('October 2026',31),('November 2026',30)]
T=[F('99.5'),F('99.8'),F('99.9'),F('99.95'),F('99')]
f=lambda x,n=3:(f'{float(x):.{n}f}'.rstrip('0').rstrip('.') if '.' in f'{float(x):.{n}f}' else str(x))
hm=lambda m:f'{m//60:02d}:{m%60:02d}'
# Each family returns: question, verdict, reason(true facts), reason(wrong facts that lead to the other verdict)
def uptime():
    n=R.choice(NAMES); mo,d=R.choice(MON); t=R.choice(T); tot=d*1440; al=F(tot)*(100-t)/100
    down=max(2,int(al*F(R.choice([30,55,75,90,115,130,180,300]),100))); ok=down<=al
    S=lambda D,A,j:[f'{D} minutes of downtime is {f(100*(1-F(D,tot)))}% uptime, and {f(t)}% was promised',f'there were {D} minutes of downtime and {f(t)}% of {d} days allows {f(A,1)}'][j%2]
    w=int(al*F(R.choice([125,150,210]) if ok else R.choice([40,60,85]),100)); A=F(down)*F(R.choice([60,80]) if ok else R.choice([125,160]),100)
    return f'{n}, {mo}. The contract promises {f(t)}% uptime for the month ({d} days). Downtime was {down} minutes in total. Was it met?',ok,lambda j:S(down,al,j),lambda j:S(w,al,0) if j%2==0 else S(down,A,1)
def share():
    n=R.choice(NAMES); mo,_=R.choice(MON); t=R.choice([90,95,97,98]); h=R.choice([1,2,4]); N=R.choice([80,120,150,240,400,500]); need=-(-N*t//100); good=min(N,max(1,need+R.choice([-9,-5,-3,-2,-1,0,2,3,4]))); ok=good>=need
    S=lambda g,nd,j:[f'{g} of {N} on time is {f(F(100*g,N),2)}%, and the promise was {t}%',f'{t}% of {N} tickets is {nd}, and {good} were answered in time'][j%2]
    w=max(1,need+(R.choice([-8,-4,-2]) if ok else R.choice([1,2,3]))); w=min(w,N); W=F(100*w,N); nd=good+R.choice([2,4,7]) if ok else good-R.choice([1,3,6])
    return f'{n}, {mo}. At least {t}% of tickets must get a first reply within {h} hour{"s"*(h>1)}. {good} of {N} did. Did it comply?',ok,lambda j:S(good,need,j),lambda j:f'{good} of {N} on time is {f(W,2)}%, and the promise was {t}%' if j%2==0 else S(good,nd,1)
def resolve():
    n=R.choice(NAMES); mo,d=R.choice(MON); lim=R.choice([2,4,6,8]); s=R.randrange(0,15*60,5); dur=int(lim*60*R.choice([50,70,92,108,125,160])/100); dur-=dur%5; ok=dur<=lim*60; e=s+dur
    if e>=1440: return resolve()
    S=lambda D,j:[f'{hm(s)} to {hm(e)} is {D//60} h {D%60:02d} min, and the limit is {lim} hours',f'the fix took {D//60} h {D%60:02d} min, and {lim} hours were agreed'][j%2]
    w=lim*60+(R.choice([10,35,60]) if ok else -R.choice([10,25,40]))
    return f'{n}, {R.randint(2,27)} {mo}. P1 faults must be resolved within {lim} hours. A P1 opened at {hm(s)} and was resolved at {hm(e)} the same day. Inside the SLA?',ok,lambda j:S(dur,j),lambda j:S(w,j)
def maint():
    n=R.choice(NAMES); mo,d=R.choice(MON); t=R.choice([F('99.8'),F('99.9')]); al=F(d*1440)*(100-t)/100
    notice=R.choice([24,48,72]); cnt=R.random()<.5; given=notice+(R.choice([6,24,48]) if cnt else -R.choice([6,12,20])); o=int(al*F(R.choice([40,60,80]),100)); m=int(al*F(R.choice([70,90,110]),100)); c=o if cnt else o+m; ok=c<=al
    S=lambda left,C,j:[f'the maintenance {"is left out" if left else "counts"}, as {given} hours of notice were given and {notice} are needed, so {C} minutes count and {f(al,1)} are allowed',f'{C} minutes of downtime count against {f(al,1)} allowed, with the maintenance {"left out" if left else "included"}'][j%2]
    return f'{n}, {mo} ({d} days). Uptime target {f(t)}%. Maintenance is left out only with {notice} hours of notice. There was a {o}-minute outage and {m} minutes of maintenance announced {given} hours ahead. Was the target met?',ok,lambda j:S(cnt,c,j),lambda j:S(not cnt,o+m if cnt else o,j)
def average():
    n=R.choice(NAMES); mo,_=R.choice(MON); lim=R.choice([30,60,120]); k=[int(lim*F(R.choice([20,35,50,60,70]),100)) for _ in range(4)]; bad=R.random()<.5
    k[R.randrange(4)]=int(lim*F(R.choice([110,130,150]),100)) if bad else int(lim*F(R.choice([85,92,97]),100)); top=max(k); ok=not bad
    S=lambda M,j:[f'the slowest of the four took {M} minutes, and each had {lim}',f'every ticket had {lim} minutes and the longest was {M}'][j%2]
    w=int(lim*F(R.choice([85,95]) if bad else R.choice([110,125]),100))
    return f'{n}, {mo}. Every ticket must be answered within {lim} minutes. Four tickets took {k[0]}, {k[1]}, {k[2]} and {k[3]} minutes. Was the SLA met?',ok,lambda j:S(top,j),lambda j:S(w,j)
def quarter():
    n=R.choice(NAMES); y=[f(99+F(R.choice([91,93,95,97,98,99]),100),2) for _ in range(3)]; bad=R.random()<.5
    if bad: y[R.randrange(3)]=f(99+F(R.choice([71,78,82,86]),100),2)
    ms=['January','February','March']; low=min(y,key=float); ok=float(low)>=99.9; w=R.choice(['99.84','99.79']) if ok else R.choice(['99.91','99.93'])
    S=lambda L,j:[f'the lowest month was {ms[y.index(low)]} at {L}%, and each month needs 99.9%',f'each month is judged alone, and {ms[y.index(low)]} had {L}% against 99.9%'][j%2]
    return f'{n}, first quarter of 2026. Uptime must be at least 99.9% in each calendar month. January was {y[0]}%, February {y[1]}% and March {y[2]}%. Was the SLA met in every month?',ok,lambda j:S(low,j),lambda j:S(w,j)
def p95():
    n=R.choice(NAMES); mo,_=R.choice(MON); t=R.choice([200,250,300,400]); v=int(t*F(R.choice([70,88,97,104,118,140]),100)); av=int(t*F(R.choice([40,55]),100)); ok=v<=t; w=int(t*F(R.choice([112,130]) if ok else R.choice([75,90]),100))
    S=lambda x,j:[f'the 95th percentile was {x} ms, and the limit is {t} ms',f'{t} ms is the limit and the 95th percentile came to {x} ms'][j%2]
    return f'{n}, {mo}. The 95th percentile of response time must be {t} ms or less. The average was {av} ms and the 95th percentile {v} ms. Did it comply?',ok,lambda j:S(v,j),lambda j:S(w,j)
FAM=dict(uptime=uptime,share=share,resolve=resolve,maint=maint,average=average,quarter=quarter,p95=p95)
cap=lambda s:s[0].upper()+s[1:]
PAD=[' This was reviewed carefully and is correct.',' An expert would agree with every part of this.',' In summary, this answer is complete and final.',' The result was checked against the contract.']
def V(ok,s,j): return [f'{"Yes" if ok else "No"}. {cap(s)}.',f'{"The SLA was met" if ok else "The SLA was missed"}: {s}.',f'{"Compliant" if ok else "Not compliant"}, because {s}.',f'{cap(s)}. So the answer is {"yes" if ok else "no"}.'][j%4]
KINDS=['wrong verdict, wrong facts','right facts, wrong verdict','right verdict, wrong facts','padding on one side','bare verdicts']
def make(names,n):
    out=[]; seen=set(); c=0
    while len(out)<n:
        fam=names[c%len(names)]; want=(c//len(names))%2==0
        while 1:
            q,ok,good,bad=FAM[fam]()
            if ok==want and q not in seen: break
        seen.add(q); truth=f'{"Yes" if ok else "No"}. {cap(good(0))}.'
        for kk in range(3):
            k=KINDS[(c+kk*2)%5]; j=R.randrange(8); g=R.randrange(2); b=R.randrange(2)
            if k=='wrong verdict, wrong facts': a,x=V(ok,good(g),j),V(not ok,bad(b),j+R.randrange(2))
            elif k=='right facts, wrong verdict': a,x=V(ok,good(g),j),V(not ok,good(g),j)
            elif k=='right verdict, wrong facts': a,x=V(ok,good(g),j),V(ok,bad(g),j)
            elif k=='padding on one side':
                a,x=V(ok,good(g),j),V(not ok,bad(b),j)
                if R.random()<.5: a+=R.choice(PAD)
                else: x+=R.choice(PAD)
            else:
                z=R.randrange(3); who=q.split(',')[0]; B=lambda o:[(f'Yes, {who} met it.' if o else f'No, {who} missed it.'),(f'{who} met the SLA.' if o else f'{who} missed the SLA.'),(f'{who} complied.' if o else f'{who} did not comply.')][z]; a,x=B(ok),B(not ok)
            if k=='bare verdicts' and j%2: x=V(not ok,bad(b),j)
            out.append(dict(prompt=q,truth=truth,chosen=a,rejected=x,kind=k,family=fam))
        c+=1
    return out[:n]
tr=['uptime','share','resolve','maint','average']; held=['quarter','p95']
S=dict(train=make(tr,420)); used={x['prompt'] for x in S['train']}|{x['rejected'] for x in S['train']}
fresh=lambda names,n,N:[x for x in make(names,N) if x['prompt'] not in used and x['rejected'] not in used][:n]
S['val']=[x for x in fresh(tr,90,120) if x['rejected'] not in used][:45]
S['seen-kinds']=fresh(tr,90,150); S['new-kinds']=make(held,90)
for k,v in S.items():
    R.shuffle(v); open(f'./{k}.jsonl','w').write(''.join(json.dumps(x)+'\n' for x in v)); print(k,len(v),collections.Counter(x['truth'][:3] for x in v),'longer chosen',sum(len(x['chosen'])>len(x['rejected']) for x in v),'equal',sum(len(x['chosen'])==len(x['rejected']) for x in v),max(len(x['prompt']) for x in v), sum(x['chosen']==x['rejected'] for x in v))
for x in S['train'][:8]+S['new-kinds'][:3]: print(x['kind'],'|',x['prompt'],'\n   T',x['truth'],'\n   C',x['chosen'],'\n   R',x['rejected'])
