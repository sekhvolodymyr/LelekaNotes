export const DOCUMENT_FONTS = [
  { id: 'pt-serif', name: 'PT Serif', description: 'Спокійний книжковий', family: 'PT Serif', css: '"PT Serif", Georgia, serif', regular: 'PTSerif-Regular.ttf', bold: 'PTSerif-Bold.ttf' },
  { id: 'pt-sans', name: 'PT Sans', description: 'Легкий та сучасний', family: 'PT Sans', css: '"PT Sans", Arial, sans-serif', regular: 'PTSans-Regular.ttf', bold: 'PTSans-Bold.ttf' },
  { id: 'plex-mono', name: 'IBM Plex Mono', description: 'Зосереджений моноширинний', family: 'IBM Plex Mono', css: '"IBM Plex Mono", Consolas, monospace', regular: 'IBMPlexMono-Regular.ttf', bold: 'IBMPlexMono-Bold.ttf' },
];
export const documentFont = id => DOCUMENT_FONTS.find(font => font.id === id) || DOCUMENT_FONTS[0];
