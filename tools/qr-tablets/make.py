"""Таблички с QR-кодом для номеров SAMVAN (по одной на страницу A6).

Запуск: pip install qrcode && python3 make.py 1-40  (или список: 101 102 103 201 …)
Получится tablets.html; в Chrome «Печать → Сохранить как PDF», формат A6, поля «нет».
QR ведёт на https://samvan.online/r/<номер>: приложение SAMVAN (кнопка «Сканировать»)
подставляет номер комнаты в заказы и заявки.
"""
import sys, qrcode

def rooms(args):
    out = []
    for a in args or ["1-40"]:
        if "-" in a and a.replace("-", "").isdigit():
            x, y = map(int, a.split("-")); out += [str(i) for i in range(x, y + 1)]
        else:
            out.append(a)
    return out

def qr_svg(text):
    q = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, border=0)
    q.add_data(text); q.make(fit=True)
    m = q.get_matrix(); n = len(m)
    d = "".join(f"M{x} {y}h1v1h-1z" for y, row in enumerate(m) for x, v in enumerate(row) if v)
    return f'<svg viewBox="0 0 {n} {n}" shape-rendering="crispEdges"><path d="{d}" fill="#111"/></svg>'

LOGO = '<svg viewBox="0 0 100 100"><rect width="100" height="100" rx="26" fill="#FF5A1F"/><path d="M29 54 A21 21 0 0 1 71 54 Z" fill="#fff"/><path d="M20 67 q7.5 -6 15 0 t15 0 t15 0 t15 0" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M30 80 q5 -4.5 10 0 t10 0 t10 0 t10 0" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/></svg>'

CSS = """
@page { size: 105mm 148mm; margin: 0; }
* { box-sizing: border-box; margin: 0; }
body { font-family: "Golos Text", Inter, Roboto, "Noto Sans Armenian", sans-serif; color: #111; background: #fff; }
.t { width: 105mm; height: 148mm; padding: 7mm; page-break-after: always; display: flex; flex-direction: column; background: #ecece8; }
.card { flex: 1; background: #fff; border-radius: 7mm; padding: 6mm 6mm 5mm; display: flex; flex-direction: column; align-items: center; text-align: center; }
.logo { display: flex; align-items: center; gap: 2.4mm; font-weight: 700; letter-spacing: .08em; font-size: 4.2mm; align-self: flex-start; }
.logo svg { width: 8mm; height: 8mm; }
.eb { margin-top: 5mm; font-size: 2.8mm; font-weight: 600; letter-spacing: .16em; text-transform: uppercase; color: #FF5A1F; }
.no { font-size: 17mm; font-weight: 800; line-height: 1; letter-spacing: -.04em; margin-top: 1mm; }
.qr { width: 42mm; height: 42mm; margin: 4.5mm 0 3.5mm; padding: 3mm; border-radius: 4mm; border: .5mm solid #e0e0db; }
.qr svg { width: 100%; height: 100%; display: block; }
.h { font-size: 4.3mm; font-weight: 700; letter-spacing: -.02em; line-height: 1.15; }
.p { font-size: 2.9mm; color: #6b6b6b; margin-top: 1.4mm; line-height: 1.35; }
.p b { color: #111; }
.alt { font-size: 2.5mm; color: #6b6b6b; margin-top: 2mm; line-height: 1.35; }
.foot { margin-top: auto; width: 100%; display: flex; justify-content: space-between; align-items: center; background: #111; color: #f6f6f3; border-radius: 4mm; padding: 2.6mm 3.6mm; font-size: 2.8mm; }
.foot b { color: #ff8a5b; font-size: 3.2mm; }
"""

def tablet(no):
    return f"""<section class="t"><div class="card">
<div class="logo">{LOGO}SAMVAN</div>
<p class="eb">Номер · Room · Համար</p><p class="no">{no}</p>
<div class="qr">{qr_svg("https://samvan.online/r/" + no)}</div>
<p class="h">Заказ в номер и сервис</p>
<p class="p">Откройте приложение SAMVAN и нажмите <b>«Сканировать»</b>: уборка, полотенца, будильник, завтрак — номер комнаты подставится сам.</p>
<p class="alt">Scan in the SAMVAN app · Սկանավորեք SAMVAN հավելվածում</p>
<div class="foot"><span>Ресепшен 24/7</span><b>+7 (981) 021-61-61</b></div>
</div></section>"""

if __name__ == "__main__":
    nums = rooms(sys.argv[1:])
    html = '<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>SAMVAN — таблички QR</title><style>' + CSS + "</style></head><body>" + "".join(tablet(n) for n in nums) + "</body></html>"
    open("tablets.html", "w", encoding="utf-8").write(html)
    print("tablets.html:", len(nums), "табличек")
