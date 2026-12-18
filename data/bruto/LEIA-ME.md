# Coleta bruta

Esta pasta guarda a coleta feita no portal da Prefeitura de Porto Alegre (prefeitura.poa.br) com o script scripts/coleta.js.

O arquivo coleta.json traz, para cada matéria com Patrícia Coelho na autoria:

- u: caminho da matéria no portal
- nid: número da matéria no portal
- t: título
- d: data de publicação (UTC)
- a: campo de autoria como aparece no portal
- e: crédito de edição
- tags: tags da matéria
- words: tamanho do texto em palavras
- kw: palavras-chave encontradas no título e no começo do texto (usadas para separar os temas)

Também traz a contagem mensal de notícias da Secretaria Municipal de Saúde (saude_por_mes), usada para comparar a produção dela com o total da secretaria.

Para regerar os arquivos do site: python3 scripts/processar.py
