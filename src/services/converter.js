function safeFilename(name) {
  return String(name || 'documento')
    .replace(/\.[^/.]+$/, '')
    .replace(/[^a-z0-9-_]+/gi, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase() || 'documento';
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sanitizePdfText(text) {
  return String(text || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ')
    .replace(/\u2022/g, '*');
}

export function normalizedLines(result) {
  const textLines = String(result?.text || '')
    .split(/\r?\n/)
    .filter((line) => line.length > 0);
  const storedLines = Array.isArray(result?.lines) ? result.lines : [];

  if (!result?.edited && storedLines.length) {
    const storedJoined = storedLines.map((line) => String(line?.text || '').trim()).filter(Boolean).join('\n');
    const textJoined = textLines.map((line) => line.trim()).join('\n');
    if (storedJoined === textJoined) {
      return storedLines;
    }
  }

  const confidenceByLine = new Map();
  for (const line of storedLines) {
    const key = String(line?.text || '').trim();
    if (key && !confidenceByLine.has(key)) confidenceByLine.set(key, line.confidence ?? result?.confidence ?? 0);
  }

  return textLines.map((text) => ({
    text,
    confidence: confidenceByLine.get(text.trim()) ?? result?.confidence ?? 0,
  }));
}

function assertConfirmedText(text) {
  if (!String(text || '').trim()) {
    throw new Error('Não há texto OCR confirmado para exportar.');
  }
}

export function exportText(document, text) {
  assertConfirmedText(text);
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  downloadBlob(blob, `${safeFilename(document.name)}.txt`);
}

export async function exportPdf(document, text) {
  assertConfirmedText(text);
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  const lineHeight = 15.5;
  const footerSpace = 28;
  const maxY = pageHeight - margin - footerSpace;

  let y = margin;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(13);
  const titleLines = pdf.splitTextToSize(sanitizePdfText(document.name || 'Documento'), maxWidth);
  for (const titleLine of titleLines) {
    pdf.text(titleLine, margin, y);
    y += 17;
  }

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(100, 116, 113);
  pdf.text(sanitizePdfText('NEXUS - Exportacao local (OCR revisado)'), margin, y);
  y += 12;
  pdf.setDrawColor(210, 222, 220);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 20;

  pdf.setTextColor(25, 32, 31);
  pdf.setFontSize(11);
  const bodyLines = pdf.splitTextToSize(sanitizePdfText(text), maxWidth);

  for (const line of bodyLines) {
    if (y + lineHeight > maxY) {
      pdf.addPage();
      y = margin;
    }
    pdf.text(line, margin, y);
    y += lineHeight;
  }

  const totalPages = pdf.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    pdf.setPage(page);
    pdf.setFontSize(8.5);
    pdf.setTextColor(120, 134, 132);
    pdf.text(`Pagina ${page} de ${totalPages}`, pageWidth - margin, pageHeight - 24, { align: 'right' });
  }

  pdf.save(`${safeFilename(document.name)}.pdf`);
}

export async function exportDocx(document, result) {
  assertConfirmedText(result?.text);
  const { Document, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } = await import('docx');
  const lines = normalizedLines(result);
  const body = [
    new Paragraph({ text: document.name, heading: HeadingLevel.TITLE }),
    new Paragraph({ children: [new TextRun({ text: 'NEXUS · Documento reconhecido localmente', italics: true, color: '5A716C' })] }),
    new Paragraph({
      text: `Confiança geral: ${result?.confidence ?? 0}% · Fonte: ${result?.source || 'Tesseract.js'} · Origem: ${document.mimeType} · Revisado manualmente: ${result?.edited ? 'Sim' : 'Não'}`,
    }),
    new Paragraph({ text: '' }),
    new Paragraph({ text: 'Texto reconhecido', heading: HeadingLevel.HEADING_1 }),
    ...lines.map((line) => new Paragraph({ text: line.text || '', spacing: { after: 120 } })),
    new Paragraph({ text: '' }),
    new Paragraph({ text: 'Linhas e confiança', heading: HeadingLevel.HEADING_1 }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            new TableCell({ children: [new Paragraph({ text: 'Linha' })] }),
            new TableCell({ children: [new Paragraph({ text: 'Confiança' })] }),
          ],
        }),
        ...lines.map(
          (line, index) =>
            new TableRow({
              children: [
                new TableCell({ children: [new Paragraph({ text: line.text || `Linha ${index + 1}` })] }),
                new TableCell({ children: [new Paragraph({ text: `${Math.round(line.confidence || 0)}%` })] }),
              ],
            }),
        ),
      ],
    }),
  ];
  const docx = new Document({ sections: [{ properties: {}, children: body }] });
  const blob = await Packer.toBlob(docx);
  downloadBlob(blob, `${safeFilename(document.name)}.docx`);
}

export async function exportXlsx(document, result) {
  assertConfirmedText(result?.text);
  const XLSX = await import('xlsx');
  const lines = normalizedLines(result);
  const words = result?.words || [];
  const workbook = XLSX.utils.book_new();
  const summary = [
    ['NEXUS · Documento estruturado'],
    ['Arquivo original', document.name],
    ['Tipo', document.mimeType],
    ['Tamanho (bytes)', document.size],
    ['Confiança geral', `${result?.confidence ?? 0}%`],
    ['Fonte OCR', result?.source || 'Tesseract.js'],
    ['Revisado manualmente', result?.edited ? 'Sim' : 'Não'],
    ['Processado em', new Date(result?.createdAt || Date.now()).toLocaleString('pt-BR')],
    ...(result?.editedAt ? [['Editado em', new Date(result.editedAt).toLocaleString('pt-BR')]] : []),
  ];
  const textRows = lines.map((line, index) => ({
    linha: index + 1,
    texto: line.text || '',
    confianca: Math.round(line.confidence || 0),
  }));
  const wordRows = words.map((word, index) => ({
    palavra: index + 1,
    texto: word.text || '',
    confianca: Math.round(word.confidence || 0),
    esquerda: word.bbox?.x0 ?? '',
    topo: word.bbox?.y0 ?? '',
    direita: word.bbox?.x1 ?? '',
    base: word.bbox?.y1 ?? '',
  }));
  const summarySheet = XLSX.utils.aoa_to_sheet(summary);
  const textSheet = XLSX.utils.json_to_sheet(
    textRows.length ? textRows : [{ linha: 1, texto: result?.text || '', confianca: result?.confidence || 0 }],
  );
  const wordSheet = XLSX.utils.json_to_sheet(
    wordRows.length ? wordRows : [{ palavra: '', texto: 'Nenhuma palavra estruturada disponível', confianca: '' }],
  );
  summarySheet['!cols'] = [{ wch: 24 }, { wch: 58 }];
  textSheet['!cols'] = [{ wch: 10 }, { wch: 90 }, { wch: 14 }];
  wordSheet['!cols'] = [{ wch: 12 }, { wch: 30 }, { wch: 14 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 }];
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Resumo');
  XLSX.utils.book_append_sheet(workbook, textSheet, 'Linhas');
  XLSX.utils.book_append_sheet(workbook, wordSheet, 'Palavras');
  const output = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  downloadBlob(
    new Blob([output], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `${safeFilename(document.name)}.xlsx`,
  );
}
