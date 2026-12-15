import Dexie from 'dexie';

export const localDb = new Dexie('nexus-local-workspace');

localDb.version(1).stores({
  documents: 'id, createdAt, status, mimeType, name',
  ocrResults: 'id, documentId, createdAt',
  operations: 'id, type, status, createdAt',
});

export async function saveDocument(document) {
  const { previewUrl: _ignoredPreviewUrl, ...persisted } = document;
  const record = { ...persisted, file: document.file instanceof Blob ? document.file : undefined };
  await localDb.documents.put(record);
  return record;
}

export async function updateDocumentStatus(documentId, status) {
  await localDb.documents.update(documentId, { status });
}

export async function deleteDocument(documentId) {
  await localDb.transaction('rw', localDb.documents, localDb.ocrResults, async () => {
    await localDb.documents.delete(documentId);
    await localDb.ocrResults.delete(`${documentId}:ocr`);
  });
}

export async function listDocuments() {
  return localDb.documents.orderBy('createdAt').reverse().toArray();
}

export async function saveSyncedDocumentMetadata(document) {
  const { previewUrl: _previewUrl, file: _file, ...metadata } = document;
  const existing = await localDb.documents.get(document.id);
  if (!existing) {
    await localDb.documents.put({
      ...metadata,
      status: metadata.status || 'local',
      syncedFromCloud: true,
    });
    return;
  }
  await localDb.documents.update(document.id, {
    ...metadata,
    syncedFromCloud: true,
  });
}

export async function saveSyncedOcrResult(result) {
  await localDb.ocrResults.put(result);
  const document = await localDb.documents.get(result.documentId);
  if (document) {
    await localDb.documents.update(result.documentId, {
      status: 'processed',
      extractedText: result.text,
      processingMetadata: {
        confidence: result.confidence,
        source: result.source,
        edited: result.edited,
        processedAt: result.createdAt,
        editedAt: result.editedAt,
      },
    });
  }
}

export async function getDocument(documentId) {
  return localDb.documents.get(documentId);
}

function syncEditedLines(text, previousLines = [], fallbackConfidence = 0) {
  const confidenceByText = new Map();
  for (const line of previousLines) {
    const key = String(line?.text || '').trim();
    if (key && !confidenceByText.has(key)) confidenceByText.set(key, line.confidence ?? fallbackConfidence);
  }
  return String(text || '')
    .split(/\r?\n/)
    .filter((line) => line.length > 0)
    .map((lineText) => ({
      text: lineText,
      confidence: confidenceByText.get(lineText.trim()) ?? fallbackConfidence,
    }));
}

export async function saveOcrResult({
  documentId,
  text,
  confidence,
  words = [],
  lines = [],
  blocks = [],
  source = 'tesseract.js',
  edited = false,
  createdAt = null,
}) {
  const now = new Date();
  const normalizedLines = edited ? syncEditedLines(text, lines, confidence) : lines;
  const result = {
    id: `${documentId}:ocr`,
    documentId,
    text,
    confidence,
    words,
    lines: normalizedLines,
    blocks,
    source,
    edited,
    createdAt: createdAt || now,
    editedAt: edited ? now : null,
  };
  await localDb.ocrResults.put(result);
  await localDb.documents.update(documentId, {
    status: 'processed',
    extractedText: text,
    processingMetadata: { confidence, source, edited, processedAt: result.createdAt, editedAt: result.editedAt },
  });
  return result;
}

export async function getOcrResult(documentId) {
  return localDb.ocrResults.get(`${documentId}:ocr`);
}

export async function saveOperation(operation) {
  return localDb.operations.put({ ...operation, createdAt: operation.createdAt || new Date() });
}

export async function clearLocalWorkspace() {
  await Promise.all([localDb.documents.clear(), localDb.ocrResults.clear(), localDb.operations.clear()]);
}
