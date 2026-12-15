import Dexie from 'dexie';

export const localDb = new Dexie('nexus-local-workspace');

localDb.version(1).stores({
  documents: 'id, createdAt, status, mimeType, name',
  ocrResults: 'id, documentId, createdAt',
  operations: 'id, type, status, createdAt',
});

export async function saveDocument(document) {
  const record = { ...document, file: document.file instanceof Blob ? document.file : undefined };
  await localDb.documents.put(record);
  return record;
}

export async function listDocuments() {
  return localDb.documents.orderBy('createdAt').reverse().toArray();
}

export async function getDocument(documentId) {
  return localDb.documents.get(documentId);
}

export async function saveOcrResult({ documentId, text, confidence, words = [], lines = [], blocks = [], source = 'tesseract.js' }) {
  const result = {
    id: `${documentId}:ocr`,
    documentId,
    text,
    confidence,
    words,
    lines,
    blocks,
    source,
    createdAt: new Date(),
  };
  await localDb.ocrResults.put(result);
  await localDb.documents.update(documentId, { status: 'processed', extractedText: text, processingMetadata: { confidence, source, processedAt: result.createdAt } });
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
