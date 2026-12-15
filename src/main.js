import './styles.css';
import { getOcrResult, listDocuments, saveDocument, saveOcrResult } from './services/local-db.js';

const root = document.querySelector('#app');
const fileInput = document.createElement('input');
fileInput.type = 'file';
fileInput.accept = '.jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf';
fileInput.multiple = true;
fileInput.hidden = true;
fileInput.setAttribute('aria-label', 'Selecionar documentos');
document.body.appendChild(fileInput);

const navItems = [
  { id: 'workspace', label: 'Workspace', hint: 'Visão geral', icon: 'grid' },
  { id: 'library', label: 'Biblioteca', hint: 'Seus documentos', icon: 'folder' },
  { id: 'scanner', label: 'Scanner', hint: 'Capturar e ler', icon: 'scan' },
  { id: 'converter', label: 'Conversor', hint: 'Mudar formatos', icon: 'convert' },
  { id: 'expenses', label: 'Despesas', hint: 'Dados financeiros', icon: 'wallet' },
];

const routes = new Set([...navItems.map((item) => item.id), 'settings']);
const state = {
  view: getViewFromLocation(),
  documents: [],
  openTabs: [],
  search: '',
  toast: null,
  selectedDocumentId: null,
  ocrResults: {},
  processing: null,
};

function getViewFromLocation() {
  const view = window.location.pathname.replace(/^\//, '') || 'workspace';
  return routes.has(view) ? view : 'workspace';
}

function navigate(view) {
  if (!routes.has(view)) return;
  state.view = view;
  const target = view === 'workspace' ? '/' : `/${view}`;
  window.history.pushState({ view }, '', target);
  render();
}

function escapeHtml(value = '') {
  return String(value).replace(/[&<>'"]/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#039;',
    '"': '&quot;',
  })[character]);
}

function formatBytes(bytes) {
  if (!bytes) return '0 KB';
  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

function formatDate(date) {
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
    .format(date)
    .replace('.', '');
}

function icon(name, size = 18) {
  const paths = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    folder: '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H10l2 2h6.5A2.5 2.5 0 0 1 21 9.5v8A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5v-10Z"/><path d="M3.5 10h17"/>',
    scan: '<path d="M7 3H5a2 2 0 0 0-2 2v2M17 3h2a2 2 0 0 1 2 2v2M7 21H5a2 2 0 0 1-2-2v-2M17 21h2a2 2 0 0 0 2-2v-2"/><path d="M8 8h8v8H8z"/>',
    convert: '<path d="M17 3h4v4M21 3l-6 6M7 21H3v-4M3 21l6-6"/><path d="M14 15h5M14 18h3M5 6h5M5 9h3"/>',
    wallet: '<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4H19a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6.5A2.5 2.5 0 0 1 4 17.5v-11Z"/><path d="M4 8h14.5A2.5 2.5 0 0 1 21 10.5V15h-5a2.5 2.5 0 0 1 0-5h5"/><circle cx="16" cy="12.5" r=".8" fill="currentColor" stroke="none"/>',
    settings: '<path d="M12 8.5A3.5 3.5 0 1 0 12 15.5 3.5 3.5 0 0 0 12 8.5Z"/><path d="m19.4 15 .1.1a2 2 0 1 1-2.8 2.8l-.1-.1a2 2 0 0 0-3.4 1.4v.3a2 2 0 1 1-4 0v-.2a2 2 0 0 0-3.4-1.5l-.1.1A2 2 0 1 1 3 15.1l.1-.1A2 2 0 0 0 1.6 11.6h-.2a2 2 0 1 1 0-4h.2A2 2 0 0 0 3 4.2l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a2 2 0 0 0 3.4-1.4V0a2 2 0 1 1 4 0v.2a2 2 0 0 0 3.4 1.5l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a2 2 0 0 0 1.4 3.4h.2a2 2 0 1 1 0 4h-.2a2 2 0 0 0-1.4 3.4Z" transform="translate(1.2 1.8) scale(.9)"/>',
    upload: '<path d="M12 16V4M7.5 8.5 12 4l4.5 4.5M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
    chevron: '<path d="m9 18 6-6-6-6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    x: '<path d="m6 6 12 12M18 6 6 18"/>',
    file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="m4 17 4.5-4.5 3 3 2-2L20 18"/>',
    pdf: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h5M8 16h8M8 12h5"/>',
    cloud: '<path d="M7.5 18h10a4.5 4.5 0 0 0 .6-9A6.5 6.5 0 0 0 5.7 8.2 4.5 4.5 0 0 0 7.5 18Z"/>',
    lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
    arrow: '<path d="M5 19 19 5M8 5h11v11"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    spark: '<path d="m12 3-1.4 5.6L5 10l5.6 1.4L12 17l1.4-5.6L19 10l-5.6-1.4L12 3ZM19 16l-.6 2.4L16 19l2.4.6L19 22l.6-2.4L22 19l-2.4-.6L19 16Z"/>',
  };
  return `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.info}</svg>`;
}

function brandMark() {
  return '<span class="brand-mark" aria-hidden="true"><span></span><span></span></span>';
}

function viewMeta(view) {
  const metadata = {
    workspace: { eyebrow: 'Visão geral', title: 'Workspace', description: 'Um ponto de partida calmo para organizar o que precisa ser lido, convertido ou estruturado.' },
    library: { eyebrow: 'NEXUS Workspace', title: 'Biblioteca', description: 'Seus documentos ficam aqui, com origem e status sempre visíveis.' },
    scanner: { eyebrow: 'NEXUS Engine', title: 'Scanner', description: 'Reconheça imagens localmente e revise o texto antes de exportar.' },
    converter: { eyebrow: 'NEXUS Engine', title: 'Conversor', description: 'Exporte resultados OCR locais para formatos úteis.' },
    expenses: { eyebrow: 'NEXUS Data', title: 'Despesas', description: 'Registros financeiros estruturados, sempre sujeitos à sua revisão.' },
    settings: { eyebrow: 'Workspace', title: 'Configurações', description: 'Preferências locais e conexões do seu ambiente NEXUS.' },
  };
  return metadata[view] || metadata.workspace;
}

function renderSidebar() {
  return `<aside class="sidebar">
    <div class="brand-lockup">
      ${brandMark()}
      <div><strong>NEXUS</strong><span>document workspace</span></div>
    </div>
    <div class="local-status"><span class="status-dot"></span><span>Modo local</span><span class="status-pill">OFFLINE READY</span></div>
    <div class="nav-label">Área de trabalho</div>
    <nav class="primary-nav" aria-label="Navegação principal">
      ${navItems.map((item) => `<button class="nav-item ${state.view === item.id ? 'is-active' : ''}" data-action="navigate" data-view="${item.id}">
        <span class="nav-icon">${icon(item.icon, 17)}</span><span class="nav-copy"><b>${item.label}</b><small>${item.hint}</small></span>${item.id === 'library' && state.documents.length ? `<span class="nav-count">${state.documents.length}</span>` : ''}
      </button>`).join('')}
    </nav>
    <div class="nav-label nav-label-lower">Sistema</div>
    <button class="nav-item ${state.view === 'settings' ? 'is-active' : ''}" data-action="navigate" data-view="settings"><span class="nav-icon">${icon('settings', 17)}</span><span class="nav-copy"><b>Configurações</b><small>Preferências e conexões</small></span></button>
    <div class="sidebar-bottom">
      <div class="sync-card"><div class="sync-icon">${icon('cloud', 16)}</div><div><strong>Sincronização</strong><span>Não configurada</span></div><button class="mini-button" data-action="firebase-info" aria-label="Ver status da sincronização">${icon('arrow', 14)}</button></div>
      <div class="user-row"><div class="avatar">N</div><div class="user-copy"><b>Ambiente local</b><span>Firebase não conectado</span></div><button class="dots-button" data-action="firebase-info" aria-label="Ver configuração">•••</button></div>
    </div>
  </aside>`;
}

function renderTopbar() {
  const meta = viewMeta(state.view);
  return `<header class="topbar">
    <div class="breadcrumbs"><span>NEXUS</span><span class="crumb-separator">/</span><strong>${meta.title}</strong></div>
    <div class="topbar-actions">
      <span class="secure-note">${icon('lock', 13)} seus arquivos permanecem locais</span>
      <button class="icon-button" data-action="firebase-info" aria-label="Status das conexões">${icon('bell', 18)}<i></i></button>
      <button class="profile-button" data-action="firebase-info"><span class="avatar small">N</span><span>Local</span>${icon('down', 14)}</button>
    </div>
  </header>`;
}

function renderViewHeader() {
  const meta = viewMeta(state.view);
  return `<div class="view-header"><div><div class="eyebrow">${meta.eyebrow}</div><h1>${meta.title}</h1><p>${meta.description}</p></div>${state.view === 'workspace' || state.view === 'library' ? `<button class="button button-primary" data-action="import">${icon('upload', 16)}<span>Importar documento</span></button>` : ''}</div>`;
}

function renderEmptyState({ iconName = 'file', title, body, actionLabel, action = 'import', subtle = false }) {
  return `<div class="empty-state ${subtle ? 'empty-state-subtle' : ''}"><div class="empty-icon">${icon(iconName, 24)}</div><h3>${title}</h3><p>${body}</p>${actionLabel ? `<button class="button ${subtle ? 'button-ghost' : 'button-secondary'}" data-action="${action}">${icon(action === 'import' ? 'upload' : 'plus', 16)}${actionLabel}</button>` : ''}</div>`;
}

function renderDocumentRow(document) {
  const isPdf = document.mimeType === 'application/pdf';
  const statusLabel = document.status === 'processed' ? 'OCR pronto' : document.status === 'processing' ? 'processando' : 'local';
  return `<div class="document-row" data-document-id="${document.id}">
    <div class="file-type ${isPdf ? 'is-pdf' : 'is-image'}">${icon(isPdf ? 'pdf' : 'image', 19)}</div>
    <div class="document-main"><strong title="${escapeHtml(document.name)}">${escapeHtml(document.name)}</strong><span>${isPdf ? 'PDF' : 'Imagem'} · ${formatBytes(document.size)}</span></div>
    <div class="document-status"><span class="status-dot ${document.status === 'processed' ? 'is-processed' : ''}"></span> ${statusLabel}</div>
    <div class="document-date">${formatDate(document.createdAt)}</div>
    <button class="row-action" data-action="open-document" data-document-id="${document.id}" aria-label="Abrir ${escapeHtml(document.name)}">${icon('chevron', 17)}</button>
  </div>`;
}

function renderRecentDocuments() {
  if (!state.documents.length) {
    return renderEmptyState({ iconName: 'folder', title: 'Seu workspace começa aqui', body: 'Importe uma imagem ou PDF para criar sua primeira entrada local. O original será preservado no dispositivo.', actionLabel: 'Importar primeiro documento' });
  }
  return `<div class="document-list">${state.documents.slice(0, 4).map(renderDocumentRow).join('')}</div><button class="inline-link" data-action="navigate" data-view="library">Ver todos os documentos ${icon('arrow', 14)}</button>`;
}

function renderWorkspace() {
  return `<section class="workspace-view">${renderViewHeader()}
    <div class="hero-panel"><div class="hero-copy"><div class="hero-kicker"><span class="kicker-mark">${brandMark()}</span> NEXUS ENGINE <span class="kicker-line"></span> LOCAL FIRST</div><h2>Transforme documentos<br /><em>em próximos passos.</em></h2><p>Importe, visualize e organize seus arquivos em um ambiente feito para reduzir trabalho manual — sem tirar o controle das suas mãos.</p><div class="hero-actions"><button class="button button-primary" data-action="import">${icon('upload', 16)} Importar documento</button><button class="button button-ghost" data-action="navigate" data-view="library">Abrir biblioteca ${icon('arrow', 15)}</button></div></div><div class="flow-visual"><div class="flow-orbit orbit-one"></div><div class="flow-orbit orbit-two"></div><div class="flow-core">${brandMark()}<span>NEXUS</span></div><div class="flow-node node-a"><span>${icon('file', 14)}</span> documento</div><div class="flow-node node-b"><span>${icon('spark', 14)}</span> estrutura</div><div class="flow-node node-c"><span>${icon('check', 14)}</span> pronto</div></div></div>
    <div class="metrics-row"><div class="metric-card"><div class="metric-label">Documentos locais ${icon('info', 13)}</div><strong>${state.documents.length.toString().padStart(2, '0')}</strong><span>${state.documents.length ? 'persistidos localmente' : 'aguardando importação'}</span></div><div class="metric-card"><div class="metric-label">Processamentos</div><strong>${Object.keys(state.ocrResults).length.toString().padStart(2, '0')}</strong><span>resultados OCR salvos</span></div><div class="metric-card"><div class="metric-label">Estado do ambiente</div><strong class="metric-state"><i></i> local</strong><span>pronto para trabalhar offline</span></div><div class="metric-card metric-accent"><div class="metric-label">Fase atual</div><strong>OCR</strong><span>texto editável e revisão humana ${icon('arrow', 13)}</span></div></div>
    <div class="section-heading"><div><div class="eyebrow">Atividade recente</div><h2>Seus documentos</h2></div><button class="text-button" data-action="navigate" data-view="library">Biblioteca completa ${icon('arrow', 14)}</button></div><div class="recent-panel">${renderRecentDocuments()}</div>
    <div class="section-heading tool-heading"><div><div class="eyebrow">NEXUS modules</div><h2>Escolha uma ferramenta</h2></div><span class="muted-caption">fundação da Fase 1</span></div><div class="tool-grid">${renderToolCard('scanner', 'Scanner', 'Prepare capturas e imagens para o motor OCR.', 'scan', 'Abrir scanner')} ${renderToolCard('converter', 'Conversor', 'Tenha um caminho claro entre formatos documentais.', 'convert', 'Ver conversor')} ${renderToolCard('expenses', 'Despesas', 'Estruture comprovantes depois da sua revisão.', 'wallet', 'Abrir despesas')}</div>
  </section>`;
}

function renderToolCard(view, title, description, iconName, actionLabel) {
  return `<button class="tool-card" data-action="navigate" data-view="${view}"><div class="tool-card-icon">${icon(iconName, 20)}</div><div class="tool-card-copy"><strong>${title}</strong><span>${description}</span><small>${actionLabel} ${icon('arrow', 13)}</small></div></button>`;
}

function renderLibrary() {
  const filtered = state.documents.filter((document) => document.name.toLowerCase().includes(state.search.toLowerCase().trim()));
  return `<section class="library-view">${renderViewHeader()}<div class="library-toolbar"><label class="search-field">${icon('search', 17)}<input data-search placeholder="Pesquisar documentos" value="${escapeHtml(state.search)}" /><kbd>⌘ K</kbd></label><div class="toolbar-actions"><button class="button button-ghost" data-action="create-folder">${icon('plus', 16)} Nova pasta</button><button class="button button-primary" data-action="import">${icon('upload', 16)} Importar</button></div></div><div class="library-summary"><span>${filtered.length} ${filtered.length === 1 ? 'documento' : 'documentos'} no armazenamento local</span><span class="summary-right">${icon('lock', 13)} armazenamento local</span></div>${filtered.length ? `<div class="document-list library-list">${filtered.map(renderDocumentRow).join('')}</div>` : renderEmptyState({ iconName: state.search ? 'search' : 'folder', title: state.search ? 'Nenhum resultado' : 'Biblioteca vazia', body: state.search ? 'Tente outro termo ou limpe sua pesquisa.' : 'Os documentos importados aparecerão aqui e sobreviverão a recarregamentos.', actionLabel: state.search ? 'Limpar pesquisa' : 'Importar documento', action: state.search ? 'clear-search' : 'import', subtle: true })}</section>`;
}

function renderToolView(view) {
  if (view === 'converter') return renderConverterView();
  const images = state.documents.filter((document) => document.mimeType.startsWith('image/'));
  const selected = images.find((document) => document.id === state.selectedDocumentId) || images[0];
  const result = selected ? state.ocrResults[selected.id] : null;
  const processing = state.processing?.documentId === selected?.id ? state.processing : null;
  return `<section class="tool-view">${renderViewHeader()}<div class="scanner-workbench"><div class="scanner-select-panel"><div class="eyebrow">Entrada local</div><h3>Escolha uma imagem para reconhecer</h3><p>O original fica no dispositivo. O OCR trabalha em uma cópia pré-processada.</p><button class="button button-primary scanner-import" data-action="import">${icon('upload', 16)} Importar imagem</button><div class="scanner-doc-list">${images.length ? images.map((document) => `<button class="scanner-doc ${selected?.id === document.id ? 'is-selected' : ''}" data-action="select-scan" data-document-id="${document.id}"><span class="file-type is-image">${icon('image', 17)}</span><span><strong>${escapeHtml(document.name)}</strong><small>${document.status === 'processed' ? 'OCR pronto' : 'aguardando OCR'} · ${formatBytes(document.size)}</small></span>${selected?.id === document.id ? icon('check', 15) : ''}</button>`).join('') : '<div class="scanner-no-docs">Nenhuma imagem importada ainda.</div>'}</div></div><div class="scanner-result-panel">${selected ? `<div class="scanner-result-head"><div><div class="eyebrow">Reconhecimento / ${escapeHtml(selected.name)}</div><h3>${result ? 'Texto reconhecido' : 'Pronto para processar'}</h3></div><button class="button button-primary" data-action="run-ocr" data-document-id="${selected.id}" ${processing ? 'disabled' : ''}>${icon(processing ? 'spark' : 'scan', 15)} ${processing ? 'Processando…' : result ? 'Processar novamente' : 'Executar OCR'}</button></div>${processing ? `<div class="processing-box"><div class="processing-spinner"></div><div><strong>${escapeHtml(processing.label)}</strong><span>${Math.round((processing.progress || 0) * 100)}% · o worker permanece no dispositivo</span></div></div>` : result ? `<div class="ocr-result-meta"><span>${icon('check', 13)} ${result.confidence}% de confiança geral</span><span>${result.words?.length || 0} palavras mapeadas</span><span>salvo no IndexedDB</span></div><textarea class="ocr-editor" data-ocr-editor data-document-id="${selected.id}" aria-label="Texto OCR editável">${escapeHtml(result.text)}</textarea><div class="ocr-actions"><button class="button button-secondary" data-action="export-txt" data-document-id="${selected.id}">${icon('file', 14)} Baixar TXT</button><button class="button button-ghost" data-action="export-pdf" data-document-id="${selected.id}">${icon('pdf', 14)} Baixar PDF</button></div>` : `<div class="scanner-placeholder">${icon('scan', 28)}<h4>Resultado ainda não criado</h4><p>Execute o OCR para gerar texto, confiança, linhas e palavras revisáveis.</p></div>`}` : `<div class="scanner-placeholder">${icon('image', 28)}<h4>Importe uma imagem para começar</h4><p>JPG, JPEG, PNG e WebP são suportados nesta fase.</p></div>`}</div></div><div class="pipeline-card"><div class="pipeline-heading"><div><span class="eyebrow">Pipeline local</span><h3>Importar · preparar · reconhecer · revisar</h3></div><span class="phase-badge">FASE 2 / OCR</span></div><div class="pipeline-steps"><div class="pipeline-step is-current"><span>01</span><strong>Importar</strong><small>Blob local</small></div><div class="pipeline-connector"></div><div class="pipeline-step"><span>02</span><strong>Preparar</strong><small>contraste</small></div><div class="pipeline-connector"></div><div class="pipeline-step"><span>03</span><strong>Reconhecer</strong><small>por + eng</small></div><div class="pipeline-connector"></div><div class="pipeline-step"><span>04</span><strong>Revisar</strong><small>texto editável</small></div></div></div></section>`;
}

function renderConverterView() {
  const processed = state.documents.filter((document) => state.ocrResults[document.id]);
  return `<section class="tool-view">${renderViewHeader()}<div class="converter-summary"><div><div class="eyebrow">NEXUS Engine / saída</div><h2>Exporte somente o que foi revisado.</h2><p>TXT, PDF, DOCX e XLSX são gerados localmente a partir de resultados OCR persistidos no IndexedDB. Nenhum documento é enviado para a nuvem.</p></div><div class="converter-count"><strong>${processed.length.toString().padStart(2, '0')}</strong><span>resultados disponíveis</span></div></div><div class="format-strip"><span class="format-chip is-primary"><b>DOCX</b><small>editável</small></span><span class="format-chip is-primary"><b>XLSX</b><small>estruturado</small></span><span class="format-chip"><b>PDF</b><small>visual</small></span><span class="format-chip"><b>TXT</b><small>plano</small></span></div><div class="converter-list">${processed.length ? processed.map((document) => { const result = state.ocrResults[document.id]; return `<div class="converter-row"><div class="file-type is-image">${icon(document.mimeType === 'application/pdf' ? 'pdf' : 'image', 18)}</div><div class="document-main"><strong>${escapeHtml(document.name)}</strong><span>${result.confidence}% confiança · ${result.text.length} caracteres · ${result.words?.length || 0} palavras</span></div><div class="converter-actions"><button class="button button-ghost" data-action="export-txt" data-document-id="${document.id}">${icon('file', 14)} TXT</button><button class="button button-ghost" data-action="export-pdf" data-document-id="${document.id}">${icon('pdf', 14)} PDF</button><button class="button button-secondary" data-action="export-docx" data-document-id="${document.id}">DOCX</button><button class="button button-primary" data-action="export-xlsx" data-document-id="${document.id}">XLSX</button></div></div>`; }).join('') : renderEmptyState({ iconName: 'convert', title: 'Nada pronto para converter', body: 'Importe uma imagem no Scanner, execute o OCR e revise o texto antes de exportar.', actionLabel: 'Abrir Scanner', action: 'navigate-scanner', subtle: true })}</div><div class="converter-roadmap"><div class="eyebrow">Próximas saídas</div><span>DOCX editável com títulos e tabelas</span><span>XLSX com resumo, linhas e palavras</span><span>PDF multipágina</span></div></section>`;
}

function renderExpenses() {
  return `<section class="expenses-view">${renderViewHeader()}<div class="data-empty-layout"><div class="data-empty-main">${renderEmptyState({ iconName: 'wallet', title: 'Seu controle começa com um comprovante', body: 'Depois que o OCR e o extrator determinístico estiverem conectados, você poderá revisar itens, totais e categorias antes de salvar qualquer registro.', actionLabel: 'Importar comprovante', action: 'import' })}</div><aside class="data-side-panel"><div class="eyebrow">NEXUS Data</div><h3>Transparência por padrão</h3><p>Cada valor terá origem no documento, nível de confiança e aviso quando a soma dos itens não fechar com o total.</p><div class="side-rule"></div><div class="side-item">${icon('check', 15)} nenhum lançamento sem revisão</div><div class="side-item">${icon('check', 15)} sem conexão bancária no MVP</div><div class="side-item">${icon('check', 15)} exportação CSV/XLSX planejada</div></aside></div></section>`;
}

function renderSettings() {
  return `<section class="settings-view">${renderViewHeader()}<div class="settings-grid"><div class="settings-card settings-card-wide"><div class="settings-card-heading"><div class="settings-symbol">${icon('cloud', 20)}</div><div><div class="eyebrow">Conta e sincronização</div><h3>Firebase Authentication</h3></div><span class="integration-status">não configurado</span></div><p>O NEXUS está pronto para receber um projeto Firebase real. Nenhuma credencial foi incluída nesta fundação; os arquivos e resultados OCR continuam no armazenamento local.</p><div class="settings-notice">${icon('info', 15)} Para ativar login Google e sincronização, adicione as configurações do seu próprio projeto Firebase e valide as regras por UID.</div><button class="button button-secondary" data-action="firebase-info">Ver o que será necessário ${icon('arrow', 14)}</button></div><div class="settings-card"><div class="eyebrow">Privacidade</div><h3>Local-first</h3><p>O processamento OCR atual ocorre no navegador e não envia documentos automaticamente.</p><div class="setting-toggle-row"><span>${icon('lock', 15)} arquivos originais locais</span><span class="toggle is-on"><i></i></span></div></div><div class="settings-card"><div class="eyebrow">Ambiente</div><h3>Fase atual</h3><p>Persistência local, OCR web e exportação TXT/PDF. Firebase e Android entram nos próximos ciclos.</p><div class="phase-progress"><span style="width: 28%"></span></div><small>2 de 9 fases planejadas</small></div></div></section>`;
}

function renderMainContent() {
  if (state.view === 'workspace') return renderWorkspace();
  if (state.view === 'library') return renderLibrary();
  if (state.view === 'scanner' || state.view === 'converter') return renderToolView(state.view);
  if (state.view === 'expenses') return renderExpenses();
  return renderSettings();
}

function renderTabs() {
  if (!state.openTabs.length) return '';
  return `<div class="open-tabs" role="tablist" aria-label="Documentos abertos">${state.openTabs.map((documentId) => { const document = state.documents.find((item) => item.id === documentId); if (!document) return ''; return `<button class="open-tab" role="tab" data-action="open-document" data-document-id="${document.id}">${icon(document.mimeType === 'application/pdf' ? 'pdf' : 'image', 14)}<span>${escapeHtml(document.name)}</span><i data-action="close-tab" data-document-id="${document.id}">${icon('x', 12)}</i></button>`; }).join('')}</div>`;
}

function render() {
  root.innerHTML = `<div class="app-shell">${renderSidebar()}<div class="main-shell">${renderTopbar()}${renderTabs()}<main class="main-content">${renderMainContent()}</main></div><nav class="mobile-nav" aria-label="Navegação mobile">${navItems.slice(0, 4).map((item) => `<button class="mobile-nav-item ${state.view === item.id ? 'is-active' : ''}" data-action="navigate" data-view="${item.id}">${icon(item.icon, 18)}<span>${item.label}</span></button>`).join('')}</nav></div><div class="toast-region" aria-live="polite">${state.toast ? `<div class="toast"><span class="toast-check">${icon(state.toast.type === 'error' ? 'info' : 'check', 15)}</span><span>${escapeHtml(state.toast.message)}</span></div>` : ''}</div>`;
  bindDynamicInputs();
}

function bindDynamicInputs() {
  const input = root.querySelector('[data-search]');
  if (input) {
    input.addEventListener('input', (event) => {
      state.search = event.target.value;
      render();
      const nextInput = root.querySelector('[data-search]');
      if (nextInput) { nextInput.focus(); nextInput.setSelectionRange(state.search.length, state.search.length); }
    });
  }
}

function toast(message, type = 'success') {
  state.toast = { message, type };
  render();
  window.clearTimeout(toast.timer);
  toast.timer = window.setTimeout(() => { state.toast = null; render(); }, 3600);
}

function showDocument(documentId) {
  const document = state.documents.find((item) => item.id === documentId);
  if (!document) return;
  if (!state.openTabs.includes(documentId)) state.openTabs.push(documentId);
  toast(`${document.name} está aberto na aba de trabalho.`);
}

async function handleFiles(fileList) {
  const accepted = [];
  const rejected = [];
  const allowed = {
    '.jpg': ['image/jpeg'], '.jpeg': ['image/jpeg'], '.png': ['image/png'], '.webp': ['image/webp'], '.pdf': ['application/pdf'],
  };
  for (const file of [...fileList]) {
    const extension = `.${file.name.split('.').pop().toLowerCase()}`;
    const allowedMimes = allowed[extension];
    const typeMatches = !file.type || (allowedMimes && allowedMimes.includes(file.type));
    if (!allowedMimes || !typeMatches) { rejected.push(`${file.name}: formato não suportado`); continue; }
    if (file.size > 25 * 1024 * 1024) { rejected.push(`${file.name}: acima de 25 MB`); continue; }
    const document = { id: window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`, name: file.name, originalName: file.name, mimeType: file.type || allowedMimes[0], size: file.size, createdAt: new Date(), status: 'local', file, previewUrl: file.type?.startsWith('image/') ? URL.createObjectURL(file) : null };
    await saveDocument(document);
    state.documents.unshift(document);
    accepted.push(document);
  }
  if (accepted.length) {
    if ((state.view === 'scanner' || state.view === 'converter') && !state.selectedDocumentId) state.selectedDocumentId = accepted[0].id;
    if (state.view !== 'scanner' && state.view !== 'converter') {
      state.view = 'library';
      window.history.pushState({ view: 'library' }, '', '/library');
    }
    toast(`${accepted.length} ${accepted.length === 1 ? 'documento importado' : 'documentos importados'} no IndexedDB local.`);
  }
  if (rejected.length) window.setTimeout(() => toast(rejected[0], 'error'), accepted.length ? 900 : 0);
  render();
}

async function hydrateLocalState() {
  try {
    state.documents = await listDocuments();
    for (const document of state.documents) {
      if (document.file instanceof Blob && document.mimeType.startsWith('image/')) document.previewUrl = URL.createObjectURL(document.file);
      if (document.status === 'processed') {
        const result = await getOcrResult(document.id);
        if (result) state.ocrResults[document.id] = result;
      }
    }
    render();
  } catch (error) {
    toast(`Não foi possível abrir o armazenamento local: ${error.message}`, 'error');
  }
}

async function processOcr(documentId) {
  const document = state.documents.find((item) => item.id === documentId);
  if (!document || state.processing) return;
  state.processing = { documentId, progress: 0, label: 'Iniciando processamento local' };
  document.status = 'processing';
  await saveDocument(document);
  render();
  try {
    const { recognizeImage } = await import('./engine/ocr-provider.js');
    const result = await recognizeImage(document, (progress) => {
      state.processing = { documentId, progress: progress.progress || 0, label: progress.label || 'Processando' };
      render();
    });
    state.ocrResults[documentId] = result;
    document.status = 'processed';
    state.processing = null;
    await saveDocument(document);
    toast(`OCR concluído com ${result.confidence}% de confiança geral.`);
  } catch (error) {
    document.status = 'local';
    state.processing = null;
    await saveDocument(document);
    toast(`OCR não concluído: ${error.message}`, 'error');
  }
  render();
}

async function exportDocumentAction(action, document, result) {
  const { exportDocx, exportPdf, exportText, exportXlsx } = await import('./services/converter.js');
  if (action === 'export-txt') exportText(document, result.text);
  if (action === 'export-pdf') exportPdf(document, result.text);
  if (action === 'export-docx') await exportDocx(document, result);
  if (action === 'export-xlsx') exportXlsx(document, result);
}

root.addEventListener('click', (event) => {
  const target = event.target.closest('[data-action]');
  if (!target) return;
  const action = target.dataset.action;
  if (action === 'navigate') navigate(target.dataset.view);
  if (action === 'navigate-scanner') navigate('scanner');
  if (action === 'import') fileInput.click();
  if (action === 'open-document') showDocument(target.dataset.documentId);
  if (action === 'select-scan') { state.selectedDocumentId = target.dataset.documentId; render(); }
  if (action === 'run-ocr') processOcr(target.dataset.documentId);
  if (action === 'export-txt' || action === 'export-pdf' || action === 'export-docx' || action === 'export-xlsx') {
    const document = state.documents.find((item) => item.id === target.dataset.documentId);
    const result = state.ocrResults[target.dataset.documentId];
    if (!document || !result) { toast('Execute e revise o OCR antes de exportar.', 'error'); return; }
    exportDocumentAction(action, document, result)
      .then(() => toast(`${({ 'export-txt': 'TXT', 'export-pdf': 'PDF', 'export-docx': 'DOCX', 'export-xlsx': 'XLSX' })[action]} gerado localmente.`))
      .catch((error) => toast(`Exportação não concluída: ${error.message}`, 'error'));
  }
  if (action === 'close-tab') {
    event.stopPropagation();
    state.openTabs = state.openTabs.filter((id) => id !== target.dataset.documentId);
    render();
  }
  if (action === 'firebase-info') toast('Firebase será conectado após você fornecer a configuração do seu projeto.');
  if (action === 'create-folder') toast('Pastas entram na próxima iteração da biblioteca.');
  if (action === 'clear-search') { state.search = ''; render(); }
  if (action === 'info-toast') toast(`${target.dataset.message} — disponível no próximo ciclo.`);
});

fileInput.addEventListener('change', (event) => {
  if (event.target.files?.length) handleFiles(event.target.files);
  fileInput.value = '';
});

root.addEventListener('change', async (event) => {
  const editor = event.target.closest('[data-ocr-editor]');
  if (!editor) return;
  const previous = state.ocrResults[editor.dataset.documentId];
  if (!previous) return;
  state.ocrResults[editor.dataset.documentId] = await saveOcrResult({ ...previous, text: editor.value });
  toast('Texto revisado salvo no IndexedDB local.');
});

root.addEventListener('dragover', (event) => { event.preventDefault(); root.classList.add('is-dragging'); });
root.addEventListener('dragleave', (event) => { if (event.target === root) root.classList.remove('is-dragging'); });
root.addEventListener('drop', (event) => { event.preventDefault(); root.classList.remove('is-dragging'); if (event.dataTransfer.files?.length) handleFiles(event.dataTransfer.files); });
window.addEventListener('popstate', () => { state.view = getViewFromLocation(); render(); });

render();
hydrateLocalState();
