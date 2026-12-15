# NEXUS — Arquitetura e direção de produto

## Decisões da Fase 1

O NEXUS será uma aplicação web responsiva em Vite + JavaScript ES Modules, com uma casca de workspace de documentos preparada para processamento local. A primeira entrega mantém o núcleo independente de Firebase: integrações reais só serão ativadas quando as credenciais e o projeto Firebase do proprietário forem fornecidos.

A infraestrutura gerenciada do Webdev não é usada para dados nesta fase. O backend planejado continua sendo Firebase Authentication, Cloud Firestore e Firebase Storage, conforme a especificação do produto. O browser deve continuar sendo capaz de operar localmente; autenticação e sincronização serão adicionadas em fases posteriores.

## Design aplicado

### Design movement
**Desktop utilitário contemporâneo**: uma mistura de estação de trabalho editorial, software de produtividade profissional e superfícies industriais precisas.

### Core principles
- **Clareza operacional**: cada tela comunica o próximo passo, sem dashboards decorativos.
- **Densidade controlada**: informação suficiente para trabalho documental, com espaçamento que preserva leitura.
- **Local-first visível**: o estado do armazenamento e da sincronização aparece como parte da interface, não como detalhe escondido.
- **Confiança sem promessa**: estados vazios, avisos e integrações não configuradas são explícitos.

### Color philosophy
O grafite profundo cria uma tela de trabalho silenciosa para documentos; superfícies cinza-esverdeadas separam camadas sem parecerem cartões SaaS genéricos. O ciano `#82e6ce` é a assinatura da marca e aparece apenas em ações, foco e indicadores de estado, transmitindo precisão e movimento sem transformar a interface em neon.

### Layout paradigm
Uma moldura de workspace persistente: navegação vertical à esquerda, barra de contexto no topo e uma área central que muda conforme a ferramenta. A hierarquia vem de trilhos, abas, divisórias e alinhamentos — não de uma parede de cards.

### Signature elements
1. **Nexus mark**: monograma formado por dois chevrons conectados, usado como marca e indicador de origem local.
2. **Status rail**: pequenos sinais de sincronização e processamento com texto, nunca indicadores falsos.
3. **Tabs de trabalho**: arquivos abertos permanecem próximos da barra de contexto, como em um editor profissional.

### Interaction philosophy
A interface responde ao gesto com mudanças pequenas e previsíveis: hover discreto, foco claro, toast contextual e atualização imediata do estado local. Nenhuma ação importante simula sucesso de serviço externo; quando Firebase não está conectado, o sistema explica o que falta.

### Animation
Usar transições curtas de 150–220ms para superfícies, tabs e navegação. Entrada de conteúdo pode usar um deslocamento vertical de 6px com opacidade, mas nunca atrasar interação. Não usar loops decorativos nem progresso fictício.

### Typography system
Usar `Inter`, `ui-sans-serif`, `system-ui` como família principal. Títulos têm peso 650–750 e tracking levemente negativo; labels usam caixa alta pequena com tracking de 0.08em; conteúdo usa 14–16px e line-height generoso. Números de metadados usam `ui-monospace` apenas quando isso melhora leitura técnica.

### Brand essence
**Uma estação de trabalho local-first para transformar documentos pessoais em informação utilizável.** Personalidade: precisa, calma, útil.

### Brand voice
Headlines são diretas e orientadas à tarefa. CTAs descrevem o resultado, não a tecnologia.

- “Traga um documento. O próximo passo fica aqui.”
- “Nenhum arquivo fica perdido entre ferramentas.”

### Wordmark & logo
O wordmark é `NEXUS` em caixa alta, com o `X` visualmente reforçado pelo monograma de dois chevrons conectados. O mark pode funcionar sozinho em 32px, mantendo leitura em navegação mobile.

### Signature brand color
Ciano mineral `#82e6ce`: um verde-azulado claro, proprietário e suficientemente dessaturado para continuar profissional em fundo grafite.

## Arquitetura de aplicação

```text
nexus/
├── index.html
├── app.config.ts
├── package.json
├── architecture.md
├── requirements.md
├── public/
│   └── manus-routes.json
└── src/
    ├── main.js          # bootstrap do app e eventos globais
    ├── app.js           # estado local, renderização e ações da Fase 1
    └── styles.css       # tokens, layout, componentes e responsividade
```

A separação inicial é deliberadamente pequena: não há dezenas de arquivos vazios. Quando OCR e persistência forem implementados, a divisão planejada é:

```text
src/
├── services/firebase/   # configuração e adaptadores Firebase
├── services/local/      # Dexie/IndexedDB
├── engine/ocr/          # OCRProvider e Tesseract.js
├── engine/image/        # OpenCV.js e transformações
├── engine/parsers/      # regras determinísticas e recibos
├── export/              # TXT, PDF, CSV/XLSX
├── components/          # sidebar, viewer, tabs e feedback
└── pages/               # workspace, biblioteca, scanner etc.
```

## Dependências e justificativas

### Instaladas na Fase 1
- `vite`: servidor de desenvolvimento e build estático.

A interface usa SVG inline e APIs nativas para manter a fundação leve. Não há dependência adicionada sem necessidade.

### Planejadas por fase
- `firebase`: Authentication, Firestore e Storage, somente após o projeto Firebase real existir.
- `dexie`: IndexedDB local e fila de sincronização.
- `tesseract.js`: OCR web inicial em português brasileiro e inglês.
- `opencv.js`: pré-processamento de imagens.
- `pdfjs-dist`: visualização e leitura de PDF.
- `jspdf`: exportação PDF.
- `xlsx`: CSV/XLSX.
- `docx`: geração de documentos Word editáveis com texto, metadados e tabelas.
- Capacitor 8: empacotamento Android depois da estabilização web.

## Estratégia de OCR e processamento local

O pipeline futuro será composto por etapas inspecionáveis: validação, leitura/renderização, pré-processamento, OCR, normalização, extração estruturada, revisão e exportação. A camada de aplicação consumirá uma interface `OCRProvider`, permitindo trocar Tesseract.js pelo ML Kit nativo no Android. O original nunca será sobrescrito.

O browser deverá persistir metadados, arquivos e resultados em Dexie/IndexedDB quando possível. A primeira versão não deve tratar IndexedDB como backup: exportação e recuperação serão requisitos de estabilização.

## Estratégia Firebase

- Authentication com Google, sessão persistente, logout, estados de carregamento/erro e exclusão de conta com confirmação.
- Firestore para perfis, metadados, pastas, jobs, despesas e configurações; nunca para imagens grandes.
- Storage opcional para backup de originais, sempre com escolha explícita do usuário.
- Regras por `request.auth.uid` no Firestore e Storage.
- Nenhuma credencial, configuração fictícia ou chave privada será embutida no frontend. A Fase 1 apenas apresenta o estado “Firebase não configurado”.

## Estratégia Android / Capacitor 8

A aplicação web será mantida responsiva e sem dependência de APIs exclusivas do desktop. Na fase Capacitor, serão avaliados seletor de arquivos, câmera, compartilhamento, salvamento e OAuth Google nativo. O package ID e SHA-1/SHA-256 serão definidos com o projeto Android real; não serão presumidos nesta fundação.

## Plano de testes

1. **Fase 1**: build Vite, rota `/manus-routes.json`, carregamento HTTP, navegação entre áreas, importação local com validação de MIME/tamanho, drag-and-drop e breakpoint mobile.
2. **Arquivos**: imagens JPG/PNG/WebP e PDF; rejeição de tipos não suportados e arquivos acima do limite.
3. **OCR**: documento impresso, sombra, inclinação, recibo térmico, PDF com texto e PDF escaneado; revisar texto, coordenadas e confiança.
4. **Extração financeira**: soma de itens, inconsistência, valores ausentes, duplicação, edição e exportação.
5. **Firebase**: login/logout, isolamento por UID, Storage opcional e sincronização offline.
6. **Android**: câmera, seletor, permissões mínimas, orientação, arquivos grandes e OAuth.

## Riscos técnicos

- Tesseract.js pode consumir muita memória e ter baixa confiança em imagens ruins; pré-processamento e revisão humana são obrigatórios.
- PDFs escaneados e PDFs textuais exigem caminhos diferentes.
- IndexedDB pode ser limpo pelo sistema; exportação e sincronização não podem ser tratadas como opcionais para recuperação.
- Google OAuth no Capacitor não é automaticamente equivalente ao navegador; exige teste em dispositivo físico.
- Regras Firebase precisam ser testadas no Emulator/ambiente isolado antes de dados reais.
- Documentos financeiros exigem transparência sobre origem, confiança e inconsistências para evitar decisões baseadas em extrações silenciosamente corrigidas.

## Plano detalhado da Fase 1

1. Criar a base Vite mínima e a identidade visual NEXUS.
2. Implementar shell responsivo com sidebar, topbar, abas e conteúdo central.
3. Implementar navegação interna para Workspace, Biblioteca, Scanner, Conversor, Despesas e Configurações.
4. Implementar importação local de arquivos, validação básica, feedback e lista em memória; sem fingir persistência.
5. Exibir estados vazios honestos e pontos de integração Firebase.
6. Adicionar manifesto de rotas do Webdev e comando `npm run dev`.
7. Rodar build, verificar diagnósticos e checar endpoints HTTP.

**Critério de conclusão:** o proprietário consegue abrir o workspace, navegar pelas áreas, importar arquivos locais e compreender claramente o que ainda depende da configuração Firebase e das próximas fases.
