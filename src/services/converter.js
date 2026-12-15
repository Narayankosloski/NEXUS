import { Document, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from 'docx';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';

function safeFilename(name) {
  return name.replace(/\.[^/.]+$/, '').replace(/[^a-z0-9-_]+/gi, '-').replace(/-+/g, '-').toLowerCase() || 'documento';
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function normalizedLines(result) {
  if (result?.lines?.length) return result.lines;
  return String(result?.text || '').split(/\r?\n/).filter(Boolean).map((text) => ({ text, confidence: result?.confidence || 0 }));
}

export function exportText(document, text) {
  const blob = new Blob([text || ''], { type: 'text/plain;charset=utf-8' });
  downloadBlob(blob, `${safeFilename(document.name)}.txt`);
}

export function exportPdf(document, text) {
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
  const margin = 42;
  const lines = pdf.splitTextToSize(text || 'Nenhum texto OCR disponível.', 595 - margin * 2);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(11);
  pdf.text(lines, margin, margin, { maxWidth: 595 - margin * 2 });
  pdf.save(`${safeFilename(document.name)}.pdf`);
}

export async function exportDocx(document, result) {
  const lines = normalizedLines(result);
  const body = [
    new Paragraph({ text: document.name, heading: HeadingLevel.TITLE }),
    new Paragraph({ children: [new TextRun({ text: 'NEXUS · Documento reconhecido localmente', italics: true, color: '5A716C' })] }),
    new Paragraph({ text: `Confiança geral: ${result?.confidence ?? 0}% · Fonte: Tesseract.js · Origem: ${document.mimeType}` }),
    new Paragraph({ text: '' }),
    new Paragraph({ text: 'Texto reconhecido', heading: HeadingLevel.HEADING_1 }),
    ...lines.map((line) => new Paragraph({ text: line.text || '', spacing: { after: 120 } })),
    new Paragraph({ text: '' }),
    new Paragraph({ text: 'Linhas e confiança', heading: HeadingLevel.HEADING_1 }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({ children: [new TableCell({ children: [new Paragraph({ text: 'Linha' })] }), new TableCell({ children: [new Paragraph({ text: 'Confiança' })] })] }),
        ...lines.map((line, index) => new TableRow({ children: [new TableCell({ children: [new Paragraph({ text: line.text || `Linha ${index + 1}` })] }), new TableCell({ children: [new Paragraph({ text: `${Math.round(line.confidence || 0)}%` })] })] })),
      ],
    }),
  ];
  const docx = new Document({ sections: [{ properties: {}, children: body }] });
  const blob = await Packer.toBlob(docx);
  downloadBlob(blob, `${safeFilename(document.name)}.docx`);
}

export function exportXlsx(document, result) {
  const lines = normalizedLines(result);
  const words = result?.words || [];
  const workbook = XLSX.utils.book_new();
  const summary = [
    ['NEXUS · Documento estruturado'],
    ['Arquivo original', document.name],
    ['Tipo', document.mimeType],
    ['Tamanho', document.size],
    ['Confiança geral', `${result?.confidence ?? 0}%`],
    ['Fonte OCR', result?.source || 'Tesseract.js'],
    ['Processado em', new Date(result?.createdAt || Date.now()).toLocaleString('pt-BR')],
  ];
  const textRows = lines.map((line, index) => ({ linha: index + 1, texto: line.text || '', confianca: Math.round(line.confidence || 0) }));
  const wordRows = words.map((word, index) => ({ palavra: index + 1, texto: word.text || '', confianca: Math.round(word.confidence || 0), esquerda: word.bbox?.x0 ?? '', topo: word.bbox?.y0 ?? '', direita: word.bbox?.x1 ?? '', base: word.bbox?.y1 ?? '' }));
  const summarySheet = XLSX.utils.aoa_to_sheet(summary);
  const textSheet = XLSX.utils.json_to_sheet(textRows.length ? textRows : [{ linha: 1, texto: result?.text || '', confianca: result?.confidence || 0 }]);
  const wordSheet = XLSX.utils.json_to_sheet(wordRows.length ? wordRows : [{ palavra: '', texto: 'Nenhuma palavra estruturada disponível', confianca: '' }]);
  summarySheet['!cols'] = [{ wch: 24 }, { wch: 58 }];
  textSheet['!cols'] = [{ wch: 10 }, { wch: 90 }, { wch: 14 }];
  wordSheet['!cols'] = [{ wch: 12 }, { wch: 30 }, { wch: 14 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 }];
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Resumo');
  XLSX.utils.book_append_sheet(workbook, textSheet, 'Linhas');
  XLSX.utils.book_append_sheet(workbook, wordSheet, 'Palavras');
  const output = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  downloadBlob(new Blob([output], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${safeFilename(document.name)}.xlsx`);
}
