# Patrícia Coelho: uma trajetória em notícias

Homenagem à jornalista Patrícia Coelho pela aposentadoria. Uma página interativa com as 1.322 matérias que ela assinou nos sites da Prefeitura de Porto Alegre entre 2015 e 2026, para reler, mostrar e guardar.

**Página:** https://gabrielscursone.github.io/Jornalista_Patricia_Coelho/

## O que tem na página

- **Fita do tempo**: cada traço é uma matéria. Passe o mouse para ver o título e clique para abrir. No teclado, use as setas e Enter.
- **Matérias para reler**: nove matérias comentadas, da primeira no portal às coberturas da pandemia, da enchente de 2024 e da dengue.
- **Ano a ano e por tema**: clique em um ano ou em um tema para filtrar a lista.
- **Todas as matérias**: busca no título, filtros por ano e tema, ordem e um botão para sortear uma matéria. Os filtros ficam no endereço da página, então dá para mandar um link já filtrado (por exemplo `#tema=enchente`).
- **Bastidores**: quem editou com ela, dias da semana e algumas marcas da trajetória.
- **Planilha**: `data/materias.csv` (separada por ponto e vírgula) com data, hora, título, link, tema, edição e parceria de cada matéria.

## Números

| | |
|---|---|
| Matérias | 1.322 (1.288 no portal da Prefeitura e 34 nos sites Onde Está o Aedes e do Conselho Municipal de Saúde) |
| Período | 1º de abril de 2015 a 16 de dezembro de 2026 |
| Ano com mais matérias | 2021, com 297 |
| Temas mais frequentes | Dengue e Aedes (340), Vacinação (305), Covid-19 (216) |

## Como os dados foram levantados

1. `scripts/coleta.js` roda no navegador, em uma aba aberta em prefeitura.poa.br. Ele percorre as 5.755 notícias com a cartola Saúde, abre cada uma no formato JSON do próprio portal e guarda as que trazem Patrícia Coelho no campo de autoria (sozinha, em parceria ou supervisionando estagiários). Também busca os textos com o crédito dela no site Onde Está o Aedes e no site do Conselho Municipal de Saúde.
2. A coleta bruta fica em `data/bruto/coleta.json` (levantamento de 18 de dezembro de 2026).
3. `python3 scripts/processar.py` gera `data/materias.json` (lido pela página) e `data/materias.csv`. Os temas saem de palavras do título, das tags e do começo do texto. Cada matéria fica com um tema só.
4. `data/destaques.json` guarda a seleção de "Matérias para reler", com resumos escritos para a homenagem.
5. `python3 scripts/documento.py` gera um documento Word com a lista completa, por ano, com links.

O portal antigo da Prefeitura, anterior a 2018, não está mais no ar. Das matérias daquela época, só aparecem as que foram republicadas no site Onde Está o Aedes (as coletâneas de 2015 a 2021).

## Para mudar a página

- A dedicatória está no começo do `index.html`.
- A seleção de destaques está em `data/destaques.json`. Depois de editar, rode `python3 scripts/processar.py`.

## Créditos

Textos e fotos das matérias pertencem à Prefeitura de Porto Alegre e continuam no portal oficial, nos links de cada título. Fontes Newsreader e Libre Franklin, ambas sob a SIL Open Font License (ver `assets/fonts`).
