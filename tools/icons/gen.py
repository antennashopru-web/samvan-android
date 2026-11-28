"""Иконки SAMVAN через kie.ai (модель nano-banana-2). Запускается в GitHub Actions (workflow «Иконки kie.ai»).
Ключ берётся из секрета KIE_API_KEY и нигде не сохраняется. Результат: папка out/ (скачать как артефакт).
Аргумент: имена иконок через запятую или "all"."""
import json, os, sys, time, urllib.request

KEY = os.environ["KIE_API_KEY"]
API = "https://api.kie.ai/api/v1/jobs/"
cfg = json.load(open(os.path.join(os.path.dirname(__file__), "prompts.json"), encoding="utf-8"))
want = sys.argv[1] if len(sys.argv) > 1 else "all"
names = list(cfg["icons"]) if want in ("", "all") else [x.strip() for x in want.split(",") if x.strip() in cfg["icons"]]

def call(url, body=None):
    req = urllib.request.Request(url, data=json.dumps(body).encode() if body else None,
        headers={"Authorization": "Bearer " + KEY, "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode())

def urls_of(d):
    rj = d.get("resultJson")
    if isinstance(rj, str):
        try: rj = json.loads(rj)
        except Exception: rj = {}
    rj = rj or {}
    return rj.get("resultUrls") or rj.get("result_urls") or d.get("resultUrls") or []

os.makedirs("out", exist_ok=True)
tasks = {}
for n in names:
    prompt = cfg["icons"][n] + ". " + cfg["style"]
    r = call(API + "createTask", {"model": "nano-banana-2", "input": {
        "prompt": prompt, "aspect_ratio": "1:1", "resolution": "1K", "output_format": "png", "google_search": False, "image_input": []}})
    if r.get("code") != 200:
        print("ОШИБКА", n, r.get("code"), r.get("msg")); continue
    tasks[n] = r["data"]["taskId"]; print("задача", n, tasks[n])
done, t0 = {}, time.time()
while tasks.keys() - done.keys() and time.time() - t0 < 1200:
    time.sleep(8)
    for n, tid in tasks.items():
        if n in done: continue
        r = call(API + "recordInfo?taskId=" + tid)
        d = r.get("data") or {}
        st = str(d.get("state") or d.get("status") or "").lower()
        if st in ("success", "completed", "succeeded"):
            u = urls_of(d)
            for i, url in enumerate(u):
                urllib.request.urlretrieve(url, "out/%s%s.png" % (n, "" if i == 0 else "-%d" % i))
            done[n] = "ok" if u else "нет ссылки: " + json.dumps(d)[:300]
            print(n, done[n])
        elif st in ("fail", "failed", "error"):
            done[n] = "ошибка: " + str(d.get("failMsg") or d)[:300]; print(n, done[n])
print(json.dumps(done, ensure_ascii=False, indent=1))
