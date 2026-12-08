import type { HomeMessages } from './content'

/** The home page's recent-work section, apart so `content.ts` stays readable. */
export const AR_LATEST: HomeMessages['latest'] = {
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
      id: 'select-similar',
      title: 'حدّد كل ما يشبه التحديد',
      body: 'تحديد العناصر المماثلة بـ ⌘⌥A يحدّد كل طبقة من النوع نفسه، و«تحديد ما يطابق» يطابق الخط أو التعبئة أو النمط أو المكوّن أو الاسم، ومستطيل التحديد مع ⌥⇧ يلتقط نوعًا واحدًا من الطبقات.',
      help: 'selection'
    },
    {
      id: 'tasks',
      title: 'مهام في الخلفية مع شريط تقدّم',
      body: 'بناء نظام التصميم وفتح الملفات الكبيرة والتصدير تعمل مهامَّ تعرض تقدّمها خطوة بخطوة وأنت تواصل العمل، ويمكن إلغاؤها دون أن يتغيّر شيء.',
      help: 'background-tasks'
    },
    {
      id: 'save-as',
      title: 'احفظ بأي صيغة، وفي الملف الأصلي',
      body: '«حفظ باسم» يعرض كل صيغة يكتبها لوحة ويخبرك بما لا تحتفظ به كل منها، وملفات fig وpen وdraw.io تبقى قابلة للتحرير، والملف المفتوح من فوتوشوب أو PDF أو باوربوينت يُحفظ في مكانه وبصيغته مع نسخة fig اختيارية.',
      help: 'import-export'
    },
    {
      id: 'panel-order',
      title: 'رتّب اللوحات كما تعمل',
      body: 'اسحب أقسام لوحة الخصائص وتبويباتها وتبويبات الشريط الجانبي من مقبضها أو انقلها بـ Alt والأسهم، فيُحفظ الترتيب لك في كل نافذة، وتعيده «استعادة الترتيب الافتراضي للوحات» كما كان.',
      help: 'properties-panel'
    }
  ],
  more: 'اقرأ الشرح',
  soon: 'قريبًا'
}

export const EN_LATEST: HomeMessages['latest'] = {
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
      id: 'select-similar',
      title: 'Select everything like the selection',
      body: 'Select similar (⌘⌥A) selects every layer of the same type, Select same matches font, fill, style, main component or name, and a marquee dragged with ⌥⇧ picks only one kind of layer.',
      help: 'selection'
    },
    {
      id: 'tasks',
      title: 'Background tasks with progress',
      body: 'Building a design system, opening large files and exporting run as tasks that show their progress step by step while you keep working, and can be cancelled without changing anything.',
      help: 'background-tasks'
    },
    {
      id: 'save-as',
      title: 'Save in any format, or back to the original file',
      body: "Save as lists every format Lawha writes and what each can't keep; .fig, .pen and draw.io stay editable, and a file opened from Photoshop, PDF or PowerPoint saves back in its own format, with an optional .fig copy.",
      help: 'import-export'
    },
    {
      id: 'panel-order',
      title: 'Panels in the order you work',
      body: "Drag the Properties panel's sections and tabs and the sidebar's tabs by their grip, or move them with Alt and the arrow keys; the order is kept for you in every window, and Reset panel order puts it back.",
      help: 'properties-panel'
    }
  ],
  more: 'Read how',
  soon: 'Coming next'
}
