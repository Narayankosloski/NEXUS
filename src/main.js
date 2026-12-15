import './styles.css';
import {
  clearLocalWorkspace,
  deleteDocument,
  getOcrResult,
  listDocuments,
  saveDocument,
  saveOcrResult,
  saveSyncedDocumentMetadata,
  saveSyncedOcrResult,
  updateDocumentStatus,
} from './services/local-db.js';
import { isFirebaseConfigured } from './services/firebase-config.js';

let firebaseServicePromise;

function getFirebaseService() {
  firebaseServicePromise ||= import('./services/firebase.js');
  return firebaseServicePromise;
}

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

const rawBase = import.meta.env.BASE_URL || '/';
const BASE_PATH = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;

try {
  const redirectPath = window.sessionStorage.getItem('nexus:redirect');
  if (redirectPath) {
    window.sessionStorage.removeItem('nexus:redirect');
    if (redirectPath.startsWith(BASE_PATH)) {
      window.history.replaceState(null, '', redirectPath);
    }
  }
} catch (_error) {}

const routes = new Set([...navItems.map((item) => item.id), 'settings']);
const state = {
  view: getViewFromLocation(),
  documents: [],
  openTabs: [],
  activeDocumentId: null,
  search: '',
  toast: null,
  selectedDocumentId: null,
  ocrResults: {},
  processing: null,
  confirmDeleteId: null,
  confirmDeleteAccount: false,
  confirmClearWorkspace: false,
  previewCollapsed: false,
  firebase: {
    status: isFirebaseConfigured ? 'loading' : 'unconfigured',
    user: null,
    lastSyncAt: null,
    error: null,
  },
};

let pendingSaveTimer = null;
let pendingSaveDocumentId = null;

function routeUrl(view) {
  return view === 'workspace' ? BASE_PATH : `${BASE_PATH}${view}`;
}

function getViewFromLocation() {
  let path = window.location.pathname || '/';
  if (BASE_PATH !== '/' && path.startsWith(BASE_PATH)) {
    path = path.slice(BASE_PATH.length);
  } else if (BASE_PATH !== '/' && path === BASE_PATH.slice(0, -1)) {
    path = '';
  }
  const view = path.replace(/^\/+|\/+$/g, '') || 'workspace';
  return routes.has(view) ? view : 'workspace';
}

function navigate(view) {
  if (!routes.has(view)) return;
  state.view = view;
  state.confirmDeleteId = null;
  state.confirmClearWorkspace = false;
  window.history.pushState({ view }, '', routeUrl(view));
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
    .format(new Date(date))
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
    download: '<path d="M12 4v12M7.5 11.5 12 16l4.5-4.5M5 18h14"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
    chevron: '<path d="m9 18 6-6-6-6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    x: '<path d="m6 6 12 12M18 6 6 18"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3"/>',
    eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/>',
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

function firebaseStatus() {
  const { status, user, lastSyncAt } = state.firebase;
  if (status === 'unconfigured') return { label: 'Não configurado', detail: 'Configure o Firebase', connected: false };
  if (status === 'loading') return { label: 'Conectando', detail: 'Verificando sessão', connected: false };
  if (status === 'error') return { label: 'Erro de conexão', detail: 'Verifique as credenciais', connected: false };
  if (status === 'signed-in') {
    return {
      label: user?.displayName || user?.email || 'Conta conectada',
      detail: lastSyncAt ? `Sincronizado em ${formatDate(lastSyncAt)}` : 'Pronto para sincronizar',
      connected: true,
    };
  }
  return { label: 'Offline', detail: 'Entrar para sincronizar', connected: false };
}

function firebaseStatusBadge() {
  const status = firebaseStatus();
  if (status.connected) return `<span class="integration-status is-connected">conectado</span>`;
  if (state.firebase.status === 'loading') return `<span class="integration-status">carregando</span>`;
  if (state.firebase.status === 'error') return `<span class="integration-status is-error">erro</span>`;
  if (state.firebase.status === 'unconfigured') return `<span class="integration-status">não configurado</span>`;
  return `<span class="integration-status">aguardando login</span>`;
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
    <div class="local-status"><span class="status-dot"></span><span>${firebaseStatus().connected ? 'Nuvem conectada' : 'Modo local'}</span><span class="status-pill">${firebaseStatus().connected ? 'SYNC READY' : 'LOCAL FIRST'}</span></div>
    <div class="nav-label">Área de trabalho</div>
    <nav class="primary-nav" aria-label="Navegação principal">
      ${navItems.map((item) => `<button class="nav-item ${state.view === item.id ? 'is-active' : ''}" data-action="navigate" data-view="${item.id}">
        <span class="nav-icon">${icon(item.icon, 17)}</span><span class="nav-copy"><b>${item.label}</b><small>${item.hint}</small></span>${item.id === 'library' && state.documents.length ? `<span class="nav-count">${state.documents.length}</span>` : ''}
      </button>`).join('')}
    </nav>
    <div class="nav-label nav-label-lower">Sistema</div>
    <button class="nav-item ${state.view === 'settings' ? 'is-active' : ''}" data-action="navigate" data-view="settings"><span class="nav-icon">${icon('settings', 17)}</span><span class="nav-copy"><b>Configurações</b><small>Preferências e conexões</small></span></button>
    <div class="sidebar-bottom">
      <div class="sync-card"><div class="sync-icon">${icon('cloud', 16)}</div><div><strong>Sincronização</strong><span>${firebaseStatus().detail}</span></div><button class="mini-button" data-action="firebase-info" aria-label="Ver status da sincronização">${icon('arrow', 14)}</button></div>
      <div class="user-row"><div class="avatar">${state.firebase.user?.photoURL ? `<img src="${escapeHtml(state.firebase.user.photoURL)}" alt="" />` : (state.firebase.user?.displayName?.[0] || 'N')}</div><div class="user-copy"><b>${escapeHtml(firebaseStatus().label)}</b><span>${state.firebase.user ? 'Firebase conectado' : 'Firebase não conectado'}</span></div><button class="dots-button" data-action="firebase-info" aria-label="Ver configuração">•••</button></div>
    </div>
  </aside>`;
}

function renderTopbar() {
  const meta = viewMeta(state.view);
  return `<header class="topbar">
    <div class="breadcrumbs"><span>NEXUS</span><span class="crumb-separator">/</span><strong>${meta.title}</strong></div>
    <div class="topbar-actions">
      <span class="secure-note">${icon('lock', 13)} ${state.firebase.user ? 'sincronização por UID' : 'seus arquivos permanecem locais'}</span>
      <button class="icon-button" data-action="firebase-info" aria-label="Status das conexões">${icon('bell', 18)}<i></i></button>
      <button class="profile-button" data-action="firebase-info"><span class="avatar small">${state.firebase.user?.displayName?.[0] || 'N'}</span><span>${state.firebase.user ? 'Conta' : 'Local'}</span>${icon('down', 14)}</button>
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
  const isConfirming = state.confirmDeleteId === document.id;
  return `<div class="document-row" data-document-id="${document.id}">
    <div class="file-type ${isPdf ? 'is-pdf' : 'is-image'}">${icon(isPdf ? 'pdf' : 'image', 19)}</div>
    <div class="document-main"><strong title="${escapeHtml(document.name)}">${escapeHtml(document.name)}</strong><span>${isPdf ? 'PDF' : 'Imagem'} · ${formatBytes(document.size)}</span></div>
    <div class="document-status"><span class="status-dot ${document.status === 'processed' ? 'is-processed' : ''}"></span> ${statusLabel}</div>
    <div class="document-date">${formatDate(document.createdAt)}</div>
    <div class="row-actions">
      ${isConfirming
        ? `<button class="row-confirm-delete" data-action="confirm-delete-document" data-document-id="${document.id}">Excluir</button><button class="row-cancel-delete" data-action="cancel-delete-document">Cancelar</button>`
        : `${state.firebase.user && document.file instanceof Blob ? `<button class="row-action" data-action="backup-original" data-document-id="${document.id}" aria-label="Fazer backup de ${escapeHtml(document.name)} no Storage" title="Backup explícito no Cloud Storage">${icon('cloud', 15)}</button>` : ''}<button class="row-action" data-action="delete-document" data-document-id="${document.id}" aria-label="Excluir ${escapeHtml(document.name)}" title="Excluir documento">${icon('trash', 15)}</button><button class="row-action" data-action="open-document" data-document-id="${document.id}" aria-label="Abrir ${escapeHtml(document.name)}" title="Abrir documento">${icon('chevron', 17)}</button>`}
    </div>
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
    <div class="metrics-row"><div class="metric-card"><div class="metric-label">Documentos locais ${icon('info', 13)}</div><strong>${state.documents.length.toString().padStart(2, '0')}</strong><span>${state.documents.length ? 'persistidos localmente' : 'aguardando importação'}</span></div><div class="metric-card"><div class="metric-label">Processamentos</div><strong>${Object.keys(state.ocrResults).length.toString().padStart(2, '0')}</strong><span>resultados OCR salvos</span></div><div class="metric-card"><div class="metric-label">Estado do ambiente</div><strong class="metric-state"><i></i> local</strong><span>armazenamento no dispositivo</span></div><div class="metric-card metric-accent"><div class="metric-label">Fase atual</div><strong>OCR</strong><span>texto editável e revisão humana ${icon('arrow', 13)}</span></div></div>
    <div class="section-heading"><div><div class="eyebrow">Atividade recente</div><h2>Seus documentos</h2></div><button class="text-button" data-action="navigate" data-view="library">Biblioteca completa ${icon('arrow', 14)}</button></div><div class="recent-panel">${renderRecentDocuments()}</div>
    <div class="section-heading tool-heading"><div><div class="eyebrow">NEXUS modules</div><h2>Escolha uma ferramenta</h2></div><span class="muted-caption">módulos locais · Fase 2</span></div><div class="tool-grid">${renderToolCard('scanner', 'Scanner', 'Prepare capturas e imagens para o motor OCR.', 'scan', 'Abrir scanner')} ${renderToolCard('converter', 'Conversor', 'Tenha um caminho claro entre formatos documentais.', 'convert', 'Ver conversor')} ${renderToolCard('expenses', 'Despesas', 'Estruture comprovantes depois da sua revisão.', 'wallet', 'Abrir despesas')}</div>
  </section>`;
}

function renderToolCard(view, title, description, iconName, actionLabel) {
  return `<button class="tool-card" data-action="navigate" data-view="${view}"><div class="tool-card-icon">${icon(iconName, 20)}</div><div class="tool-card-copy"><strong>${title}</strong><span>${description}</span><small>${actionLabel} ${icon('arrow', 13)}</small></div></button>`;
}

function renderActivePdfBanner() {
  if (!state.activeDocumentId) return '';
  const document = state.documents.find((item) => item.id === state.activeDocumentId && item.mimeType === 'application/pdf');
  if (!document) return '';
  return `<div class="pdf-preview-card">
    <div class="pdf-preview-head">
      <div class="file-type is-pdf">${icon('pdf', 20)}</div>
      <div class="pdf-preview-meta">
        <div class="eyebrow">Documento PDF aberto</div>
        <strong>${escapeHtml(document.name)}</strong>
        <span>${formatBytes(document.size)} · armazenado localmente · leitura/OCR de PDF planejada para a próxima iteração</span>
      </div>
      <div class="pdf-preview-actions">
        <button class="button button-secondary" data-action="download-original" data-document-id="${document.id}">${icon('download', 14)} Baixar original</button>
        <button class="button button-ghost" data-action="close-tab" data-document-id="${document.id}">${icon('x', 14)} Fechar</button>
      </div>
    </div>
  </div>`;
}

function renderLibrary() {
  const filtered = state.documents.filter((document) => document.name.toLowerCase().includes(state.search.toLowerCase().trim()));
  return `<section class="library-view">${renderViewHeader()}${renderActivePdfBanner()}<div class="library-toolbar"><label class="search-field">${icon('search', 17)}<input data-search placeholder="Pesquisar documentos" value="${escapeHtml(state.search)}" /><kbd>⌘ K</kbd></label><div class="toolbar-actions"><button class="button button-ghost" data-action="create-folder">${icon('plus', 16)} Nova pasta</button><button class="button button-primary" data-action="import">${icon('upload', 16)} Importar</button></div></div><div class="library-summary"><span>${filtered.length} ${filtered.length === 1 ? 'documento' : 'documentos'} no armazenamento local</span><span class="summary-right">${icon('lock', 13)} armazenamento local</span></div>${filtered.length ? `<div class="document-list library-list">${filtered.map(renderDocumentRow).join('')}</div>` : renderEmptyState({ iconName: state.search ? 'search' : 'folder', title: state.search ? 'Nenhum resultado' : 'Biblioteca vazia', body: state.search ? 'Tente outro termo ou limpe sua pesquisa.' : 'Os documentos importados aparecerão aqui e sobreviverão a recarregamentos.', actionLabel: state.search ? 'Limpar pesquisa' : 'Importar documento', action: state.search ? 'clear-search' : 'import', subtle: true })}</section>`;
}

function renderPipelineCard(selected, result, processing) {
  const step = processing ? 3 : result ? 4 : selected ? 2 : 1;
  return `<div class="pipeline-card"><div class="pipeline-heading"><div><span class="eyebrow">Pipeline local</span><h3>Importar · preparar · reconhecer · revisar</h3></div><span class="phase-badge">FASE 2 / OCR</span></div><div class="pipeline-steps">
    <div class="pipeline-step ${step === 1 ? 'is-current' : 'is-complete'}"><span>01</span><strong>Importar</strong><small>Blob local</small></div><div class="pipeline-connector"></div>
    <div class="pipeline-step ${step === 2 ? 'is-current' : step > 2 ? 'is-complete' : ''}"><span>02</span><strong>Preparar</strong><small>contraste</small></div><div class="pipeline-connector"></div>
    <div class="pipeline-step ${step === 3 ? 'is-current' : step > 3 ? 'is-complete' : ''}"><span>03</span><strong>Reconhecer</strong><small>por + eng</small></div><div class="pipeline-connector"></div>
    <div class="pipeline-step ${step === 4 ? 'is-current' : ''}"><span>04</span><strong>Revisar</strong><small>texto editável</small></div>
  </div></div>`;
}

function renderToolView(view) {
  if (view === 'converter') return renderConverterView();
  const images = state.documents.filter((document) => document.mimeType.startsWith('image/'));
  const selected = images.find((document) => document.id === state.selectedDocumentId) || images[0];
  const result = selected ? state.ocrResults[selected.id] : null;
  const processing = state.processing?.documentId === selected?.id ? state.processing : null;
  const progressPercent = processing ? Math.round((processing.progress || 0) * 100) : 0;

  return `<section class="tool-view">${renderViewHeader()}<div class="scanner-workbench"><div class="scanner-select-panel"><div class="eyebrow">Entrada local</div><h3>Escolha uma imagem para reconhecer</h3><p>O original fica no dispositivo. O OCR trabalha em uma cópia pré-processada.</p><button class="button button-primary scanner-import" data-action="import">${icon('upload', 16)} Importar imagem</button><div class="scanner-doc-list">${images.length ? images.map((document) => `<button class="scanner-doc ${selected?.id === document.id ? 'is-selected' : ''}" data-action="select-scan" data-document-id="${document.id}"><span class="file-type is-image">${icon('image', 17)}</span><span><strong>${escapeHtml(document.name)}</strong><small>${document.status === 'processed' ? 'OCR pronto' : 'aguardando OCR'} · ${formatBytes(document.size)}</small></span>${selected?.id === document.id ? icon('check', 15) : ''}</button>`).join('') : '<div class="scanner-no-docs">Nenhuma imagem importada ainda.</div>'}</div></div><div class="scanner-result-panel">${selected ? `<div class="scanner-result-head"><div><div class="eyebrow">Reconhecimento / ${escapeHtml(selected.name)}</div><h3>${result ? 'Texto reconhecido' : 'Pronto para processar'}</h3></div><div class="scanner-head-actions">${selected.previewUrl ? `<button class="button button-ghost" data-action="toggle-preview">${icon('eye', 14)} ${state.previewCollapsed ? 'Mostrar imagem' : 'Ocultar imagem'}</button>` : ''}<button class="button button-primary" data-action="run-ocr" data-document-id="${selected.id}" ${processing ? 'disabled' : ''}>${icon(processing ? 'spark' : 'scan', 15)} ${processing ? 'Processando…' : result ? 'Processar novamente' : 'Executar OCR'}</button></div></div>${selected.previewUrl && !state.previewCollapsed ? `<div class="scanner-preview-box"><img src="${selected.previewUrl}" alt="Pré-visualização de ${escapeHtml(selected.name)}" /></div>` : ''}${processing ? `<div class="processing-box" data-processing-doc="${selected.id}"><div class="processing-spinner"></div><div class="processing-copy"><strong data-processing-label>${escapeHtml(processing.label)}</strong><span data-processing-progress>${progressPercent}% · o worker permanece no dispositivo</span><div class="processing-bar"><i data-processing-bar style="width: ${progressPercent}%"></i></div></div></div>` : result ? `<div class="ocr-result-meta"><span>${icon('check', 13)} ${result.confidence}% de confiança geral</span><span>${result.words?.length || 0} palavras mapeadas</span><span data-save-status>${result.edited ? 'editado · salvo no IndexedDB' : 'salvo no IndexedDB'}</span></div><textarea class="ocr-editor" data-ocr-editor data-document-id="${selected.id}" aria-label="Texto OCR editável">${escapeHtml(result.text)}</textarea><div class="ocr-actions"><button class="button button-secondary" data-action="export-txt" data-document-id="${selected.id}">${icon('file', 14)} Baixar TXT</button><button class="button button-ghost" data-action="export-pdf" data-document-id="${selected.id}">${icon('pdf', 14)} Baixar PDF</button><button class="button button-ghost" data-action="export-docx" data-document-id="${selected.id}">Baixar DOCX</button></div>` : `<div class="scanner-placeholder">${icon('scan', 28)}<h4>Resultado ainda não criado</h4><p>Execute o OCR para gerar texto, confiança, linhas e palavras revisáveis.</p></div>`}` : `<div class="scanner-placeholder">${icon('image', 28)}<h4>Importe uma imagem para começar</h4><p>JPG, JPEG, PNG e WebP são suportados nesta fase.</p></div>`}</div></div>${renderPipelineCard(selected, result, processing)}</section>`;
}

function renderConverterView() {
  const processed = state.documents.filter((document) => state.ocrResults[document.id]);
  return `<section class="tool-view">${renderViewHeader()}<div class="converter-summary"><div><div class="eyebrow">NEXUS Engine / saída</div><h2>Exporte somente o que foi revisado.</h2><p>TXT, PDF, DOCX e XLSX são gerados localmente a partir de resultados OCR persistidos no IndexedDB. Nenhum documento é enviado para a nuvem.</p></div><div class="converter-count"><strong>${processed.length.toString().padStart(2, '0')}</strong><span>resultados disponíveis</span></div></div><div class="format-strip"><span class="format-chip is-primary"><b>DOCX</b><small>editável</small></span><span class="format-chip is-primary"><b>XLSX</b><small>estruturado</small></span><span class="format-chip"><b>PDF</b><small>multipágina</small></span><span class="format-chip"><b>TXT</b><small>plano</small></span></div><div class="converter-list">${processed.length ? processed.map((document) => { const result = state.ocrResults[document.id]; return `<div class="converter-row"><div class="file-type is-image">${icon(document.mimeType === 'application/pdf' ? 'pdf' : 'image', 18)}</div><div class="document-main"><strong>${escapeHtml(document.name)}</strong><span>${result.confidence}% confiança · ${result.text.length} caracteres · ${result.words?.length || 0} palavras${result.edited ? ' · revisado' : ''}</span></div><div class="converter-actions"><button class="button button-ghost" data-action="export-txt" data-document-id="${document.id}">${icon('file', 14)} TXT</button><button class="button button-ghost" data-action="export-pdf" data-document-id="${document.id}">${icon('pdf', 14)} PDF</button><button class="button button-secondary" data-action="export-docx" data-document-id="${document.id}">DOCX</button><button class="button button-primary" data-action="export-xlsx" data-document-id="${document.id}">XLSX</button></div></div>`; }).join('') : renderEmptyState({ iconName: 'convert', title: 'Nada pronto para converter', body: 'Importe uma imagem no Scanner, execute o OCR e revise o texto antes de exportar.', actionLabel: 'Abrir Scanner', action: 'navigate-scanner', subtle: true })}</div><div class="converter-roadmap"><div class="eyebrow">Próximas saídas</div><span>DOCX com tabelas de campos extraídos</span><span>XLSX financeiro com validação de totais</span><span>PDF com fonte Unicode incorporada</span></div></section>`;
}

function renderExpenses() {
  return `<section class="expenses-view">${renderViewHeader()}<div class="data-empty-layout"><div class="data-empty-main">${renderEmptyState({ iconName: 'wallet', title: 'Seu controle começa com um comprovante', body: 'Depois que o OCR e o extrator determinístico estiverem conectados, você poderá revisar itens, totais e categorias antes de salvar qualquer registro.', actionLabel: 'Importar comprovante', action: 'import' })}</div><aside class="data-side-panel"><div class="eyebrow">NEXUS Data</div><h3>Transparência por padrão</h3><p>Cada valor terá origem no documento, nível de confiança e aviso quando a soma dos itens não fechar com o total.</p><div class="side-rule"></div><div class="side-item">${icon('check', 15)} nenhum lançamento sem revisão</div><div class="side-item">${icon('check', 15)} sem conexão bancária no MVP</div><div class="side-item">${icon('check', 15)} exportação CSV/XLSX planejada</div></aside></div></section>`;
}

function renderSettings() {
  const firebase = state.firebase;
  const accountActions = firebase.user
    ? state.confirmDeleteAccount
      ? `<div class="danger-confirm"><span>Excluir a conta e todos os dados da nuvem?</span><button class="button button-danger" data-action="firebase-delete-confirm">Excluir conta</button><button class="button button-ghost" data-action="firebase-delete-cancel">Cancelar</button></div>`
      : `<button class="button button-primary" data-action="firebase-sync">${icon('cloud', 15)} Sincronizar agora</button><button class="button button-ghost" data-action="firebase-logout">Sair da conta</button><button class="button button-danger" data-action="firebase-delete">Excluir conta</button>`
    : `<button class="button button-primary" data-action="firebase-login">${icon('cloud', 15)} Entrar com Google</button>`;
  const accountMessage = firebase.status === 'unconfigured'
    ? 'O projeto ainda não possui credenciais Firebase neste ambiente. Crie .env.local usando .env.example e informe o projeto real.'
    : firebase.user
      ? `Sessão persistente de ${escapeHtml(firebase.user.email || firebase.user.displayName || 'Google')}. Firestore e Storage são isolados pelo UID.`
      : 'Entre com Google para habilitar a sincronização manual de metadados e resultados OCR revisados.';
  const errorNotice = firebase.error
    ? `<div class="settings-notice is-error">${icon('info', 15)} ${escapeHtml(firebase.error)}</div>`
    : '';

  return `<section class="settings-view">${renderViewHeader()}<div class="settings-grid"><div class="settings-card settings-card-wide"><div class="settings-card-heading"><div class="settings-symbol">${icon('cloud', 20)}</div><div><div class="eyebrow">Conta e sincronização</div><h3>Firebase Authentication</h3></div>${firebaseStatusBadge()}</div><p>${accountMessage}</p>${errorNotice}<div class="settings-notice">${icon('info', 15)} Documentos e OCR continuam no IndexedDB. A sincronização envia metadados e texto revisado; o backup do original no Storage exige uma ação explícita.</div><div class="settings-actions">${accountActions}</div></div><div class="settings-card"><div class="eyebrow">Privacidade e armazenamento</div><h3>Local-first (IndexedDB)</h3><p>O processamento OCR ocorre no navegador sem envio automático de documentos. Na primeira execução, o Tesseract baixa os modelos de idioma (por + eng).</p><div class="setting-toggle-row"><span>${icon('lock', 15)} ${state.documents.length} ${state.documents.length === 1 ? 'documento salvo' : 'documentos salvos'}</span>${state.documents.length ? (state.confirmClearWorkspace ? `<span class="confirm-inline"><button class="button button-danger" data-action="confirm-clear-workspace">Confirmar limpeza</button><button class="button button-ghost" data-action="cancel-clear-workspace">Cancelar</button></span>` : `<button class="button button-ghost" data-action="clear-workspace">${icon('trash', 14)} Limpar dados locais</button>`) : '<span class="toggle is-on"><i></i></span>'}</div></div><div class="settings-card"><div class="eyebrow">Ambiente</div><h3>Fase atual</h3><p>Persistência local (Dexie), OCR web (Tesseract.js), exportação local e integração Firebase preparada para configuração real.</p><div class="phase-progress"><span style="width: 34%"></span></div><small>2 de 9 fases planejadas</small></div></div></section>`;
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
  const activeTabId = state.view === 'scanner' ? state.selectedDocumentId : state.activeDocumentId;
  return `<div class="open-tabs" role="tablist" aria-label="Documentos abertos">${state.openTabs.map((documentId) => {
    const document = state.documents.find((item) => item.id === documentId);
    if (!document) return '';
    const isActive = activeTabId === document.id;
    return `<button class="open-tab ${isActive ? 'is-active' : ''}" role="tab" aria-selected="${isActive ? 'true' : 'false'}" data-action="open-document" data-document-id="${document.id}">${icon(document.mimeType === 'application/pdf' ? 'pdf' : 'image', 14)}<span>${escapeHtml(document.name)}</span><i data-action="close-tab" data-document-id="${document.id}">${icon('x', 12)}</i></button>`;
  }).join('')}</div>`;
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
      if (nextInput) {
        nextInput.focus();
        nextInput.setSelectionRange(state.search.length, state.search.length);
      }
    });
  }
}

function toast(message, type = 'success') {
  state.toast = { message, type };
  render();
  window.clearTimeout(toast.timer);
  toast.timer = window.setTimeout(() => {
    state.toast = null;
    render();
  }, 3600);
}

function revokePreviewUrl(document) {
  if (document?.previewUrl) {
    URL.revokeObjectURL(document.previewUrl);
    document.previewUrl = null;
  }
}

function openDocument(documentId) {
  const document = state.documents.find((item) => item.id === documentId);
  if (!document) return;
  if (!state.openTabs.includes(documentId)) state.openTabs.push(documentId);
  state.activeDocumentId = documentId;
  if (document.mimeType.startsWith('image/')) {
    state.selectedDocumentId = documentId;
    navigate('scanner');
    return;
  }
  navigate('library');
}

function downloadOriginalFile(documentId) {
  const document = state.documents.find((item) => item.id === documentId);
  if (!(document?.file instanceof Blob)) {
    toast('Arquivo original indisponível nesta sessão.', 'error');
    return;
  }
  const url = URL.createObjectURL(document.file);
  const link = window.document.createElement('a');
  link.href = url;
  link.download = document.originalName || document.name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function removeDocument(documentId) {
  const document = state.documents.find((item) => item.id === documentId);
  if (!document) return;
  if (state.processing?.documentId === documentId) {
    toast('Aguarde a conclusão do OCR antes de excluir este documento.', 'error');
    return;
  }
  await flushPendingOcrEdit(documentId);
  revokePreviewUrl(document);
  await deleteDocument(documentId);
  state.documents = state.documents.filter((item) => item.id !== documentId);
  state.openTabs = state.openTabs.filter((id) => id !== documentId);
  delete state.ocrResults[documentId];
  if (state.selectedDocumentId === documentId) state.selectedDocumentId = null;
  if (state.activeDocumentId === documentId) state.activeDocumentId = null;
  state.confirmDeleteId = null;
  toast(`${document.name} removido do armazenamento local.`);
}

async function handleClearWorkspace() {
  if (state.processing) {
    toast('Aguarde o OCR atual finalizar antes de limpar os dados.', 'error');
    return;
  }
  window.clearTimeout(pendingSaveTimer);
  pendingSaveTimer = null;
  pendingSaveDocumentId = null;
  for (const document of state.documents) revokePreviewUrl(document);
  await clearLocalWorkspace();
  state.documents = [];
  state.openTabs = [];
  state.ocrResults = {};
  state.selectedDocumentId = null;
  state.activeDocumentId = null;
  state.confirmClearWorkspace = false;
  toast('Armazenamento local limpo.');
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
    const mimeType = file.type || allowedMimes[0];
    const document = {
      id: window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`,
      name: file.name,
      originalName: file.name,
      mimeType,
      size: file.size,
      createdAt: new Date(),
      status: 'local',
      file,
      previewUrl: mimeType.startsWith('image/') ? URL.createObjectURL(file) : null,
    };
    await saveDocument(document);
    state.documents.unshift(document);
    accepted.push(document);
  }
  if (accepted.length) {
    const firstImage = accepted.find((doc) => doc.mimeType.startsWith('image/'));
    if ((state.view === 'scanner' || state.view === 'converter') && firstImage && !state.selectedDocumentId) {
      state.selectedDocumentId = firstImage.id;
    }
    if (state.view !== 'scanner' && state.view !== 'converter') {
      state.view = 'library';
      window.history.pushState({ view: 'library' }, '', routeUrl('library'));
    }
    toast(`${accepted.length} ${accepted.length === 1 ? 'documento importado' : 'documentos importados'} no IndexedDB local.`);
  }
  if (rejected.length) window.setTimeout(() => toast(rejected[0], 'error'), accepted.length ? 900 : 0);
  render();
}

async function syncCurrentWorkspace() {
  const uid = state.firebase.user?.uid;
  if (!uid) {
    toast('Entre com uma conta antes de sincronizar.', 'error');
    return;
  }
  try {
    await flushPendingOcrEdit();
    const { syncWorkspaceToCloud } = await getFirebaseService();
    const summary = await syncWorkspaceToCloud(uid, state.documents, state.ocrResults);
    state.firebase.lastSyncAt = new Date();
    state.firebase.error = null;
    toast(`${summary.synced} documentos e ${summary.ocrResults} resultados OCR sincronizados.`);
  } catch (error) {
    state.firebase.error = error.message;
    toast(`Sincronização não concluída: ${error.message}`, 'error');
  }
  render();
}

async function handleFirebaseLogin() {
  try {
    state.firebase.error = null;
    state.firebase.status = 'loading';
    render();
    const { signInWithGoogle } = await getFirebaseService();
    const user = await signInWithGoogle();
    state.firebase.user = user;
    state.firebase.status = 'signed-in';
    render();
    toast(`Conta ${user.displayName || user.email} conectada.`);
  } catch (error) {
    state.firebase.status = 'error';
    state.firebase.error = error.message;
    toast(`Login não concluído: ${error.message}`, 'error');
    render();
  }
}

async function handleFirebaseLogout() {
  try {
    const { signOutFromFirebase } = await getFirebaseService();
    await signOutFromFirebase();
    state.firebase.user = null;
    state.firebase.status = 'signed-out';
    state.firebase.lastSyncAt = null;
    render();
    toast('Sessão Firebase encerrada. Os dados locais foram preservados.');
  } catch (error) {
    state.firebase.error = error.message;
    toast(`Não foi possível sair: ${error.message}`, 'error');
    render();
  }
}

async function handleDeleteAccount() {
  const uid = state.firebase.user?.uid;
  if (!uid) return;
  try {
    const { deleteFirebaseAccount } = await getFirebaseService();
    await deleteFirebaseAccount(uid);
    state.firebase.user = null;
    state.firebase.status = 'signed-out';
    state.firebase.lastSyncAt = null;
    state.firebase.confirmDeleteAccount = false;
    state.confirmDeleteAccount = false;
    render();
    toast('Conta e dados da nuvem excluídos. Os dados locais foram preservados.');
  } catch (error) {
    state.firebase.error = error.message;
    toast(`Exclusão não concluída: ${error.message}`, 'error');
    render();
  }
}

async function handleBackupOriginal(documentId) {
  const document = state.documents.find((item) => item.id === documentId);
  const uid = state.firebase.user?.uid;
  if (!document || !uid) {
    toast('Entre com uma conta para criar o backup.', 'error');
    return;
  }
  try {
    const { backupOriginalToStorage } = await getFirebaseService();
    await backupOriginalToStorage(uid, document);
    toast('Original enviado ao Cloud Storage da sua conta.');
  } catch (error) {
    toast(`Backup não concluído: ${error.message}`, 'error');
  }
}

async function mergeCloudWorkspace(user) {
  const { pullWorkspaceFromCloud } = await getFirebaseService();
  const cloud = await pullWorkspaceFromCloud(user.uid);
  for (const document of cloud.documents) {
    await saveSyncedDocumentMetadata(document);
  }
  for (const result of Object.values(cloud.ocrResults)) {
    await saveSyncedOcrResult(result);
  }
  state.documents = await listDocuments();
  for (const document of state.documents) {
    if (document.file instanceof Blob && document.mimeType.startsWith('image/')) {
      document.previewUrl = URL.createObjectURL(document.file);
    }
    const result = await getOcrResult(document.id);
    if (result) state.ocrResults[document.id] = result;
  }
  render();
}

async function initializeFirebase() {
  if (!isFirebaseConfigured) {
    state.firebase.status = 'unconfigured';
    render();
    return;
  }
  try {
    const { observeFirebaseAuth } = await getFirebaseService();
    await observeFirebaseAuth(async (user) => {
      state.firebase.user = user;
      state.firebase.status = user ? 'signed-in' : 'signed-out';
      state.firebase.error = null;
      render();
      if (user) {
        try {
          await mergeCloudWorkspace(user);
        } catch (error) {
          state.firebase.error = `Sessão válida, mas a recuperação da nuvem falhou: ${error.message}`;
          render();
        }
      }
    });
  } catch (error) {
    state.firebase.status = 'error';
    state.firebase.error = error.message;
    render();
  }
}

async function hydrateLocalState() {
  try {
    state.documents = await listDocuments();
    for (const document of state.documents) {
      if (document.file instanceof Blob && document.mimeType.startsWith('image/')) {
        document.previewUrl = URL.createObjectURL(document.file);
      }
      if (document.status === 'processed' || document.status === 'processing') {
        const result = await getOcrResult(document.id);
        if (result) {
          state.ocrResults[document.id] = result;
          if (document.status === 'processing') {
            document.status = 'processed';
            await updateDocumentStatus(document.id, 'processed');
          }
        } else if (document.status === 'processing') {
          document.status = 'local';
          await updateDocumentStatus(document.id, 'local');
        }
      }
    }
    render();
  } catch (error) {
    toast(`Não foi possível abrir o armazenamento local: ${error.message}`, 'error');
  }
}

function updateProcessingProgressInPlace(documentId, progress) {
  const box = root.querySelector(`[data-processing-doc="${documentId}"]`);
  if (!box) return false;
  const labelEl = box.querySelector('[data-processing-label]');
  const progressEl = box.querySelector('[data-processing-progress]');
  const barEl = box.querySelector('[data-processing-bar]');
  const pct = Math.round((progress.progress || 0) * 100);
  if (labelEl) labelEl.textContent = progress.label || 'Processando';
  if (progressEl) progressEl.textContent = `${pct}% · o worker permanece no dispositivo`;
  if (barEl) barEl.style.width = `${pct}%`;
  return true;
}

async function processOcr(documentId) {
  const document = state.documents.find((item) => item.id === documentId);
  if (!document || state.processing) return;
  await flushPendingOcrEdit(documentId);
  state.processing = { documentId, progress: 0, label: 'Iniciando processamento local' };
  document.status = 'processing';
  await updateDocumentStatus(document.id, 'processing');
  render();
  try {
    const { recognizeImage } = await import('./engine/ocr-provider.js');
    const result = await recognizeImage(document, (progress) => {
      state.processing = { documentId, progress: progress.progress || 0, label: progress.label || 'Processando' };
      if (!updateProcessingProgressInPlace(documentId, state.processing)) {
        render();
      }
    });
    state.ocrResults[documentId] = result;
    document.status = 'processed';
    state.processing = null;
    await updateDocumentStatus(document.id, 'processed');
    toast(`OCR concluído com ${result.confidence}% de confiança geral.`);
  } catch (error) {
    const previousResult = state.ocrResults[documentId];
    document.status = previousResult ? 'processed' : 'local';
    state.processing = null;
    await updateDocumentStatus(document.id, document.status);
    toast(`OCR não concluído: ${error.message}`, 'error');
  }
  render();
}

async function persistOcrEdit(documentId, showToast = false) {
  const current = state.ocrResults[documentId];
  if (!current) return;
  const saved = await saveOcrResult({
    ...current,
    text: current.text,
    edited: true,
    createdAt: current.createdAt,
  });
  state.ocrResults[documentId] = saved;
  const statusEl = root.querySelector('[data-save-status]');
  if (statusEl) statusEl.textContent = 'editado · salvo no IndexedDB';
  if (showToast) toast('Texto revisado salvo no IndexedDB local.');
}

async function flushPendingOcrEdit(documentId = pendingSaveDocumentId) {
  if (!pendingSaveTimer || !documentId) return;
  if (pendingSaveDocumentId !== documentId) return;
  window.clearTimeout(pendingSaveTimer);
  pendingSaveTimer = null;
  pendingSaveDocumentId = null;
  await persistOcrEdit(documentId, false);
}

async function exportDocumentAction(action, document, result) {
  await flushPendingOcrEdit(document.id);
  const latestResult = state.ocrResults[document.id] || result;
  const { exportDocx, exportPdf, exportText, exportXlsx } = await import('./services/converter.js');
  if (action === 'export-txt') exportText(document, latestResult.text);
  if (action === 'export-pdf') await exportPdf(document, latestResult.text);
  if (action === 'export-docx') await exportDocx(document, latestResult);
  if (action === 'export-xlsx') await exportXlsx(document, latestResult);
}

root.addEventListener('click', (event) => {
  const target = event.target.closest('[data-action]');
  if (!target) return;
  const action = target.dataset.action;
  if (action === 'navigate') navigate(target.dataset.view);
  if (action === 'navigate-scanner') navigate('scanner');
  if (action === 'import') fileInput.click();
  if (action === 'open-document') openDocument(target.dataset.documentId);
  if (action === 'download-original') downloadOriginalFile(target.dataset.documentId);
  if (action === 'delete-document') { state.confirmDeleteId = target.dataset.documentId; render(); }
  if (action === 'cancel-delete-document') { state.confirmDeleteId = null; render(); }
  if (action === 'confirm-delete-document') { removeDocument(target.dataset.documentId); }
  if (action === 'clear-workspace') { state.confirmClearWorkspace = true; render(); }
  if (action === 'cancel-clear-workspace') { state.confirmClearWorkspace = false; render(); }
  if (action === 'confirm-clear-workspace') { handleClearWorkspace(); }
  if (action === 'toggle-preview') { state.previewCollapsed = !state.previewCollapsed; render(); }
  if (action === 'select-scan') {
    flushPendingOcrEdit().finally(() => {
      state.selectedDocumentId = target.dataset.documentId;
      render();
    });
  }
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
    const docId = target.dataset.documentId;
    state.openTabs = state.openTabs.filter((id) => id !== docId);
    if (state.activeDocumentId === docId) state.activeDocumentId = state.openTabs[state.openTabs.length - 1] || null;
    render();
  }
  if (action === 'firebase-info') {
    if (state.firebase.status === 'unconfigured') {
      toast('Configure VITE_FIREBASE_* em .env.local ou nas variáveis do GitHub Actions.', 'error');
    } else if (state.firebase.user) {
      navigate('settings');
    } else {
      toast('Entre com Google em Configurações para habilitar a sincronização.');
    }
  }
  if (action === 'firebase-login') handleFirebaseLogin();
  if (action === 'firebase-logout') handleFirebaseLogout();
  if (action === 'firebase-sync') syncCurrentWorkspace();
  if (action === 'firebase-delete') { state.confirmDeleteAccount = true; render(); }
  if (action === 'firebase-delete-cancel') { state.confirmDeleteAccount = false; render(); }
  if (action === 'firebase-delete-confirm') handleDeleteAccount();
  if (action === 'backup-original') handleBackupOriginal(target.dataset.documentId);
  if (action === 'create-folder') toast('Pastas entram na próxima iteração da biblioteca.');
  if (action === 'clear-search') { state.search = ''; render(); }
});

fileInput.addEventListener('change', (event) => {
  if (event.target.files?.length) handleFiles(event.target.files);
  fileInput.value = '';
});

root.addEventListener('input', (event) => {
  const editor = event.target.closest('[data-ocr-editor]');
  if (!editor) return;
  const docId = editor.dataset.documentId;
  const previous = state.ocrResults[docId];
  if (!previous) return;
  state.ocrResults[docId] = { ...previous, text: editor.value, edited: true };
  const statusEl = root.querySelector('[data-save-status]');
  if (statusEl) statusEl.textContent = 'salvando edição…';
  window.clearTimeout(pendingSaveTimer);
  pendingSaveDocumentId = docId;
  pendingSaveTimer = window.setTimeout(() => {
    pendingSaveTimer = null;
    pendingSaveDocumentId = null;
    persistOcrEdit(docId, false);
  }, 400);
});

root.addEventListener('change', async (event) => {
  const editor = event.target.closest('[data-ocr-editor]');
  if (!editor) return;
  const docId = editor.dataset.documentId;
  const previous = state.ocrResults[docId];
  if (!previous) return;
  window.clearTimeout(pendingSaveTimer);
  pendingSaveTimer = null;
  pendingSaveDocumentId = null;
  state.ocrResults[docId] = { ...previous, text: editor.value, edited: true };
  await persistOcrEdit(docId, true);
});

window.addEventListener('keydown', (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    if (state.view !== 'library') {
      navigate('library');
    }
    const searchInput = root.querySelector('[data-search]');
    if (searchInput) {
      searchInput.focus();
      searchInput.select();
    }
  }
});

root.addEventListener('dragover', (event) => { event.preventDefault(); root.classList.add('is-dragging'); });
root.addEventListener('dragleave', (event) => { if (event.target === root) root.classList.remove('is-dragging'); });
root.addEventListener('drop', (event) => { event.preventDefault(); root.classList.remove('is-dragging'); if (event.dataTransfer.files?.length) handleFiles(event.dataTransfer.files); });
window.addEventListener('popstate', () => { state.view = getViewFromLocation(); render(); });

render();
hydrateLocalState();
initializeFirebase();
