const en = {
  title: 'Notifications',
  subtitle: 'Everything that happens in the system, newest first.',
  markAll: 'Mark all as read',
  onlyUnread: 'Unread only',
  all: 'All',
  soundOn: 'Sound on',
  soundOff: 'Sound off',
  testSound: 'Test sound',
  soundNote: 'The browser plays the sound only after you click anywhere on the page once, and only while the site is open.',
  devOffline: 'Device "{name}" is not connected',
  devOnline: 'Device "{name}" is connected again',
  generic: '{name}',
    backupFailed: 'Backup failed for server "{name}"',
      srvOffline: 'Server "{name}" is not connected',
  srvOnline: 'Server "{name}" is connected again',
  emptyTitle: 'No notifications',
  emptyBody: 'Alerts appear here when a device goes offline or comes back.',
  loadFail: 'Could not load the notifications.',
  retry: 'Retry',
  newBadge: 'New',
} as const;

export type NotificationsText = { [K in keyof typeof en]: string };

const ar: NotificationsText = {
  title: 'الإشعارات',
  subtitle: 'كل اللي بيحصل في النظام، الأحدث فوق.',
  markAll: 'تحديد الكل كمقروء',
  onlyUnread: 'غير المقروء فقط',
  all: 'الكل',
  soundOn: 'الصوت شغّال',
  soundOff: 'الصوت متوقف',
  testSound: 'تجربة الصوت',
  soundNote: 'المتصفح بيشغّل الصوت بعد ما تضغط في أي مكان في الصفحة مرة واحدة، وطول ما الموقع مفتوح بس.',
  devOffline: 'الجهاز "{name}" انقطع',
  devOnline: 'الجهاز "{name}" رجع الاتصال',
  generic: '{name}',
    backupFailed: 'فشل النسخ الاحتياطي لسيرفر "{name}"',
      srvOffline: 'السيرفر "{name}" انقطع',
  srvOnline: 'السيرفر "{name}" رجع الاتصال',
  emptyTitle: 'لا توجد إشعارات',
  emptyBody: 'بتظهر هنا تنبيهات انقطاع الأجهزة ورجوعها.',
  loadFail: 'تعذّر تحميل الإشعارات.',
  retry: 'إعادة المحاولة',
  newBadge: 'جديد',
};

export const NT: Record<'en' | 'ar', NotificationsText> = { en, ar };