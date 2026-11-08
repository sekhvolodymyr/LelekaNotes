export const DOCUMENT_FONTS = [
  { id: 'pt-serif', name: 'PT Serif', description: 'Спокійний книжковий', family: 'PT Serif', css: '"PT Serif", Georgia, serif', regular: 'PTSerif-Regular.ttf', bold: 'PTSerif-Bold.ttf' },
  { id: 'pt-sans', name: 'PT Sans', description: 'Легкий та сучасний', family: 'PT Sans', css: '"PT Sans", Arial, sans-serif', regular: 'PTSans-Regular.ttf', bold: 'PTSans-Bold.ttf' },
  { id: 'plex-mono', name: 'IBM Plex Mono', description: 'Зосереджений моноширинний', family: 'IBM Plex Mono', css: '"IBM Plex Mono", Consolas, monospace', regular: 'IBMPlexMono-Regular.ttf', bold: 'IBMPlexMono-Bold.ttf' },
  { id: 'nunito', name: 'Nunito', description: 'М’який і дружній', family: 'Nunito', css: '"Nunito", Arial, sans-serif', regular: 'Nunito-Regular.ttf', bold: 'Nunito-Bold.ttf', source: 'Google Fonts' },
  { id: 'lora', name: 'Lora', description: 'Виразний книжковий', family: 'Lora', css: '"Lora", Georgia, serif', regular: 'Lora-Regular.ttf', bold: 'Lora-Bold.ttf', source: 'Google Fonts' },
  { id: 'manrope', name: 'Manrope', description: 'Лаконічний та сучасний', family: 'Manrope', css: '"Manrope", Arial, sans-serif', regular: 'Manrope-Regular.ttf', bold: 'Manrope-Bold.ttf', source: 'Google Fonts' },
  { id: 'montserrat', name: 'Montserrat', description: 'Чіткий геометричний', family: 'Montserrat', css: '"Montserrat", Arial, sans-serif', regular: 'Montserrat-Regular.ttf', bold: 'Montserrat-Bold.ttf', source: 'Google Fonts' },
  { id: 'comfortaa', name: 'Comfortaa', description: 'Округлий і затишний', family: 'Comfortaa', css: '"Comfortaa", Arial, sans-serif', regular: 'Comfortaa-Regular.ttf', bold: 'Comfortaa-Bold.ttf', source: 'Google Fonts' },
  { id: 'rubik', name: 'Rubik', description: 'Універсальний для планів', family: 'Rubik', css: '"Rubik", Arial, sans-serif', regular: 'Rubik-Regular.ttf', bold: 'Rubik-Bold.ttf', source: 'Google Fonts' },
];
export const documentFont = id => DOCUMENT_FONTS.find(font => font.id === id) || DOCUMENT_FONTS[0];
