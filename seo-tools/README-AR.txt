Zad SEO PRO V1 — 2026-12-16

هذا تحديث مستقل: يفك داخل مجلد مشروع zad-almaarefa الحالي. لا تستبدل المشروع بنسخة قديمة.
1) node seo-tools/install-seo-pro.mjs --dry-run
2) node seo-tools/install-seo-pro.mjs
3) node --test seo-tools/test-seo-pro.mjs
4) npm run check
5) npm run build
6) npm run verify:build

يراجع البرنامج التغييرات قبل الكتابة ويحفظ نسخ الملفات المعدلة في .zad-seo-pro-backup (مستبعدة من Git ومن البناء). لا يغير Firebase أو المتجر أو البيانات أو أكواد الدفع.
انشر ملفات المشروع بالطريقة المعتادة. إذا كانت GitHub Pages تعمل من مسار Actions، اختر Validate and publish Zad ثم Run workflow وفعل publish على الفرع main بعد رفع التغييرات.

ملف Zad_SEO_Root_Site_V1.zip منفصل: استخرج ملفاته الثلاثة إلى المستودع zadalmrfh-create/zadalmrfh-create.github.io، وليس مستودع zad-almaarefa. استبدل index.html فقط وأضف robots.txt وsitemap.xml؛ احتفظ بالأيقونات وملف تحقق Google الموجودين. راجع أي robots.txt قائم قبل استبداله.
بعد النشر تحقق من فتح https://zadalmrfh-create.github.io/ و https://zadalmrfh-create.github.io/zad-almaarefa/sitemap.xml و https://zadalmrfh-create.github.io/zad-almaarefa/download/index.html.
في Google Search Console أرسل خريطة المشروع تحت ملكية المشروع، وخريطة الجذر تحت ملكية جذر الدومين، أو كليهما تحت ملكية الجذر. اطلب فهرسة الصفحتين الرئيسيتين. لا تطلب فهرسة صفحات الحسابات.
Google يختار اسم الموقع والترتيب تلقائيًا، لا يمكن ضمان الأولوية أو تغيير الاسم فورًا. noindex ليس وسيلة لحماية البيانات؛ تبقى صلاحيات الوصول كما هي.
