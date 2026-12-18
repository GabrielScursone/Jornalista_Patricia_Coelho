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
    ("clima", "Calor, frio e clima", "Ondas de calor, frio, fumaça e o Centro de Informação em Saúde e Clima."),
    ("zoonoses", "Vigilância ambiental e zoonoses", "Escorpiões, raiva, ratos, qualidade da água e outras zoonoses."),
    ("epidemiologia", "Doenças e boletins", "Boletins epidemiológicos, surtos e doenças de notificação."),
    ("sanitaria", "Vigilância sanitária", "Fiscalização de alimentos, comércio, receitas e licenças."),
    ("trabalhador", "Saúde do trabalhador", "Acidentes e doenças relacionadas ao trabalho."),
    ("rede", "Serviços e rede de saúde", "Hospitais, unidades de saúde, atendimento e gestão."),
    ("outros", "Outros assuntos", "Eventos, capacitações e demais pautas."),
]

REGRAS = {
    "enchente": r"enchente|socorrist|inundac|alagad|desabrigad|desalojad|pos-?enchente|aguas baixarem|calamidade|abrig|fontes alternativas|areas atingidas|atingid",
    "covid": r"covid|coronavirus|pandemi|sars-?cov",
    "vacinacao": r"vacin|imuniza|multivacina|cobertura vacinal|\bdoses?\b",
    "dengue": r"dengue|aedes|chikungunya|\bzika\b|arbovirose|mosquito|larvicida|inseticida|fumace|wolbachia|ovitrampa|armadilhas?|bloqueio quimico|criadouro|oropouche|febre amarela",
    "clima": r"\bcalor\b|\bfrio\b|altas temperaturas|baixas temperaturas|onda de calor|\bclima\b|climatic|qualidade do ar|fumaca|queimadas|estiagem|saude e clima|\bcisc\b",
    "zoonoses": r"raticida|\bratos?\b|roedor|desratiza|escorpi|mariposa|lagarta|taturana|aranha|serpente|peconhent|fluoreta|caramujo|pombos?\b|morcego|\braiva\b|leishman|esporotricose|carrapato|maculosa|zoonos|vigilancia ambiental|animais|\bcaes\b|gatos|felinos|cianobacter|vigiagua|potabilidade|agua tratada|fontes? de agua|agua de fontes|agua impropria|analise da agua|controladoras de pragas",
    "epidemiologia": r"boletim|epidemiolog|surto|sarampo|meningite|tuberculose|hepatite|sifilis|\bhiv\b|\baids\b|mpox|monkeypox|varicela|coqueluche|caxumba|leptospirose|influenza|gripe|doencas?|obitos?|mortalidade|notifica|\bcasos?\b|\bvirus\b|bacteria|toxoplasmose|hantavirose|botulismo|chagas|malaria|rubeola|poliomielite|difteria|hanseniase|infeccoes|\bist\b|variante|declaracao de (obito|nascido)|diarreica",
    "sanitaria": r"vigilancia sanitaria|fiscaliza|interdi|alimentos?\b|estabelecimentos?|receitu|licenc|inspec|cosmetic|irregular|apreen|manipulac|pescados?|peixarias?|restaurantes?|supermercados?|cigarros? eletronicos?|vistori|anvisa|bronzeamento|instituicoes para permanencia|idosos",
    "trabalhador": r"saude do trabalhador|acidentes? (de|do) trabalho|trabalhadores?|cerest|ocupacion|laborais|abril verde",
    "rede": r"hospita|\bhps\b|assistencia farmaceutica|unidades? de saude|centro de saude|postos? de saude|atendimento|consultas?|leitos?|\buti\b|ambulatori|farmacia|medicamentos?|exames?|cirurg|prontuario|samu|\bupas?\b|pronto atendimento|servidores|imesf|agentes comunitarios|oftalmolog|especialidades|fila|rede municipal|atencao primaria|saude da familia|contrato de gestao|banco de leite",
}
# a enchente só vale para o período da cheia e o pós-cheia imediato
JANELA_ENCHENTE = ("2024-04-28", "2025-03-31")
# palavras-chave do corpo que dizem pouco sozinhas e por isso não contam na classificação
KW_FRACAS = {"temperatura", "frio", "clima", "cheia", "abrigo", "água", "alimentos", "fiscalização", "boletim"}


def sem_acento(s):
    return "".join(c for c in unicodedata.normalize("NFD", s or "") if unicodedata.category(c) != "Mn").lower()


def classificar(titulo, tags, kws, data):
    """Escolhe o tema principal por pontos: título vale 3, tags 2, palavras do corpo 1."""
    fontes = [
        (sem_acento(titulo), 3),
        (sem_acento(" | ".join(tags or [])), 2),
        (sem_acento(" | ".join(k for k in (kws or []) if k not in KW_FRACAS)), 1),
    ]
    # durante a cheia de 2024, título ou tag que fale da enchente decide o tema
    if JANELA_ENCHENTE[0] <= data <= JANELA_ENCHENTE[1]:
        if re.search(REGRAS["enchente"], fontes[0][0]) or re.search(REGRAS["enchente"], fontes[1][0]):
            return "enchente"
        if "2024-05-01" <= data <= "2024-07-31" and re.search(r"leptospirose|socorrist|resgate", fontes[0][0]):
            return "enchente"
    melhor, pontos_melhor = "outros", 0
    for tema_id, _, _ in TEMAS[:-1]:
        if tema_id == "enchente" and not (JANELA_ENCHENTE[0] <= data <= JANELA_ENCHENTE[1]):
            continue
        pontos = sum(peso for texto, peso in fontes if re.search(REGRAS[tema_id], texto))
        if pontos > pontos_melhor:  # empate fica com o tema que vem antes na lista
            melhor, pontos_melhor = tema_id, pontos
    return melhor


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


def supervisao(autor):
    """'Eduardo Ely (estagiário) / Supervisão: Patrícia Coelho' -> 'Eduardo Ely (estagiário)'."""
    if autor and re.search(r"supervis", autor, re.I):
        return limpar(re.split(r"/", autor)[0])
    return ""


def coautoria(autor):
    """Tira o nome dela do campo de autoria e devolve quem mais assina."""
    if not autor or supervisao(autor):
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
            "sup": supervisao(limpar(r.get("a"))),
            "tipo": tipo_de(u),
        }
        vistos[u] = item

    materias = sorted(vistos.values(), key=lambda m: (m["d"], m["h"]))
    for m in materias:
        for k in ("co", "sup", "ed", "h"):
            if not m.get(k):
                m.pop(k, None)
        if not m.get("tags"):
            m.pop("tags", None)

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
            parceria = m.get("co", "") or (f"{m['sup']} (supervisão)" if m.get("sup") else "")
            w.writerow([dd, m.get("h", ""), m["t"], m["u"], nomes[m["tema"]], ", ".join(m.get("tags", [])), m.get("ed", ""), parceria, m["p"], onde[m["tipo"]]])

    temas = Counter(m["tema"] for m in materias)
    anos = Counter(m["d"][:4] for m in materias)
    print(f"{len(materias)} matérias | {materias[0]['d']} a {materias[-1]['d']}")
    print("por ano:", dict(sorted(anos.items())))
    print("por tema:", temas.most_common())
    print("destaques válidos:", len(destaques))


if __name__ == "__main__":
    main()
