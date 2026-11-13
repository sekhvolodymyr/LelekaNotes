import { t } from "./i18n.js";
import { exportFilename, pdfDefinition, spreadsheetRows, blockText } from '../core/export.mjs';
const fontCache = new Map();
async function fontBytes(filename) {
  if (!fontCache.has(filename)) fontCache.set(filename, fetch(`/fonts/${filename}`).then(async (response) => {
    if (!response.ok) throw new Error(t("Не вдалося завантажити шрифт. Перевір з’єднання й спробуй знову."));
    return new Uint8Array(await response.arrayBuffer());
  }).catch((error) => {fontCache.delete(filename);throw error;}));
  return fontCache.get(filename);
}
function base64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}

async function pdfBlob(snapshot) {
  const { default: pdfMake } = await import('pdfmake/build/pdfmake');
  const font = snapshot.font;
  const [regular, bold] = await Promise.all([fontBytes(font.regular), fontBytes(font.bold)]);
  const definition = pdfDefinition(snapshot);
  const fonts = { DocumentFont: { normal: font.regular, bold: font.bold, italics: font.regular, bolditalics: font.bold } };
  const vfs = { [font.regular]: base64(regular), [font.bold]: base64(bold) };
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(t("Створення PDF зайняло забагато часу. Спробуй менший запис."))), 45000);
    try {pdfMake.createPdf(definition, undefined, fonts, vfs).getBlob((blob) => {clearTimeout(timer);resolve(blob);});}
    catch (error) {clearTimeout(timer);reject(error);}
  });
}
async function docxBlob(snapshot) {
  const { Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType } = await import('docx');
  const [regular, bold] = await Promise.all([fontBytes(snapshot.font.regular), fontBytes(snapshot.font.bold)]);
  const para = (text, options = {}) => new Paragraph({ spacing: { after: 160, line: 300 }, ...options,
    children: String(text ?? '').split('\n').map((line, index) => new TextRun({ text: line, font: snapshot.font.family, ...(index ? { break: 1 } : {}) })) });
  const children = [para(snapshot.title, { heading: HeadingLevel.TITLE }), para([snapshot.date, snapshot.author].filter(Boolean).join(' · ')), ...(snapshot.tags.length ? [para(snapshot.tags.map((tag) => `#${tag}`).join(' '))] : [])];
  for (const block of snapshot.blocks) children.push(para(blockText(block), block.type === 'heading' ? { heading: HeadingLevel.HEADING_1 } : block.type === 'quote' ? { indent: { left: 360 } } : {}));
  if (snapshot.tasks.length) children.push(para(t("Завдання"), { heading: HeadingLevel.HEADING_1 }), ...snapshot.tasks.map((task) => para(`${task.done ? '[x]' : '[ ]'} ${task.title}${task.date ? ` · ${task.date}` : ''}`)));
  if (snapshot.metrics.length) children.push(para(t("Показники дня"), { heading: HeadingLevel.HEADING_1 }), new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [[t("Показник"), t("Значення"), t("Одиниця")], ...snapshot.metrics.map((metric) => [metric.name, metric.value, metric.unit || ''])].map((row) => new TableRow({ children: row.map((value) => new TableCell({ children: [para(value)] })) })) }));
  if (snapshot.replies.length) children.push(para(t("Продовження думки"), { heading: HeadingLevel.HEADING_1 }), ...snapshot.replies.flatMap((reply) => [para(`${reply.author}${reply.time ? ` · ${reply.time.slice(0, 16).replace('T', ' ')}` : ''}${reply.parentId ? t(" · відповідь") : ''}`), para(reply.text, reply.parentId ? { indent: { left: 360 } } : {})]));
  return Packer.toBlob(new Document({ creator: snapshot.author || 'LelekaNotes', title: snapshot.title,
    fonts: [{ name: snapshot.font.family, data: regular, bold }],
    styles: { default: { document: { run: { font: snapshot.font.family, size: 23 }, paragraph: { spacing: { after: 160 } } } } },
    sections: [{ properties: { page: { margin: { top: 960, bottom: 960, left: 1080, right: 1080 } } }, children }] }));
}
async function xlsBlob(snapshot) {
  const XLSX = await import('xlsx');
  const book = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(spreadsheetRows(snapshot))) {
    if (rows.length > 65536) throw new Error(t("У цьому записі забагато рядків для XLS (ліміт 65 536). Розділи його на кілька записів."));
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    sheet['!cols'] = name === t("Запис") ? [{ wch: 20 }, { wch: 95 }, { wch: 14 }] : [{ wch: 30 }, { wch: 75 }, { wch: 24 }, { wch: 38 }, { wch: 38 }];
    XLSX.utils.book_append_sheet(book, sheet, name);
  }
  return new Blob([XLSX.write(book, { bookType: 'biff8', type: 'array' })], { type: 'application/vnd.ms-excel' });
}
export async function saveDocument(snapshot, format) {
  const generate = { pdf: pdfBlob, docx: docxBlob, xls: xlsBlob }[format];
  if (!generate) throw new Error(t("Непідтримуваний формат."));
  const blob = await generate(snapshot);
  if (window.lelekaDesktop?.saveDocument) {
    return window.lelekaDesktop.saveDocument({ filename: exportFilename(snapshot.title, format), bytes: new Uint8Array(await blob.arrayBuffer()) });
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');anchor.href = url;anchor.download = exportFilename(snapshot.title, format);anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
