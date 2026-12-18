"""Gera o documento Word com todas as matérias, da mais recente para a mais antiga, com link.

Uso: python3 scripts/documento.py [caminho_de_saida.docx]
Lê data/materias.json (gerado por scripts/processar.py).
"""
import json
import sys
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.opc.constants import RELATIONSHIP_TYPE as RT
from docx.shared import Pt, RGBColor, Cm

RAIZ = Path(__file__).resolve().parent.parent
MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto",
         "setembro", "outubro", "novembro", "dezembro"]
ONDE = {"hotsite": "site Onde Está o Aedes", "coletanea": "coletânea do site Onde Está o Aedes",
        "conselho": "site do Conselho Municipal de Saúde"}


def data_longa(iso):
    d = datetime.strptime(iso, "%Y-%m-%d")
    return f"{d.day} de {MESES[d.month - 1]} de {d.year}"


def link(paragrafo, url, texto):
    """Insere um hyperlink de verdade (clicável) no parágrafo."""
    r_id = paragrafo.part.relate_to(url, RT.HYPERLINK, is_external=True)
    h = OxmlElement("w:hyperlink")
    h.set(qn("r:id"), r_id)
    run = OxmlElement("w:r")
    rpr = OxmlElement("w:rPr")
    estilo = OxmlElement("w:rStyle")
    estilo.set(qn("w:val"), "Hyperlink")
    rpr.append(estilo)
    cor = OxmlElement("w:color")
    cor.set(qn("w:val"), "1B64BE")
    rpr.append(cor)
    sub = OxmlElement("w:u")
    sub.set(qn("w:val"), "single")
    rpr.append(sub)
    run.append(rpr)
    t = OxmlElement("w:t")
    t.text = texto
    t.set(qn("xml:space"), "preserve")
    run.append(t)
    h.append(run)
    paragrafo._p.append(h)


def main():
    saida = Path(sys.argv[1]) if len(sys.argv) > 1 else RAIZ / "build" / "Reportagens_Patricia_Coelho.docx"
    saida.parent.mkdir(parents=True, exist_ok=True)
    dados = json.loads((RAIZ / "data" / "materias.json").read_text(encoding="utf-8"))
    temas = {t["id"]: t["nome"] for t in dados["temas"]}
    materias = sorted(dados["materias"], key=lambda m: (m["d"], m.get("h", "")), reverse=True)
    total = len(materias)
    tipos = Counter(m["tipo"] for m in materias)
    no_portal = tipos.get("noticia", 0)
    fora = total - no_portal
    coleta = dados.get("coleta", {})

    doc = Document()
    normal = doc.styles["Normal"]
    normal.font.name = "Calibri"
    normal.font.size = Pt(11)
    for s in doc.sections:
        s.left_margin = s.right_margin = Cm(2.2)
        s.top_margin = s.bottom_margin = Cm(2)

    doc.add_heading("Reportagens de Patrícia Coelho na Prefeitura de Porto Alegre", level=0)

    p = doc.add_paragraph()
    frase = (f"Patrícia Coelho assina {total:,} matérias publicadas pela Prefeitura de Porto Alegre entre "
             f"{data_longa(materias[-1]['d'])} e {data_longa(materias[0]['d'])}").replace(",", ".")
    if fora:
        frase += (f": {no_portal:,} no portal da Prefeitura e {fora:,} nos sites Onde Está o Aedes "
                  f"e do Conselho Municipal de Saúde.").replace(",", ".")
    else:
        frase += "."
    p.add_run(frase)
    p = doc.add_paragraph()
    p.add_run("A lista está por ano, da matéria mais recente para a mais antiga, e cada título abre a matéria original.")
    p = doc.add_paragraph()
    p.add_run(f"Levantamento feito em {coleta.get('data_texto') or '18 de dezembro de 2026'}. ").italic = True
    p.add_run(coleta.get("descricao", "")).italic = True

    por_ano = defaultdict(list)
    for m in materias:
        por_ano[m["d"][:4]].append(m)

    doc.add_heading("Matérias por ano", level=1)
    resumo = doc.add_table(rows=1, cols=2)
    resumo.style = "Light List Accent 1"
    resumo.rows[0].cells[0].text = "Ano"
    resumo.rows[0].cells[1].text = "Matérias"
    for ano in sorted(por_ano, reverse=True):
        c = resumo.add_row().cells
        c[0].text = ano
        c[1].text = str(len(por_ano[ano]))
    c = resumo.add_row().cells
    c[0].text = "Total"
    c[1].text = f"{total:,}".replace(",", ".")

    for ano in sorted(por_ano, reverse=True):
        itens = por_ano[ano]
        doc.add_heading(f"{ano} ({len(itens)} {'matéria' if len(itens) == 1 else 'matérias'})", level=1)
        tab = doc.add_table(rows=1, cols=3)
        tab.style = "Light List Accent 1"
        tab.alignment = WD_TABLE_ALIGNMENT.LEFT
        cab = tab.rows[0].cells
        cab[0].text, cab[1].text, cab[2].text = "Data", "Matéria", "Tema"
        for m in itens:
            linha = tab.add_row().cells
            linha[0].text = datetime.strptime(m["d"], "%Y-%m-%d").strftime("%d/%m/%Y")
            par = linha[1].paragraphs[0]
            link(par, m["u"], m["t"])
            notas = []
            if m.get("co"):
                notas.append(f"Em parceria com {m['co']}")
            if m.get("sup"):
                notas.append(f"Texto de {m['sup']}, com supervisão dela")
            if m["tipo"] in ONDE:
                notas.append(f"Publicada no {ONDE[m['tipo']]}")
            if notas:
                par.add_run(f" ({'; '.join(notas)})").font.size = Pt(9)
            linha[2].text = temas.get(m["tema"], "")
        for linha in tab.rows:
            linha.cells[0].width = Cm(2.4)
            linha.cells[1].width = Cm(11.6)
            linha.cells[2].width = Cm(3.4)

    doc.add_heading("Fontes", level=1)
    for nome, url in [("Portal da Prefeitura de Porto Alegre, notícias da Saúde", "https://prefeitura.poa.br/noticias"),
                      ("Site Onde Está o Aedes", "https://prefeitura.poa.br/sms/onde-esta-o-aedes"),
                      ("Site do Conselho Municipal de Saúde", "https://prefeitura.poa.br/cms/noticias")]:
        par = doc.add_paragraph(style="List Bullet")
        link(par, url, nome)

    doc.save(saida)
    print("salvo:", saida, "|", total, "matérias")


if __name__ == "__main__":
    main()
