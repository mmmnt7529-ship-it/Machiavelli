import json,urllib.request,time,datetime
# bonus shares Yahoo does not back-adjust: price before the date is divided
ADJ={"EFID":("2026-09-20",1.5),"JUFO":("2026-07-28",1.25)}
out={};left="ETEL EFID FWRY JUFO GBCO".split();t0=time.time()
while left and time.time()-t0<50:
    s=left.pop(0)
    try:
        y=json.load(urllib.request.urlopen(urllib.request.Request(f"https://query1.finance.yahoo.com/v8/finance/chart/{s}.CA?range=2y&interval=1d",headers={"User-Agent":"Mozilla/5.0"}),timeout=15))["chart"]["result"][0]
        q=[(datetime.datetime.utcfromtimestamp(a).date().isoformat(),b) for a,b in zip(y["timestamp"],y["indicators"]["quote"][0]["close"]) if b]
        if s in ADJ: d,k=ADJ[s];q=[(a,b/k if a<d else b) for a,b in q]
        i=max(i for i,x in enumerate(q) if x[0]<"2026");q=q[i:]
        assert q[-1][0]=="2026-12-24"
        j=max(abs(b[1]/a[1]-1) for a,b in zip(q,q[1:]));b0=q[0][1]
        out[s]=[round(x[1]/b0,4) for x in q];v=out[s];out[s]=[v[0]]+[sorted(v[i-1:i+2])[1] for i in range(1,len(v)-1)]+[v[-1]];print(s,"ytd %.2f"%(100*(q[-1][1]/b0-1)),"maxjump %.3f"%j,"min/max",min(out[s]),max(out[s]),len(q))
    except Exception as e: left.append(s)
    time.sleep(2)
print("left",left);json.dump(out,open("series.json","w"))
