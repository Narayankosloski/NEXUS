import { createWorker } from 'tesseract.js';
import { preprocessImage } from './image-preprocessor.js';
import { saveOcrResult } from '../services/local-db.js';

let workerPromise;
let activeProgressHandler = null;

const STATUS_LABELS = {
  'loading tesseract core': 'Carregando núcleo Tesseract',
  'initializing tesseract': 'Inicializando motor OCR',
  'loading language traineddata': 'Baixando/carregando idiomas (por + eng)',
  'initializing api': 'Preparando reconhecedor',
  'recognizing text': 'Reconhecendo texto na imagem',
};

function emitProgress(message) {
  if (!activeProgressHandler) return;
  const label = message?.label || STATUS_LABELS[message?.status] || 'Processando no dispositivo';
  activeProgressHandler({
    status: message?.status || 'processing',
    progress: typeof message?.progress === 'number' ? message.progress : 0,
    label,
  });
}

async function getWorker() {
  if (!workerPromise) {
    workerPromise = createWorker('por+eng', 1, {
      logger: (message) => emitProgress(message),
    }).catch((error) => {
      workerPromise = undefined;
      throw error;
    });
  }
  return workerPromise;
}

export async function recognizeImage(document, onProgress) {
  if (!document?.file || !document.mimeType.startsWith('image/')) {
    throw new Error('O OCR local da Fase 2 aceita imagens JPG, PNG e WebP.');
  }
  activeProgressHandler = onProgress || null;
  try {
    emitProgress({ status: 'preprocessing', progress: 0.08, label: 'Preparando contraste e escala' });
    const preparedImage = await preprocessImage(document.file);
    if (!preparedImage) {
      throw new Error('Falha ao gerar imagem pré-processada.');
    }
    emitProgress({ status: 'loading', progress: 0.15, label: 'Carregando modelos português + inglês' });
    const worker = await getWorker();
    const result = await worker.recognize(preparedImage, {}, { blocks: true, hocr: true });
    const { data } = result;
    const ocr = await saveOcrResult({
      documentId: document.id,
      text: data.text || '',
      confidence: Math.round(data.confidence || 0),
      words: (data.words || []).map(({ text, confidence, bbox }) => ({ text, confidence, bbox })),
      lines: (data.lines || []).map(({ text, confidence, bbox }) => ({ text, confidence, bbox })),
      blocks: (data.blocks || []).map(({ text, confidence, bbox }) => ({ text, confidence, bbox })),
      edited: false,
    });
    emitProgress({ status: 'complete', progress: 1, label: 'OCR concluído' });
    return ocr;
  } finally {
    activeProgressHandler = null;
  }
}

export async function terminateOcrWorker() {
  if (workerPromise) {
    const worker = await workerPromise;
    await worker.terminate();
    workerPromise = undefined;
  }
}
