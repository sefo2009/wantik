export interface PrintText {
  title: string;
  design: string;
  noDesign: string;
  paper: string;
  portrait: string;
  landscape: string;
  margin: string;
  gap: string;
  perPage: string;
  pages: string;
  cards: string;
  print: string;
  back: string;
  tooBig: string;
  tip: string;
  loadFail: string;
  retry: string;
}

const ar: PrintText = {
  title: 'طباعة الكروت',
  design: 'التصميم',
  noDesign: 'تصميم افتراضي',
  paper: 'الورقة',
  portrait: 'A4 طولي',
  landscape: 'A4 عرضي',
  margin: 'هامش الورقة (مم)',
  gap: 'المسافة بين الكروت (مم)',
  perPage: 'كارت في الصفحة',
  pages: 'صفحة',
  cards: 'كارت',
  print: 'طباعة',
  back: 'حزم الكروت',
  tooBig: 'مقاس الكارت أكبر من الورقة. صغّر المقاس أو الهامش.',
  tip: 'في نافذة الطباعة اختار الحجم 100% (Actual size) وفعّل "رسومات الخلفية" (Background graphics) عشان الألوان والصور تظهر.',
  loadFail: 'تعذّر تحميل الكروت.',
  retry: 'إعادة المحاولة',
};

const en: PrintText = {
  title: 'Print cards',
  design: 'Design',
  noDesign: 'Default design',
  paper: 'Paper',
  portrait: 'A4 portrait',
  landscape: 'A4 landscape',
  margin: 'Page margin (mm)',
  gap: 'Gap between cards (mm)',
  perPage: 'cards per page',
  pages: 'pages',
  cards: 'cards',
  print: 'Print',
  back: 'Card batches',
  tooBig: 'The card is bigger than the paper. Reduce the size or the margin.',
  tip: 'In the print window choose scale 100% (Actual size) and turn on "Background graphics" so the colours and pictures appear.',
  loadFail: 'Could not load the cards.',
  retry: 'Retry',
};

export const PR: Record<'en' | 'ar', PrintText> = { en, ar };