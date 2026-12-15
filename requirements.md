# NEXUS — Requisitos do produto

## Objetivo

Criar um workspace multiplataforma que transforma documentos em texto, estruturas e registros úteis, priorizando processamento no dispositivo e revisão humana.

## Requisitos vigentes da Fase 1

- A aplicação deve apresentar uma interface escura, profissional e responsiva, inspirada em um desktop simplificado.
- A navegação principal deve incluir Workspace, Biblioteca, Scanner, Conversor, Despesas e Configurações.
- A área de trabalho deve ter sidebar, barra de contexto, abas para documentos abertos e conteúdo central adaptável.
- A Biblioteca deve mostrar estado vazio honesto quando nenhum documento foi importado e permitir importação local de JPG, JPEG, PNG, WebP e PDF.
- A importação deve validar tipo e tamanho, preservar o arquivo original e informar erros sem esconder falhas.
- Arquivos importados na Fase 1 ficam apenas em memória da sessão; a interface não deve apresentá-los como sincronizados ou persistidos permanentemente.
- A interface deve ter feedback para ações e evitar botões sem funcionalidade. Ações ainda não implementadas explicam seu próximo requisito.
- A integração Firebase deve estar preparada conceitualmente, mas não pode usar credenciais fictícias nem alegar login funcional sem configuração real.
- A base deve ser compatível com Vite, JavaScript ES Modules e futura preparação para Capacitor 8.
- O manifesto `/manus-routes.json` deve refletir as rotas de interface conhecidas.

## Requisitos adicionados na Fase 2

- Documentos importados devem ser persistidos localmente como Blob e metadados em IndexedDB através de Dexie.
- A persistência local deve sobreviver a recarregamentos do workspace, sem apresentar os arquivos como sincronizados com a nuvem.
- O Scanner deve processar imagens no navegador usando Tesseract.js com português brasileiro e inglês.
- O pipeline deve preservar o original, permitir uma cópia pré-processada e persistir texto, confiança, palavras, linhas, blocos e coordenadas quando fornecidos pelo OCR.
- O status de processamento deve ser observável e erros não podem ser convertidos em sucesso.
- O Conversor deve exportar resultados OCR locais para TXT e PDF, identificando a origem do documento.
- O Conversor deve exportar resultados OCR locais para DOCX editável, com texto, metadados e tabela de confiança.
- O Conversor deve exportar resultados OCR locais para XLSX estruturado, com abas de resumo, linhas e palavras/coordenadas quando disponíveis.
- O Conversor não deve gerar um resultado documental válido quando não existe texto OCR confirmado.

## Requisitos futuros preservados

- Firebase Authentication com Google, persistência de sessão, logout, erro, carregamento e exclusão confirmada.
- Firestore para dados associados ao UID; Storage opcional para originais e backup.
- Dexie/IndexedDB para arquivos e resultados locais, com fila de sincronização e recuperação.
- Pipeline independente de OCR com Tesseract.js na web e possível ML Kit no Android.
- OpenCV.js para pré-processamento; PDF.js para PDFs; jsPDF e SheetJS para exportação.
- Extração determinística de datas, valores, documentos, estabelecimentos, itens, totais e inconsistências.
- Revisão humana obrigatória antes de salvar dados financeiros.
- Controle financeiro sem conexão bancária no MVP.
- Capacitor 8 com câmera, seletor, compartilhamento, salvamento e OAuth Android avaliados em dispositivo real.

## Fora do escopo desta entrega

- OCR, reconhecimento de recibos, processamento PDF, exportação, Firestore, Storage, sincronização, login Google real, Capacitor e cobrança.
- Dados simulados apresentados como se fossem dados do usuário.
- Processamento de vídeo, IA generativa e integrações bancárias.

## Critério de aceite da Fase 1

O usuário consegue entrar no workspace local, navegar pelas seis áreas, entender o estado de cada ferramenta, importar arquivos suportados durante a sessão, visualizar seus metadados e receber feedback de sucesso ou erro. Nenhuma integração externa é declarada pronta sem configuração e teste reais.
