"""Картинки для дизайна (иконки без плашек, фото услуг, приветствие, баннеры) через kie.ai.
Запуск из папки tools/icons: KIE_API_KEY=... python3 gen_design.py [имена через запятую]. Ключ нигде не сохраняется."""
import json, os, sys, time, urllib.request
KEY=os.environ["KIE_API_KEY"]; API="https://api.kie.ai/api/v1/jobs/"
cfg=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"design-prompts.json"),encoding="utf-8"))
names=sys.argv[1].split(",") if len(sys.argv)>1 else list(cfg["jobs"])
def call(url, body=None):
    req=urllib.request.Request(url,data=json.dumps(body).encode() if body else None,headers={"Authorization":"Bearer "+KEY,"Content-Type":"application/json"})
    with urllib.request.urlopen(req,timeout=60) as r: return json.loads(r.read().decode())
os.makedirs("out",exist_ok=True); tasks={}
for n in names:
    kind,ar,p=cfg["jobs"][n]
    prompt=p+". "+cfg["icon_style"] if kind=="icon" else p
    for attempt in range(5):
        r=call(API+"createTask",{"model":"nano-banana-2","input":{"prompt":prompt,"aspect_ratio":ar,"resolution":"2K" if kind!="icon" else "1K","output_format":"png","google_search":False,"image_input":[]}})
        if r.get("code")==429: time.sleep(10); continue
        break
    if r.get("code")!=200: print("ERR",n,r.get("code"),r.get("msg")); continue
    tasks[n]=r["data"]["taskId"]; time.sleep(1.5)
done={}; t0=time.time()
while tasks.keys()-done.keys() and time.time()-t0<1200:
    time.sleep(8)
    for n,tid in tasks.items():
        if n in done: continue
        d=call(API+"recordInfo?taskId="+tid).get("data") or {}
        st=str(d.get("state") or "").lower()
        if st=="success":
            rj=d.get("resultJson"); rj=json.loads(rj) if isinstance(rj,str) else (rj or {})
            u=rj.get("resultUrls") or []
            if u: urllib.request.urlretrieve(u[0],"out/%s.png"%n)
            done[n]="ok" if u else "nourl"
        elif st in("fail","failed"): done[n]="fail "+str(d.get("failMsg"))[:200]
print(json.dumps(done,ensure_ascii=False))
