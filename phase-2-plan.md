# NEXUS — Plano detalhado da Fase 2

## Objetivo da fase

A Fase 2 transforma a fundação visual em um workspace local de verdade. O arquivo original, os metadados e o resultado OCR passam a existir no dispositivo do usuário por meio de IndexedDB/Dexie. Firebase e Capacitor continuam fora da entrega imediata, evitando misturar persistência local com sincronização antes de os contratos estarem testados.

## Scanner de documentos

### Fluxo implementado nesta entrega

O usuário importa uma imagem JPG, JPEG, PNG ou WebP. O NEXUS valida tipo e tamanho, grava o `Blob` original no banco local e preserva metadados como nome, MIME, bytes, data e status. Na tela Scanner, o usuário escolhe um documento da biblioteca e inicia o OCR. O pipeline redimensiona imagens muito grandes, converte a cópia de trabalho para tons de cinza com contraste moderado e envia essa cópia ao worker Tesseract.js. O original nunca é substituído.

O OCR usa português brasileiro e inglês, retorna texto, confiança, linhas, palavras, blocos e bounding boxes, e salva tudo na tabela `ocrResults`. O status do documento muda para `processed` somente depois da persistência do resultado. Falhas ficam visíveis e não são convertidas em sucesso.

### Próximos incrementos do Scanner

1. Adicionar PDF.js para separar PDFs textuais de PDFs escaneados e OCRizar páginas de imagem apenas quando necessário.
2. Adicionar OpenCV.js para correção de perspectiva, deskew, threshold adaptativo e recorte de bordas.
3. Criar comparação lado a lado entre original, imagem preparada e texto reconhecido.
4. Exibir regiões de baixa confiança e permitir editar o texto antes de exportar.
5. Criar processamento em fila para múltiplas páginas, cancelamento e retomada.
6. Adicionar parser determinístico de recibos depois que o texto OCR e as coordenadas estiverem estáveis.

### Critérios de aceite do Scanner

Uma imagem impressa legível deve produzir texto persistido localmente sem alterar o original. O usuário deve ver o status real do pipeline, a confiança geral e poder repetir o processamento. Imagens ruins devem gerar baixa confiança ou erro explícito, nunca uma correção silenciosa.

## Conversor de documentos

### Fluxo implementado nesta entrega

O resultado OCR persistido pode ser baixado localmente como TXT, PDF, DOCX ou XLSX. DOCX cria um documento editável com título, metadados, parágrafos e tabela de confiança. XLSX cria abas de resumo, linhas reconhecidas e palavras com coordenadas quando disponíveis. A exportação usa apenas o conteúdo confirmado no IndexedDB e mantém o nome de origem no nome do arquivo. Nenhum documento ou texto é enviado à nuvem.

### Próximos incrementos do Conversor

1. TXT: preservar quebras de linha e oferecer edição antes do download.
2. PDF: diferenciar PDF de imagem e texto selecionável; manter orientação e paginação quando houver páginas originais.
3. DOCX: evoluir o documento atual com listas, tabelas de campos extraídos e fonte Unicode incorporada quando necessário.
4. CSV/XLSX: adicionar tipos numéricos, tabelas financeiras, múltiplas abas de despesas e formatação condicional de baixa confiança.
5. Conversão imagem → PDF: preservar resolução, ordem de páginas e original imutável.
6. Histórico: registrar o formato, origem, timestamp, tamanho e resultado de cada exportação.
7. Segurança: bloquear downloads com conteúdo não confiável, sanitizar nomes e nunca executar dados OCR como HTML.

### Critérios de aceite do Conversor

O usuário deve conseguir exportar um resultado OCR confirmado para TXT e PDF, abrir os arquivos em aplicativos compatíveis e identificar sua origem. Quando não houver OCR, a interface deve explicar que o processamento é pré-requisito, sem gerar um arquivo vazio como se fosse resultado válido.

## Modelo local

`documents` armazena metadados e o Blob original. `ocrResults` armazena texto, confiança, linhas, palavras, blocos e origem do provider. `operations` fica reservado para fila de processamento e, futuramente, sincronização. IndexedDB é armazenamento de trabalho, não backup permanente; a exportação manual e a sincronização opcional serão adicionadas antes do encerramento do MVP.

## Riscos e decisões

Tesseract.js baixa modelos de idioma na primeira execução e pode consumir memória significativa. A interface deve comunicar esse custo e manter o worker reutilizável. OCR de PDF e manuscrito não está sendo prometido nesta etapa. PDF gerado com a fonte padrão do jsPDF pode ter limitações de caracteres especiais; a incorporação de uma fonte Unicode será avaliada antes de considerar a exportação PDF pronta para produção.
