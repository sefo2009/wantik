export interface HealthText {
  title: string;
  subtitle: string;
  recheck: string;
  rechecking: string;
  general: string;
  serversTitle: string;
  deep: string;
  deepRunning: string;
  noServers: string;
  loadFail: string;
  retry: string;
  fix: string;
  summary: string;
  items: Record<string, { title: string; hint: string }>;
}

const ar: HealthText = {
  title: 'فحص النظام',
  subtitle: 'بيفحص كل حاجة ويقولك الخطوة الناقصة بالظبط.',
  recheck: 'إعادة الفحص',
  rechecking: 'جارٍ الفحص…',
  general: 'النظام',
  serversTitle: 'فحص عميق للسيرفرات',
  deep: 'فحص عميق',
  deepRunning: 'جارٍ الفحص… (ممكن ياخد 20 ثانية)',
  noServers: 'لا توجد سيرفرات.',
  loadFail: 'تعذّر الفحص. تأكد إن السيرفر شغّال.',
  retry: 'إعادة المحاولة',
  fix: 'الحل',
  summary: 'سليم / تنبيه / مشكلة',
  items: {
    database: { title: 'قاعدة البيانات', hint: 'قاعدة البيانات مش شغّالة. شغّل خدمة postgresql-x64-18 من services.msc.' },
    tables: { title: 'جداول قاعدة البيانات', hint: 'في جداول ناقصة. شغّل: npx typeorm-ts-node-commonjs migration:run -d src/database/data-source.ts' },
    columns: { title: 'أعمدة الجداول', hint: 'في أعمدة ناقصة. شغّل أمر الـ migration (نفس الأمر اللي فوق).' },
    tgToken: { title: 'توكن بوت تيليجرام', hint: 'ضيف TELEGRAM_BOT_TOKEN في backend/.env وأعد تشغيل السيرفر.' },
    tgLinked: { title: 'ربط تيليجرام', hint: 'ادخل الإعدادات ثم بوت تيليجرام واضغط ربط.' },
    origin: { title: 'عنوان الواجهة (FRONTEND_ORIGIN)', hint: 'ضيف FRONTEND_ORIGIN=http://localhost:5173 في backend/.env.' },
    monitor: { title: 'الفحص التلقائي', hint: 'الفحص التلقائي موقوف (MONITOR_AUTO=false). شيله من .env لتشغيله.' },
    servers: { title: 'السيرفرات (الكل | بها IP | بها تحكم | تم التحقق)', hint: 'محتاج سيرفر عليه IP وكود تفعيل منفّذ، وبعدين اضغط "اختبار" في صفحة الباقات.' },
    packages: { title: 'الباقات', hint: 'مفيش باقات. أضف باقة من كروت الهوتسبوت ثم الباقات.' },
    s_ip: { title: 'عنوان IP للسيرفر', hint: 'عدّل السيرفر واكتب عنوان IP الراوتر.' },
    s_write: { title: 'يوزر التحكم في الكروت', hint: 'ولّد كود التفعيل من كروت الهوتسبوت ثم الباقات، ونفّذه في Terminal جوه WinBox.' },
    s_decrypt: { title: 'فك تشفير باسورد التحكم', hint: 'المفتاح CREDENTIALS_KEY اتغيّر. ولّد كود تفعيل جديد ونفّذه.' },
    s_api_port: { title: 'منفذ الـ API على الراوتر', hint: 'الراوتر مش واصل أو الـ API مقفول. في WinBox: IP > Services وتأكد إن api شغّال.' },
    s_login_auth: { title: 'تسجيل دخول يوزر التحكم', hint: 'الراوتر رفض اليوزر wantik-rw. ولّد كود تفعيل جديد ونفّذه، ولازم عنوان IP جهازك في الكود يكون صح.' },
    s_login_unreachable: { title: 'تسجيل دخول يوزر التحكم', hint: 'تعذّر الاتصال بالراوتر. راجع الشبكة والـ IP.' },
    s_login: { title: 'تسجيل دخول يوزر التحكم', hint: 'مفيش.' },
    s_hotspot: { title: 'الهوتسبوت على الراوتر', hint: 'مفيش هوتسبوت متفعّل على الراوتر، فالكروت مش هتشتغل. فعّله من IP > Hotspot.' },
    s_writeperm: { title: 'صلاحية الكتابة على الراوتر', hint: 'مفيش.' },
    s_writeperm_perm: { title: 'صلاحية الكتابة على الراوتر', hint: 'اليوزر ما عندوش صلاحية كتابة. ولّد كود تفعيل جديد ونفّذه.' },
    s_writeperm_error: { title: 'صلاحية الكتابة على الراوتر', hint: 'الراوتر رفض عملية تجريبية. افتح WinBox وشوف الـ Log.' },
    s_ftp_port: { title: 'منفذ FTP (للنسخ الاحتياطي)', hint: 'الـ FTP مقفول. في WinBox: IP > Services وفعّل ftp.' },
    s_ftp_login: { title: 'دخول FTP (للنسخ الاحتياطي)', hint: 'الـ FTP رفض اليوزر. ولّد كود تفعيل جديد ونفّذه (فيه صلاحية ftp وقفل على IP جهازك).' },
    s_backup_last: { title: 'آخر نسخة احتياطية', hint: 'آخر محاولة فشلت. أصلح الخطوات اللي فوق وجرّب "نسخة الآن".' },
  },
};

const en: HealthText = {
  title: 'System check',
  subtitle: 'Checks everything and tells you the exact missing step.',
  recheck: 'Check again',
  rechecking: 'Checking…',
  general: 'System',
  serversTitle: 'Deep server check',
  deep: 'Deep check',
  deepRunning: 'Checking… (up to 20 seconds)',
  noServers: 'No servers.',
  loadFail: 'The check failed. Make sure the server is running.',
  retry: 'Retry',
  fix: 'Fix',
  summary: 'OK / Warning / Problem',
  items: {
    database: { title: 'Database', hint: 'The database is not running. Start the postgresql-x64-18 service in services.msc.' },
    tables: { title: 'Database tables', hint: 'Some tables are missing. Run: npx typeorm-ts-node-commonjs migration:run -d src/database/data-source.ts' },
    columns: { title: 'Table columns', hint: 'Some columns are missing. Run the migration command above.' },
    tgToken: { title: 'Telegram bot token', hint: 'Add TELEGRAM_BOT_TOKEN to backend/.env and restart the server.' },
    tgLinked: { title: 'Telegram link', hint: 'Open Settings, Telegram bot, and press Link.' },
    origin: { title: 'Web address (FRONTEND_ORIGIN)', hint: 'Add FRONTEND_ORIGIN=http://localhost:5173 to backend/.env.' },
    monitor: { title: 'Automatic monitoring', hint: 'Automatic monitoring is off (MONITOR_AUTO=false). Remove it from .env to turn it on.' },
    servers: { title: 'Servers (all | with IP | with control | verified)', hint: 'You need a server with an IP and an activation code, then press "Test" on the Packages page.' },
    packages: { title: 'Packages', hint: 'No packages yet. Add one under Hotspot cards, Packages.' },
    s_ip: { title: 'Server IP address', hint: 'Edit the server and enter the router IP address.' },
    s_write: { title: 'Card control user', hint: 'Generate the activation code under Hotspot cards, Packages, and run it in a WinBox Terminal.' },
    s_decrypt: { title: 'Control password decryption', hint: 'CREDENTIALS_KEY changed. Generate and run a new activation code.' },
    s_api_port: { title: 'Router API port', hint: 'The router is unreachable or the API is closed. In WinBox open IP > Services and enable api.' },
    s_login_auth: { title: 'Control user login', hint: 'The router rejected wantik-rw. Generate and run a new activation code with the correct IP of this computer.' },
    s_login_unreachable: { title: 'Control user login', hint: 'Could not reach the router. Check the network and IP.' },
    s_login: { title: 'Control user login', hint: 'None.' },
    s_hotspot: { title: 'Hotspot on the router', hint: 'No hotspot is enabled on the router, so cards will not work. Enable it under IP > Hotspot.' },
    s_writeperm: { title: 'Write permission on the router', hint: 'None.' },
    s_writeperm_perm: { title: 'Write permission on the router', hint: 'The user has no write permission. Generate and run a new activation code.' },
    s_writeperm_error: { title: 'Write permission on the router', hint: 'The router refused a test operation. Check the router Log in WinBox.' },
    s_ftp_port: { title: 'FTP port (for backups)', hint: 'FTP is closed. In WinBox open IP > Services and enable ftp.' },
    s_ftp_login: { title: 'FTP login (for backups)', hint: 'FTP rejected the user. Generate and run a new activation code (it adds the ftp policy and limits it to this computer).' },
    s_backup_last: { title: 'Last backup', hint: 'The last attempt failed. Fix the steps above and press "Backup now".' },
  },
};

export const HT: Record<'en' | 'ar', HealthText> = { en, ar };