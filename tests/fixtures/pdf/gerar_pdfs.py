import sys, textwrap
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
fx = sys.argv[1]; out = sys.argv[2]
def pdf(nome, cab_linhas, corpo_txt, destino):
    c = canvas.Canvas(destino, pagesize=A4)
    W, H = A4
    def cab():
        y = H - 40
        for l in cab_linhas:
            c.setFont('Helvetica-Bold', 10); c.drawString(40, y, l); y -= 14
        return y - 6
    y0 = cab()
    colw = (W - 100) / 2
    xs = [40, 40 + colw + 20]
    col = 0; y = y0
    linhas = []
    for par in corpo_txt.split('\n'):
        if not par.strip(): linhas.append(''); continue
        linhas += textwrap.wrap(par, 52) or ['']
    for l in linhas:
        if y < 50:
            col += 1; y = y0
            if col > 1:
                c.showPage(); y0 = cab(); y = y0; col = 0
        c.setFont('Helvetica', 8.5); c.drawString(xs[col], y, l); y -= 11
    c.save()
for n in ['doema','dou','domslz','tcema']:
    t = open(f'{fx}/{n}.txt', encoding='utf-8').read().split('\n')
    k = {'doema':2,'dou':3,'domslz':1,'tcema':2}[n]
    pdf(n, t[:k], '\n'.join(t[k:]), f'{out}/{n}_edicao.pdf')
print('ok')
