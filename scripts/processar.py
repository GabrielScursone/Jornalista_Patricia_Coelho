"""Gera os arquivos do site a partir da coleta bruta.

Entrada:  data/bruto/coleta.json   (exportada do navegador, ver scripts/coleta.js)
          data/destaques.json      (seleção e resumos escritos à mão)
Saída:    data/materias.json       (lido pela página)
          data/materias.csv        (planilha para baixar)

Uso: python3 scripts/processar.py
"""
import csv
import json
import re
import unicodedata
from collections import Counter
from datetime import datetime, timezone, timedelta
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
BRUTO = RAIZ / "data" / "bruto" / "coleta.json"
DESTAQUES = RAIZ / "data" / "destaques.json"
SAIDA_JSON = RAIZ / "data" / "materias.json"
SAIDA_CSV = RAIZ / "data" / "materias.csv"

FUSO = timezone(timedelta(hours=-3))  # Porto Alegre, sem horário de verão desde 2019
BASE = "https://prefeitura.poa.br"
RX_AUTORA = re.compile(r"Patr[ií]cia\s+(Costa\s+)?(Coelho|C\.\s*Coelho)", re.I)

TEMAS = [
    ("enchente", "Enchente de 2024", "Cobertura da Saúde durante e depois da cheia de maio de 2024."),
    ("covid", "Covid-19", "Pandemia, testagem e vacinação contra a covid-19."),
    ("vacinacao", "Vacinação", "Campanhas, doses e cobertura vacinal."),
    ("dengue", "Dengue e Aedes", "Mosquito, casos, bloqueios e as tecnologias de controle."),
    ("clima", "Calor, frio e clima", "Ondas de calor, frio, qualidade do ar e saúde e clima."),
    ("zoonoses", "Vigilância ambiental e zoonoses", "Ratos, escorpiões, raiva, esporotricose e outras zoonoses."),
    ("epidemiologia", "Doenças e boletins", "Boletins epidemiológicos, surtos e doenças de notificação."),
    ("sanitaria", "Vigilância sanitária", "Fiscalização, alimentos, receitas e licenças."),
    ("trabalhador", "Saúde do trabalhador", "Acidentes e doenças relacionadas ao trabalho."),
    ("outros", "Outros assuntos", "Serviços, eventos, capacitações e demais pautas."),
]

REGRAS = {
    "enchente": r"enchente|cheia|inundac|alagad|desabrigad|desalojad|abrigos?\b|calamidade|catastrofe climatica|pos-?enchente|aguas baixarem|limpeza das casas",
    "covid": r"covid|coronavirus|pandemi|sars-?cov",
    "vacinacao": r"vacin|imuniza|\bdoses?\b|multivacina|cobertura vacinal",
    "dengue": r"dengue|aedes|chikungunya|\bzika\b|arbovirose|mosquito|larvicida|inseticida|fumace|wolbachia|ovitrampa|armadilha|bloqueio quimico|criadouro|oropouche|febre amarela",
    "clima": r"calor|\bfrio\b|temperatura|clima|climatic|qualidade do ar|poluicao|fumaca|queimada|estiagem|umidade|baixas temperaturas|cisc|saude e clima",
    "zoonoses": r"raticida|\bratos?\b|roedor|escorpi|caramujo|pombo|morcego|\braiva\b|leishman|esporotricose|carrapato|maculosa|zoonos|vigilancia ambiental|animais|caes|gatos|felinos|cianobacter|vigiagua|potabilidade",
    "epidemiologia": r"boletim|epidemiolog|surto|sarampo|meningite|tuberculose|hepatite|sifilis|\bhiv\b|\baids\b|mpox|varicela|coqueluche|caxumba|leptospirose|influenza|gripe|doenca|doencas|obitos?|notifica|casos|virus|bacteria|toxoplasmose|hantavirose|botulismo|chagas|malaria|rubeola|poliomielite|difteria",
    "sanitaria": r"vigilancia sanitaria|fiscaliza|interdi|alimentos?\b|estabelecimentos?|receitu|licenc|inspec|cosmetic|irregular|apreens|manipulac",
    "trabalhador": r"saude do trabalhador|acidentes? de trabalho|trabalhador|cerest|ocupacion|laborais",
}
# a enchente só vale para o período da cheia e o pós-cheia imediato
JANELA_ENCHENTE = ("2024-04-28", "2025-03-31")


def sem_acento(s):
    return "".join(c for c in unicodedata.normalize("NFD", s or "") if unicodedata.category(c) != "Mn").lower()


def classificar(titulo, tags, kws, data):
    titulo_n = sem_acento(titulo)
    resto_n = sem_acento(" ".join(tags or []) + " " + " ".join(kws or []))
    for texto in (titulo_n, resto_n):
        for tema_id, _, _ in TEMAS[:-1]:
            if tema_id == "enchente" and not (JANELA_ENCHENTE[0] <= data <= JANELA_ENCHENTE[1]):
                continue
            if re.search(REGRAS[tema_id], texto):
                return tema_id
    return "outros"


def para_local(iso):
    """'2026-12-11T17:06:21+00:00' -> ('2026-12-11', '14:06') no horário de Porto Alegre."""
    iso = (iso or "").strip()
    if not iso:
        return "", ""
    m = re.match(r"(\d{2})/(\d{2})/(\d{4})(?:\s+(\d{2}):(\d{2}))?", iso)
    if m:  # já vem no horário local (páginas de hotsite)
        d, me, a, h, mi = m.groups()
        return f"{a}-{me}-{d}", f"{h}:{mi}" if h else ""
    dt = datetime.fromisoformat(iso.replace("Z", "+00:00"))
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    dt = dt.astimezone(FUSO)
    return dt.strftime("%Y-%m-%d"), dt.strftime("%H:%M")


def coautoria(autor):
    """Tira o nome dela do campo de autoria e devolve quem mais assina."""
    if not autor:
        return ""
    resto = RX_AUTORA.sub("", autor)
    resto = re.sub(r"^\s*(e|,|/|\+|&)\s*", "", resto.strip())
    resto = re.sub(r"\s*(e|,|/|\+|&)\s*$", "", resto.strip())
    resto = re.sub(r"\s+", " ", resto).strip(" ,/-")
    return resto


def limpar(s):
    return re.sub(r"\s+", " ", (s or "").replace("\u00a0", " ")).strip()


def tipo_de(url):
    if "/onde-esta-o-aedes/noticias/noticias-publicadas" in url:
        return "coletanea"
    if "/onde-esta-o-aedes/" in url:
        return "hotsite"
    if url.startswith("/cms/"):
        return "conselho"
    return "noticia"


def main():
    bruto = json.loads(BRUTO.read_text(encoding="utf-8"))
    destaques = json.loads(DESTAQUES.read_text(encoding="utf-8")) if DESTAQUES.exists() else []

    vistos = {}
    for r in bruto["materias"] + bruto.get("hotsite", []):
        u = r["u"]
        if u.startswith("http"):
            u = re.sub(r"^https?://[^/]+", "", u)
        if u in vistos:
            continue
        data, hora = para_local(r.get("d") or r.get("created"))
        if not data:
            continue
        titulo = limpar(r.get("t"))
        tags = [limpar(t) for t in (r.get("tags") or []) if limpar(t)]
        item = {
            "id": str(r.get("nid") or u.rsplit("/", 1)[-1]),
            "t": titulo,
            "u": BASE + u,
            "d": data,
            "h": hora,
            "tema": classificar(titulo, tags, r.get("kw"), data),
            "tags": tags,
            "p": int(r.get("words") or 0),
            "ed": limpar(r.get("e")),
            "co": coautoria(limpar(r.get("a"))),
            "tipo": tipo_de(u),
        }
        vistos[u] = item

    materias = sorted(vistos.values(), key=lambda m: (m["d"], m["h"]))

    ids = {m["id"] for m in materias}
    destaques = [d for d in destaques if str(d["id"]) in ids]

    por_ano = Counter()
    for chave, n in (bruto.get("saude_por_mes") or {}).items():
        por_ano[chave[:4]] += n

    saida = {
        "autora": "Patrícia Coelho",
        "coleta": {
            "data": bruto.get("coletado_em", "")[:10],
            "data_texto": bruto.get("coletado_em_texto", ""),
            "descricao": (
                "A lista reúne as notícias da Secretaria Municipal de Saúde em que o campo de autoria traz "
                "Patrícia Coelho, mais os textos com o crédito dela no site Onde Está o Aedes e no site do "
                "Conselho Municipal de Saúde. O portal antigo da Prefeitura, anterior a 2018, não está mais no ar."
            ),
        },
        "temas": [{"id": i, "nome": n, "descricao": d} for i, n, d in TEMAS],
        "contexto": {"saude_por_ano": dict(sorted(por_ano.items()))},
        "destaques": destaques,
        "materias": materias,
    }
    SAIDA_JSON.write_text(json.dumps(saida, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    nomes = {i: n for i, n, _ in TEMAS}
    with SAIDA_CSV.open("w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f, delimiter=";")
        w.writerow(["data", "hora", "titulo", "link", "tema", "tags", "edicao", "coautoria", "palavras", "onde_saiu"])
        onde = {"noticia": "Portal da Prefeitura", "hotsite": "Site Onde Está o Aedes",
                "coletanea": "Site Onde Está o Aedes (coletânea)", "conselho": "Site do Conselho Municipal de Saúde"}
        for m in materias:
            dd = datetime.strptime(m["d"], "%Y-%m-%d").strftime("%d/%m/%Y")
            w.writerow([dd, m["h"], m["t"], m["u"], nomes[m["tema"]], ", ".join(m["tags"]), m["ed"], m["co"], m["p"], onde[m["tipo"]]])

    temas = Counter(m["tema"] for m in materias)
    anos = Counter(m["d"][:4] for m in materias)
    print(f"{len(materias)} matérias | {materias[0]['d']} a {materias[-1]['d']}")
    print("por ano:", dict(sorted(anos.items())))
    print("por tema:", temas.most_common())
    print("destaques válidos:", len(destaques))


if __name__ == "__main__":
    main()
