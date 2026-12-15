import { createWorker } from 'tesseract.js';
import { preprocessImage } from './image-preprocessor.js';
import { saveOcrResult } from '../services/local-db.js';

let workerPromise;

async function getWorker(onProgress) {
  if (!workerPromise) {
    workerPromise = createWorker('por+eng', 1, {
      logger: (message) => onProgress?.(message),
    });
  }
  return workerPromise;
}

export async function recognizeImage(document, onProgress) {
  if (!document?.file || !document.mimeType.startsWith('image/')) {
    throw new Error('O OCR local da Fase 2 aceita imagens JPG, PNG e WebP.');
  }
  onProgress?.({ status: 'preprocessing', progress: 0.08, label: 'Preparando contraste e escala' });
  const preparedImage = await preprocessImage(document.file);
  const worker = await getWorker(onProgress);
  onProgress?.({ status: 'recognizing', progress: 0.2, label: 'Carregando modelos português + inglês' });
  const result = await worker.recognize(preparedImage, {}, { blocks: true, hocr: true });
  const { data } = result;
  const ocr = await saveOcrResult({
    documentId: document.id,
    text: data.text || '',
    confidence: Math.round(data.confidence || 0),
    words: (data.words || []).map(({ text, confidence, bbox }) => ({ text, confidence, bbox })),
    lines: (data.lines || []).map(({ text, confidence, bbox }) => ({ text, confidence, bbox })),
    blocks: (data.blocks || []).map(({ text, confidence, bbox }) => ({ text, confidence, bbox })),
  });
  onProgress?.({ status: 'complete', progress: 1, label: 'OCR concluído' });
  return ocr;
}

export async function terminateOcrWorker() {
  if (workerPromise) {
    const worker = await workerPromise;
    await worker.terminate();
    workerPromise = undefined;
  }
}
