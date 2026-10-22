const en = {
  rights: 'All rights reserved.',
  designed: 'Designed & developed by',
  owner: 'Eng. Youssef Mohamed',
  morning: 'Good morning',
  afternoon: 'Good afternoon',
  evening: 'Good evening',
  heroSub: 'Here is the state of your network today.',
  noData: 'No data yet',
  tileOnline: 'Devices online',
  tileOffline: 'Devices offline',
  tileClients: 'Connected clients',
  tileCards: 'Active cards',
  emptyTitle: 'No devices yet',
  emptyBody: 'Monitoring starts as soon as devices are added. Servers and devices come in the next step.',
  soonTitle: 'Coming next',
  soonBody: 'This section is built in an upcoming step.',
} as const;

export type AppText = { [K in keyof typeof en]: string };

const ar: AppText = {
  rights: 'جميع الحقوق محفوظة.',
  designed: 'تصميم وتطوير',
  owner: 'المهندس يوسف محمد',
  morning: 'صباح الخير',
  afternoon: 'مساء الخير',
  evening: 'مساء الخير',
  heroSub: 'هذه حالة شبكتك اليوم.',
  noData: 'لا توجد بيانات بعد',
  tileOnline: 'أجهزة متصلة',
  tileOffline: 'أجهزة مقطوعة',
  tileClients: 'العملاء المتصلون',
  tileCards: 'الكروت الشغالة',
  emptyTitle: 'لا توجد أجهزة بعد',
  emptyBody: 'تبدأ المراقبة بمجرد إضافة الأجهزة. السيرفرات والأجهزة تأتي في الخطوة القادمة.',
  soonTitle: 'قريباً',
  soonBody: 'هذا القسم يُبنى في خطوة قادمة.',
};

export const S: Record<'en' | 'ar', AppText> = { en, ar };