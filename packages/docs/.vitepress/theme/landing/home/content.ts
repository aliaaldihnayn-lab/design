/**
 * Copy of the home page (`/` in Arabic, `/en` in English). Every claim is something the app does
 * today: each feature section names the work it shows in its screenshot, taken from the app with
 * Arabic content, and lists only capabilities recorded in `changes/` and the README.
 */

import { LINKS } from '../content/links'
import type { PreviewFile } from '../download/preview'

export const WEB_APP_URL = LINKS.app
export const SOURCE_URL = LINKS.github

export type HomeLocale = 'ar' | 'en'

/** The screenshot a section shows: `public/home/<shot>-<locale>-<width>.webp`. */
export type HomeShot =
  | 'canvas'
  | 'tabs'
  | 'fonts'
  | 'layers'
  | 'vector'
  | 'paint'
  | 'publisher'
  | 'formats'
  | 'prototype'
  | 'inspect'
  | 'writer'
  | 'history'
  | 'stories'
  | 'ai'

export interface HomeFeature {
  id: string
  shot: HomeShot
  eyebrow: string
  title: string
  body: string
  points: string[]
  alt: string
}

export interface HomeMessages {
  dir: 'rtl' | 'ltr'
  skip: string
  nav: {
    features: string
    platforms: string
    docs: string
    help: string
    source: string
    menu: string
  }
  switchLabel: string
  switchTo: string
  hero: {
    title: string
    lead: string
    download: string
    web: string
    note: string
    alt: string
    help: string
  }
  featuresTitle: string
  features: HomeFeature[]
  /** Recent work, each item a change the app ships (or says when it is still coming). */
  latest: {
    title: string
    lead: string
    items: { id: string; title: string; body: string; help: string; soon?: boolean }[]
    more: string
    soon: string
  }
  platforms: {
    title: string
    lead: string
    /**
     * What each installer is for. The installers themselves, and their links, come from
     * `PREVIEW_FILES`, which the download page reads too.
     */
    files: Record<PreviewFile['id'], string>
    /** The web app, listed after the installers. */
    webPlatform: { name: string; detail: string }
    get: string
    download: string
    web: string
    mobileAlt: string
    note: string
    macNote: string
  }
  footer: { tagline: string; docs: string; help: string; download: string; source: string }
}

export const ar: HomeMessages = {
  dir: 'rtl',
  skip: 'انتقل إلى المحتوى',
  nav: {
    features: 'المزايا',
    platforms: 'التنزيل',
    docs: 'التوثيق',
    help: 'مركز المساعدة',
    source: 'الشيفرة المصدرية',
    menu: 'التنقل الرئيسي'
  },
  switchLabel: 'English',
  switchTo: 'Read this page in English',
  hero: {
    title: 'لوحة: محرّر تصميم عربي أولاً',
    lead: 'صمّم الواجهات والمطبوعات ومنشورات التواصل الاجتماعي في محرّر واحد بواجهة عربية كاملة من اليمين إلى اليسار، مع ذكاء اصطناعي مدمج. يعمل في المتصفح، وعلى macOS وWindows، وعلى أندرويد.',
    download: 'نزّل النسخة التجريبية',
    web: 'افتح في المتصفح',
    note: 'قيد التطوير النشط ولم يصدر رسمياً بعد. جُرّبت أقسامه كلها من البداية إلى النهاية وأُصلح ما ظهر فيها، والنسخ التجريبية تحدّث نفسها.',
    alt: 'محرّر لوحة بواجهته العربية وعليه ملصق «معرض التصميم العربي» محدَّداً، وبطاقة تطبيق قهوة بجانبه، ولوحة الخصائص على تبويب التصميم',
    help: 'مركز المساعدة'
  },
  featuresTitle: 'كل ما في لوحة',
  features: [
    {
      id: 'canvas',
      shot: 'canvas',
      eyebrow: 'التصميم والتحرير',
      title: 'لوحة رسم تفهم العربية',
      body: 'تشكيل عربي صحيح ونص ثنائي الاتجاه، وتخطيط تلقائي يتدفق من اليمين إلى اليسار، ومحاذاة تطابق أزرار المحاذاة. تفتح ملفات ‎.fig‎ وتحرّرها وتحفظها.',
      points: [
        'تخطيط تلقائي بالصفوف والأعمدة والشبكة',
        'خطوط Google كاملة، ومنها Cairo وTajawal وAlmarai وAmiri',
        'تكييف التصميم للشاشات ومقاسات التواصل الاجتماعي بنقرة'
      ],
      alt: 'ملصق عربي محدَّد على لوحة الرسم ولوحة الخصائص العربية تعرض التخطيط التلقائي من اليمين إلى اليسار'
    },
    {
      id: 'tabs',
      shot: 'tabs',
      eyebrow: 'لوحة الخصائص',
      title: 'كل أداة في تبويبها',
      body: 'لوحة الخصائص مقسّمة إلى تبويبات: التصميم، والنموذج التفاعلي، والتكييف، والنظام، والتصدير، والمطوّر، والقصص، والذكاء الاصطناعي. لا يظهر منها إلا ما يخص التحديد، وما لا يتسع له المكان ينتقل إلى قائمة «المزيد».',
      points: [
        'تبويب المطوّر يجمع الفحص والشيفرة والتدقيق',
        'التكييف يظهر للإطارات والمكوّنات والنسخ',
        'أيقونة المطوّر تتلوّن حين يجد التدقيق مشكلات'
      ],
      alt: 'قائمة «المزيد» في لوحة الخصائص مفتوحة على التكييف والنظام والمطوّر والقصص، والملصق العربي محدَّد'
    },
    {
      id: 'fonts',
      shot: 'fonts',
      eyebrow: 'الخطوط',
      title: 'يجد الخط أياً كان اسمه',
      body: 'تجد لوحة الخط الذي يسمّيه المستند مهما كُتب اسمه: باسم PostScript، أو بمسافات أو دونها، أو بلاحقة LT أو Std أو Pro، أو بالعربية. الخطوط المجانية الناقصة تُنزَّل تلقائياً من مزوّدي الخطوط المفعّلين مثل Google Fonts وFontsource، والخطوط التجارية مثل Helvetica Neue وDIN Next Arabic يرسمها بديل مفتوح ويبقى اسمها الأصلي في المستند.',
      points: [
        'حالة كل خط في قسم الطباعة',
        'نافذة «الخطوط المفقودة» لكل الصفحات مع اقتراحات',
        'استبدال خط في المستند كله بخطوة تراجع واحدة'
      ],
      alt: 'نافذة «الخطوط المفقودة» تعرض DIN Next Arabic وHelvetica Neue، ولكلٍّ منهما الخط الذي يرسمه واقتراحات للاستبدال'
    },
    {
      id: 'layers',
      shot: 'layers',
      eyebrow: 'الطبقات',
      title: 'ابحث في طبقاتك وصفِّها',
      body: 'في لوحة الطبقات مربع بحث وتصفية حسب نوع الطبقة والخط ولون التعبئة والنمط والمظهر والحالة، في الصفحة الحالية أو في كل الصفحات. تظهر النتائج في الشجرة أو في قائمة مسطّحة، وتحدّدها كلها على لوحة الرسم بنقرة.',
      points: [
        'البحث بالعربية يتجاهل التشكيل',
        'ترتيب طبقات النسخ والفتحات يبقى بعد الحفظ',
        'الترتيب داخل نسخة مكوّن يشرح سبب بقائها ويعرض الانتقال إلى المكوّن الرئيسي أو فصل النسخة'
      ],
      alt: 'لوحة الطبقات مصفّاة على النصوص، ونافذة التصفية تعرض الأنواع والخطوط وألوان التعبئة مع عدد طبقات كلٍّ منها'
    },
    {
      id: 'vector',
      shot: 'vector',
      eyebrow: 'أدوات Illustrator',
      title: 'متجهات بأدوات المحترفين',
      body: 'منشئ الأشكال يدمج مناطق الأشكال المتداخلة أو يحذفها، وللمتجهات إعدادات التشويه وشبكة الغلاف وإزاحة المسار وملفات العرض والمزج وتعبئات النقش.',
      points: [
        'منشئ الأشكال وأداة العرض',
        'التشويه والمزج والنقوش',
        'تتبّع الصور إلى متجهات على الجهاز، دون مزوّد خارجي'
      ],
      alt: 'دائرتان ونجمة متداخلة محدَّدة وأداة منشئ الأشكال نشطة'
    },
    {
      id: 'paint',
      shot: 'paint',
      eyebrow: 'أدوات Affinity',
      title: 'رسم بكسلي وتحديد وأقنعة',
      body: 'ارسم على طبقات الصور بالفرشاة والممحاة ودلو التعبئة وأداة اختيار اللون، وحدّد بالمستطيل والشكل البيضاوي والعصا السحرية، وأنشئ قناعاً من التحديد، ورمّم بختم النسخ وفرشاة المعالجة.',
      points: [
        'تعديلات غير متلفة ومستويات ومنحنيات',
        'إزالة الخلفية على الجهاز بنقرة',
        'ختم النسخ وفرشاة المعالجة'
      ],
      alt: 'ضربة فرشاة سوداء مرسومة فوق صورة متدرجة وخيارات الفرشاة ظاهرة أسفلها'
    },
    {
      id: 'publisher',
      shot: 'publisher',
      eyebrow: 'النشر',
      title: 'مستندات متعددة الصفحات',
      body: 'صفحات رئيسية، ونص متسلسل عبر الإطارات، وترقيم تلقائي للصفحات. ومكتبة منتجات طباعة جاهزة للمطبعة بمقاساتها الحقيقية والنزيف والمنطقة الآمنة وخط القص.',
      points: [
        'صفحات رئيسية وترقيم تلقائي',
        'نص متسلسل بين الإطارات',
        'بطاقات أعمال ومطويات وملصقات ورول أب بخطوط قص'
      ],
      alt: 'لوحة المنشور في لوحة تعرض إعدادات الصفحات وترتيبها'
    },
    {
      id: 'formats',
      shot: 'formats',
      eyebrow: 'الفتح والتصدير',
      title: 'يفتح ملفاتك ويصدّر لكل وجهة',
      body: 'افتح ‎.fig‎ وPSD وPDF وIllustrator ‏(AI) وPowerPoint طبقاتٍ قابلة للتحرير، واستورد SVG وHTML وdraw.io. وصدّر إلى PNG وJPG وWebP وSVG وPPTX وPSD وHTML وdraw.io و‎.fig‎، وإلى PDF/X بألوان CMYK للطباعة. والنص العربي في PDF المُصدَّر يُرسم بالحروف نفسها التي رسمتها لوحة الرسم.',
      points: [
        'PDF/X بألوان CMYK مع النزيف وعلامات القص',
        'ملفات PSD بمجموعاتها وطبقات القص وأقنعة الطبقات والمتجهات',
        'نص عربي في ترتيبه الصحيح عند فتح PDF وHTML'
      ],
      alt: 'قائمة ملف مفتوحة على «تصدير التحديد» وصيغه: PNG وJPG وWebP وSVG وPPTX وPDF/X ‏(CMYK) وdraw.io و‎.fig'
    },
    {
      id: 'prototype',
      shot: 'prototype',
      eyebrow: 'النماذج التفاعلية',
      title: 'نماذج تعمل كأنها التطبيق',
      body: 'اربط الشاشات بالنقر والمرور والضغط والتأخير والمفاتيح، مع انتقالات وSmart Animate. المكوّنات التفاعلية تشغّل حالاتها مباشرة، وطقم المكوّنات الحية يضع عناصر تحكم جاهزة بكل حالاتها.',
      points: [
        'ربط الشاشات تلقائياً بأزرار التالي والرجوع',
        'متغيرات النموذج والشروط',
        'طقم مكوّنات حية يدعم الاتجاه من اليمين إلى اليسار'
      ],
      alt: 'شاشتا تطبيق قهوة بالعربية يربط بينهما سهم انتقال من زر «التالي»'
    },
    {
      id: 'inspect',
      shot: 'inspect',
      eyebrow: 'نظام التصميم ووضع المطوّر',
      title: 'من التصميم إلى الشيفرة',
      body: 'ابنِ نظام تصميم من تصميمك بنقرة: أنماط ألوان ونصوص، ومتغيرات للوضع الداكن، ومجموعات مكوّنات بمتغيراتها. وتبويب المطوّر يعرض كل طبقة بـCSS وSwiftUI وJetpack Compose، مع الشيفرة والتدقيق.',
      points: [
        'متغيرات وأنماط مربوطة بالطبقات',
        'CSS وSwiftUI وCompose',
        'حزمة تسليم لـClaude Code مع مدقق بكسلات'
      ],
      alt: 'تبويب المطوّر على «الفحص» يعرض أبعاد بطاقة القهوة وشيفرة CSS الخاصة بها'
    },
    {
      id: 'writer',
      shot: 'writer',
      eyebrow: 'المستندات والتوقيع',
      title: 'محرّر مستندات وتوقيع رقمي',
      body: 'افتح مستندات Word واحفظها في مكانها، مع إعداد الصفحة والرؤوس والتذييلات وتتبّع التغييرات والتعليقات وجدول المحتويات والحواشي والتصدير إلى PDF. ووقّع بالرسم أو الكتابة أو الرفع، ووقّع ملفات PDF توقيعاً رقمياً بمعيار PAdES.',
      points: ['تتبّع التغييرات والتعليقات', 'حقول قابلة للتعبئة وقوالب', 'توقيع PAdES للـPDF'],
      alt: 'محرّر المستندات وفيه عقد تصميم مكتوب بالعربية'
    },
    {
      id: 'history',
      shot: 'history',
      eyebrow: 'الغرف والتعاون والإصدارات',
      title: 'اعملوا معاً، وارجعوا لأي إصدار',
      body: 'غرف تعاون مباشرة بين الأجهزة عبر WebRTC، وغرف Lawha Cloud بالأعضاء والصلاحيات والدعوات. وسجل إصدارات يحفظ كل تعديل والإصدارات التلقائية والمسمّاة، مع المعاينة والمقارنة والاستعادة.',
      points: [
        'مؤشرات وتحديدات المشاركين مباشرة',
        'إصدارات مسمّاة وتلقائية',
        'مقارنة واستعادة ونسخ'
      ],
      alt: 'لوحة سجل الإصدارات بجانب الملصق العربي'
    },
    {
      id: 'stories',
      shot: 'stories',
      eyebrow: 'قصص المستخدم وJira',
      title: 'المواصفات تعيش مع التصميم',
      body: 'أرفق قصص المستخدم والملاحم بالطبقات، بمعايير القبول والحالات والأولوية، وصدّرها Markdown أو CSV، وزامنها قضايا في Jira.',
      points: [
        'تبويب القصص ودبابيس على لوحة الرسم',
        'صياغة القصص بالذكاء الاصطناعي ومراجعتها قبل الحفظ',
        'مزامنة باتجاهين مع Jira'
      ],
      alt: 'تبويب القصص يعرض قصة «طلب قهوة بنقرة» في ملحمة «الطلب السريع» لشاشة تطبيق'
    },
    {
      id: 'ai',
      shot: 'ai',
      eyebrow: 'الذكاء الاصطناعي وMCP',
      title: 'دع Claude يصمّم داخل لوحة',
      body: 'محادثة مدمجة بأدوات تحرير، وخادم MCP يتيح لوكلاء البرمجة مثل Claude Code قراءة التصميم المفتوح وتحريره، وواجهة برمجة متوافقة مع إضافات Figma. أحضر مفتاح المزوّد الذي تختاره.',
      points: [
        'خادم MCP وCLI',
        'تشغيل إضافات Figma بواجهتها',
        'الذكاء الاصطناعي يقرأ القصص والإصدارات وقضايا Jira'
      ],
      alt: 'تبويب الذكاء الاصطناعي في لوحة يدعو إلى ربط مزوّد'
    }
  ],
  latest: {
    title: 'الجديد في لوحة',
    lead: 'ما أضفناه وأصلحناه مؤخرًا، ولكل منه شرح في مركز المساعدة.',
    items: [
      {
        id: 'help-center',
        title: 'مركز مساعدة بالعربية والإنجليزية',
        body: 'مقال لكل ميزة، وبحث فوري يفهم الكتابة بلا تشكيل وبكل أشكال الألف والتاء المربوطة، وإجابات بالذكاء الاصطناعي من المقالات نفسها مع روابطها. يُفتح من زر ؟ أو F1 داخل التطبيق.',
        help: ''
      },
      {
        id: 'layers-filter',
        title: 'ابحث في الطبقات وصفِّها',
        body: 'ابحث بالاسم أو بتعبير نمطي، وصفِّ حسب النوع والخط ولون التعبئة والأنماط والمظهر والحالة، في الصفحة أو كل الصفحات، ثم حدّد كل النتائج على لوحة الرسم.',
        help: 'layers-panel'
      },
      {
        id: 'drag-out',
        title: 'الطبقة تبقى ظاهرة وأنت تسحبها',
        body: 'الطبقة التي تسحبها خارج إطار يقصّ محتواه تبقى في الصورة طوال الحركة حتى تُفلتها في الصفحة أو في إطار آخر، كما في Figma.',
        help: 'layers-panel'
      },
      {
        id: 'shortcuts',
        title: 'اختصارات تعمل مع لوحة المفاتيح العربية',
        body: 'كل اختصار يعمل مرة واحدة في تطبيق سطح المكتب على macOS وWindows وفي المتصفح، حسب موضع المفتاح، فتعمل ⌘] و[ و] والمحاذاة والغامق وأرقام الشفافية مع لوحة المفاتيح العربية.',
        help: 'shortcuts'
      },
      {
        id: 'fonts',
        title: 'الخطوط المفقودة تُستبدل في خطوة',
        body: 'تعرف لوحة كيف يُرسم كل خط، وتنزّل الناقص من المزوّدين، وترسم الخطوط التجارية ببديل مفتوح مع الاحتفاظ باسمها، وتستبدل العائلة في كل الصفحات بخطوة تراجع واحدة.',
        help: 'fonts'
      },
      {
        id: 'tasks',
        title: 'مهام في الخلفية مع شريط تقدّم',
        body: 'بناء نظام التصميم وفتح الملفات الكبيرة والتصدير تعمل مهامَّ تعرض تقدّمها خطوة بخطوة وأنت تواصل العمل، ويمكن إلغاؤها دون أن يتغيّر شيء.',
        help: 'background-tasks',
        soon: true
      }
    ],
    more: 'اقرأ الشرح',
    soon: 'قريبًا'
  },
  platforms: {
    title: 'سطح المكتب وأندرويد والويب',
    lead: 'نفس المحرّر في كل مكان، بالعربية أولاً. تطبيقات سطح المكتب تحدّث نفسها من الإصدار التجريبي، وتطبيق أندرويد يعرض كل نسخة جديدة لتنزيلها، ونسخة الويب دائماً الأحدث.',
    files: {
      'mac-arm64': 'معالجات Apple',
      'mac-intel': 'معالجات Intel',
      'windows-x64': 'مثبّت لأجهزة x64',
      'android-arm64': 'للهواتف والأجهزة اللوحية'
    },
    webPlatform: { name: 'الويب', detail: 'في المتصفح دون تثبيت' },
    get: 'تنزيل',
    download: 'كل الملفات في صفحة الإصدار',
    web: 'افتح نسخة الويب',
    mobileAlt: 'لوحة على هاتف: الملصق العربي محدَّد مع شريط أدوات اللمس',
    note: 'النسخ التجريبية لم تُوثَّق بعد لدى Apple ولا تحمل توقيع Windows. في Windows، إن أوقف SmartScreen المثبّت فافتح المعلومات الإضافية في نافذة التحذير ثم اختر تشغيله رغم ذلك.',
    macNote:
      'على macOS: اسحب لوحة إلى مجلد التطبيقات، وفي المرة الأولى انقر عليها بزر الفأرة الأيمن واختر «فتح»، لأن النسخة غير موقّعة.'
  },
  footer: {
    tagline: 'لوحة: محرّر تصميم مفتوح المصدر، عربي أولاً.',
    docs: 'التوثيق',
    help: 'مركز المساعدة',
    download: 'التنزيل',
    source: 'GitHub'
  }
}

export const en: HomeMessages = {
  dir: 'ltr',
  skip: 'Skip to content',
  nav: {
    features: 'Features',
    platforms: 'Download',
    docs: 'Docs',
    help: 'Help Center',
    source: 'Source',
    menu: 'Main navigation'
  },
  switchLabel: 'العربية',
  switchTo: 'اقرأ هذه الصفحة بالعربية',
  hero: {
    title: 'Lawha: the Arabic-first design editor',
    lead: 'Design interfaces, print and social media in one editor with a complete right-to-left Arabic interface and built-in AI. Runs in the browser, on macOS and Windows, and on Android.',
    download: 'Download the preview',
    web: 'Open in the browser',
    note: 'In active development and not yet released. Every part of the editor has been tested end to end and fixed along the way, and preview builds update themselves.',
    alt: 'The Lawha editor in Arabic with the “Arabic Design Expo” poster selected, a coffee app card beside it, and the properties panel on its Design tab',
    help: 'Help Center'
  },
  featuresTitle: 'Everything in Lawha',
  features: [
    {
      id: 'canvas',
      shot: 'canvas',
      eyebrow: 'Design and editing',
      title: 'A canvas that understands Arabic',
      body: 'Correct Arabic shaping and bidirectional text, auto layout that flows right to left, and alignment that matches the alignment buttons. Opens, edits and saves .fig files.',
      points: [
        'Auto layout in rows, columns and grids',
        'The whole Google Fonts catalogue, Cairo, Tajawal, Almarai and Amiri included',
        'Adapt a design to screens and social sizes in one click'
      ],
      alt: 'An Arabic poster selected on the canvas, with the properties panel showing right-to-left auto layout'
    },
    {
      id: 'tabs',
      shot: 'tabs',
      eyebrow: 'Properties panel',
      title: 'Every tool in its tab',
      body: 'The properties panel is split into Design, Prototype, Adapt, System, Export, Dev, Stories and AI tabs. Only the tabs that apply to the selection appear, and those that do not fit move into a More menu.',
      points: [
        'The Dev tab holds Inspect, Code and Lint',
        'Adapt appears for frames, components and instances',
        'The Dev icon is tinted when Lint finds problems'
      ],
      alt: 'The properties panel’s More menu open on Adapt, System, Dev and Stories, with the Arabic poster selected'
    },
    {
      id: 'fonts',
      shot: 'fonts',
      eyebrow: 'Fonts',
      title: 'Fonts found, whatever their name',
      body: 'Lawha finds the font a document names however it is written: by PostScript name, with or without spaces, with LT, Std or Pro suffixes, or in Arabic. Missing free fonts download on their own from the font providers you enable, such as Google Fonts and Fontsource, and commercial families such as Helvetica Neue and DIN Next Arabic are drawn by an open stand-in while the document keeps their names.',
      points: [
        'Font status for each face in Typography',
        'A Missing fonts dialog for every page, with suggestions',
        'Replace a font across the document in one undo step'
      ],
      alt: 'The Missing fonts dialog listing DIN Next Arabic and Helvetica Neue, each with the font that draws it and suggested replacements'
    },
    {
      id: 'layers',
      shot: 'layers',
      eyebrow: 'Layers',
      title: 'Search and filter your layers',
      body: 'The layers panel has a search box and a filter by layer type, font, fill color, style, appearance and state, on this page or every page. Matches show in the tree or as a flat list, and one click selects them all on the canvas.',
      points: [
        'Arabic search ignores diacritics',
        'Reordered layers in instances and slots keep their order after saving',
        'Arrange on an instance’s own layers says why they stay, with Go to main component and Detach instance'
      ],
      alt: 'The layers panel filtered to text layers, with the filter showing types, fonts and fill colors and how many layers each has'
    },
    {
      id: 'vector',
      shot: 'vector',
      eyebrow: 'Illustrator tools',
      title: 'Vectors with professional tools',
      body: 'The Shape Builder merges and removes regions of overlapping shapes, and vectors gain Warp presets, an envelope mesh, offset path, width profiles, blends and pattern fills.',
      points: [
        'Shape Builder and the Width tool',
        'Warp, blends and patterns',
        'Image Trace turns images into vectors on the device, without a provider'
      ],
      alt: 'Two circles and an overlapping star selected with the Shape Builder tool active'
    },
    {
      id: 'paint',
      shot: 'paint',
      eyebrow: 'Affinity tools',
      title: 'Pixel painting, selections and masks',
      body: 'Paint image layers with a brush, eraser, fill bucket and color picker, select with rectangle, ellipse and magic wand selections, mask from a selection, and retouch with the clone stamp and healing brush.',
      points: [
        'Non-destructive adjustments, levels and curves',
        'One-click background removal on the device',
        'Clone stamp and healing brush'
      ],
      alt: 'A black brush stroke painted over a gradient image, with the brush options below it'
    },
    {
      id: 'publisher',
      shot: 'publisher',
      eyebrow: 'Publishing',
      title: 'Multi-page documents',
      body: 'Master pages, text threaded across frames and automatic page numbers. A print product library is ready for the press, with real sizes, bleed, safe area and a die-line.',
      points: [
        'Master pages and automatic page numbers',
        'Text threaded between frames',
        'Business cards, brochures, posters and roll-ups with die-lines'
      ],
      alt: 'The Publication panel in Lawha with page settings and order'
    },
    {
      id: 'formats',
      shot: 'formats',
      eyebrow: 'Open and export',
      title: 'Opens your files, exports for every destination',
      body: 'Open .fig, PSD, PDF, Illustrator (AI) and PowerPoint files as editable layers, and import SVG, HTML and draw.io. Export PNG, JPG, WebP, SVG, PPTX, PSD, HTML, draw.io and .fig, and press-ready CMYK PDF/X. Arabic in an exported PDF is drawn with the very glyphs the canvas laid out.',
      points: [
        'CMYK PDF/X with bleed and crop marks',
        'PSD groups, clipping, and layer and vector masks',
        'Arabic text in order when opening PDF and HTML'
      ],
      alt: 'The File menu open on “Export selection” with PNG, JPG, WebP, SVG, PPTX, PDF/X (CMYK), draw.io and .fig'
    },
    {
      id: 'prototype',
      shot: 'prototype',
      eyebrow: 'Prototyping',
      title: 'Prototypes that behave like the app',
      body: 'Link screens with click, hover, press, delay and key triggers, transitions and Smart Animate. Interactive components run their states live, and the live component kit places ready controls with all their states.',
      points: [
        'Auto-link Next and Back buttons',
        'Prototype variables and conditions',
        'A live component kit that lays out right to left'
      ],
      alt: 'Two Arabic coffee app screens joined by a connection from the “Next” button'
    },
    {
      id: 'inspect',
      shot: 'inspect',
      eyebrow: 'Design system and Dev Mode',
      title: 'From design to code',
      body: 'Build a design system from a design in one click: color and text styles, dark-mode variables and component sets with variants. The Dev tab shows each layer as CSS, SwiftUI and Jetpack Compose, beside Code and Lint.',
      points: [
        'Variables and styles bound to layers',
        'CSS, SwiftUI and Compose',
        'A Claude Code handoff package with a pixel verifier'
      ],
      alt: 'The Dev tab on Inspect, showing the coffee card’s size and CSS'
    },
    {
      id: 'writer',
      shot: 'writer',
      eyebrow: 'Documents and signatures',
      title: 'A document editor with digital signatures',
      body: 'Open Word documents and save them in place, with page setup, headers and footers, track changes, comments, a table of contents, footnotes and PDF export. Sign by drawing, typing or uploading, and sign PDFs with a PAdES digital signature.',
      points: [
        'Track changes and comments',
        'Fillable fields and templates',
        'PAdES signatures for PDF'
      ],
      alt: 'The document editor with a design contract written in Arabic'
    },
    {
      id: 'history',
      shot: 'history',
      eyebrow: 'Rooms, collaboration and versions',
      title: 'Work together, return to any version',
      body: 'Peer-to-peer rooms over WebRTC, and Lawha Cloud rooms with members, access rules and invitations. Version history keeps each edit, automatic and named versions, with preview, comparison and restore.',
      points: [
        'Live cursors and selections',
        'Named and automatic versions',
        'Compare, restore and duplicate'
      ],
      alt: 'The version history panel beside the Arabic poster'
    },
    {
      id: 'stories',
      shot: 'stories',
      eyebrow: 'User stories and Jira',
      title: 'The spec lives with the design',
      body: 'Attach user stories and epics to layers, with acceptance criteria, states and priority, export them as Markdown or CSV, and keep them in sync as Jira issues.',
      points: [
        'A Stories tab and pins on the canvas',
        'AI drafts stories you review before saving',
        'Two-way sync with Jira'
      ],
      alt: 'The Stories tab showing the story “طلب قهوة بنقرة” in the epic “الطلب السريع” for an app screen'
    },
    {
      id: 'ai',
      shot: 'ai',
      eyebrow: 'AI and MCP',
      title: 'Let Claude design in Lawha',
      body: 'A built-in chat with editing tools, an MCP server that lets coding agents such as Claude Code read and edit the open design, and a Figma Plugin API–compatible scripting API. Bring your own provider key.',
      points: [
        'MCP server and CLI',
        'Figma plugins run with their UI',
        'AI reads stories, versions and Jira issues'
      ],
      alt: 'The AI tab in Lawha inviting you to connect a provider'
    }
  ],
  latest: {
    title: 'New in Lawha',
    lead: 'What we added and fixed recently, each explained in the Help Center.',
    items: [
      {
        id: 'help-center',
        title: 'A Help Center in Arabic and English',
        body: 'An article for every feature, instant search that understands Arabic with or without diacritics and in any alef or taa marbuta form, and AI answers written from those articles with links to them. Open it with ? or F1 in the app.',
        help: ''
      },
      {
        id: 'layers-filter',
        title: 'Search and filter layers',
        body: 'Search by name or a regular expression, filter by type, font, fill colour, style, appearance and state, on this page or every page, and select every match on the canvas.',
        help: 'layers-panel'
      },
      {
        id: 'drag-out',
        title: 'Layers stay in sight while you drag them',
        body: 'A layer dragged out of a frame that clips its content stays visible while it moves, until you drop it onto the page or another frame, as in Figma.',
        help: 'layers-panel'
      },
      {
        id: 'shortcuts',
        title: 'Shortcuts that work on Arabic keyboards',
        body: 'Every shortcut runs once in the desktop app on macOS and Windows and in the browser, matched by key position, so ⌘], [, ], Align, Bold and the opacity digits also work on Arabic layouts.',
        help: 'shortcuts'
      },
      {
        id: 'fonts',
        title: 'Missing fonts, replaced in one step',
        body: 'Lawha says how each font is drawn, downloads missing faces from providers, draws commercial families with an open stand-in while keeping their names, and replaces a family on every page in one undo step.',
        help: 'fonts'
      },
      {
        id: 'tasks',
        title: 'Background tasks with progress',
        body: 'Building a design system, opening large files and exporting run as tasks that show their progress step by step while you keep working, and can be cancelled without changing anything.',
        help: 'background-tasks',
        soon: true
      }
    ],
    more: 'Read how',
    soon: 'Coming next'
  },
  platforms: {
    title: 'Desktop, Android and web',
    lead: 'The same editor everywhere, Arabic first. The desktop apps update themselves from the preview release, the Android app offers each new version, and the web app always serves the latest build.',
    files: {
      'mac-arm64': 'Apple silicon',
      'mac-intel': 'Intel',
      'windows-x64': 'x64 installer',
      'android-arm64': 'Phones and tablets'
    },
    webPlatform: { name: 'Web', detail: 'In the browser, nothing to install' },
    get: 'Download',
    download: 'All files on the release page',
    web: 'Open the web app',
    mobileAlt: 'Lawha on a phone: the Arabic poster selected, with the touch toolbar',
    note: 'Preview builds are not yet notarized by Apple or code-signed for Windows. On Windows, if SmartScreen warns, choose More info, then Run anyway.',
    macNote:
      'On macOS, drag Lawha to Applications, then the first time right-click it and choose Open, since the build is unsigned.'
  },
  footer: {
    tagline: 'Lawha: an open-source, Arabic-first design editor.',
    docs: 'Docs',
    help: 'Help Center',
    download: 'Download',
    source: 'GitHub'
  }
}
