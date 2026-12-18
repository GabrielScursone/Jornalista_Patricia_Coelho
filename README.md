# Patrícia Coelho: uma trajetória em notícias

Homenagem à jornalista Patrícia Coelho pela aposentadoria. Uma página interativa com as matérias que ela assinou no portal da Prefeitura de Porto Alegre (prefeitura.poa.br), para reler, mostrar e guardar.

## O que tem na página

- **Fita do tempo**: cada traço é uma matéria. Passe o mouse para ver o título e clique para abrir. No teclado, use as setas e Enter.
- **Matérias para reler**: uma seleção comentada que mostra o alcance do trabalho dela.
- **Ano a ano e por tema**: clique em um ano ou em um tema para filtrar a lista.
- **Todas as matérias**: busca no título, filtros por ano e tema, ordem e um botão para sortear uma matéria.
- **Bastidores**: quem editou com ela, dias da semana e algumas marcas da trajetória.
- **Planilha**: `data/materias.csv` com data, título, link e tema de cada matéria.

## Como ver

A página é estática (HTML, CSS e JavaScript, sem dependências). Para publicar, ative o GitHub Pages em *Settings > Pages*, com a origem *Deploy from a branch*, ramo `main` e pasta `/ (root)`.

Para ver no computador: `python3 -m http.server` dentro da pasta e abra `http://localhost:8000`.

## Como os dados foram levantados

1. `scripts/coleta.js` roda no navegador, em uma aba aberta em prefeitura.poa.br. Ele percorre todas as notícias com a cartola Saúde, abre cada uma no formato JSON do próprio portal e guarda as que trazem Patrícia Coelho no campo de autoria (ou o crédito "Texto: Patrícia Coelho" no corpo). Também busca os textos com o crédito dela no site Onde Está o Aedes e no site do Conselho Municipal de Saúde.
2. A coleta bruta fica em `data/bruto/coleta.json`.
3. `python3 scripts/processar.py` gera `data/materias.json` (lido pela página) e `data/materias.csv`, separando os temas por palavras do título e das tags.
4. `python3 scripts/documento.py` gera um documento Word com a lista completa, por ano, com links.

O portal antigo da Prefeitura (anterior a 2018) não está mais no ar, então matérias daquela época só aparecem quando foram republicadas nos sites temáticos.

## Créditos

Textos e fotos das matérias pertencem à Prefeitura de Porto Alegre e continuam no portal oficial, nos links de cada título. Fontes Newsreader e Libre Franklin, ambas sob a SIL Open Font License (ver `assets/fonts`).
