import { helpTerms } from './normalize.js'

/**
 * Words that mean the same thing to someone asking for help, across Arabic and English, so a
 * question in either language finds articles that use the other word or language.
 */
const SYNONYM_GROUPS: readonly (readonly string[])[] = [
  ['layer', 'layers', 'طبقة', 'طبقات', 'لير'],
  ['font', 'fonts', 'typeface', 'خط', 'خطوط', 'فونت'],
  ['missing', 'unavailable', 'مفقود', 'ناقص', 'غير متاح'],
  ['shortcut', 'hotkey', 'keyboard', 'اختصار', 'اختصارات', 'كيبورد'],
  ['select', 'selection', 'تحديد', 'اختيار', 'حدد'],
  ['similar', 'alike', 'متشابه', 'مشابه'],
  ['filter', 'تصفية', 'فلتر'],
  ['search', 'find', 'بحث', 'ابحث', 'العثور'],
  ['text', 'نص', 'نصوص', 'كتابة'],
  ['arabic', 'rtl', 'right to left', 'عربي', 'العربية', 'اليمين'],
  ['export', 'تصدير', 'صدر'],
  ['import', 'استيراد', 'استورد'],
  ['open', 'فتح', 'افتح'],
  ['save', 'حفظ', 'احفظ'],
  ['print', 'طباعة', 'مطبعة'],
  ['bleed', 'نزف', 'نزيف'],
  ['dieline', 'die-cut', 'die', 'داي', 'قص'],
  ['prototype', 'prototyping', 'interaction', 'نموذج', 'بروتوتايب', 'تفاعل', 'تفاعلي'],
  ['component', 'components', 'مكون', 'مكونات'],
  ['variable', 'variables', 'token', 'متغير', 'متغيرات', 'توكن'],
  ['condition', 'conditional', 'شرط', 'شروط', 'شرطي'],
  ['dark', 'داكن', 'ليلي'],
  ['color', 'colour', 'لون', 'الوان'],
  ['image', 'photo', 'picture', 'صورة', 'صور'],
  ['background', 'خلفية'],
  ['remove', 'delete', 'ازالة', 'حذف', 'امسح'],
  ['brush', 'paint', 'فرشاة'],
  ['eraser', 'erase', 'ممحاة', 'مسح'],
  ['mask', 'قناع'],
  ['pen', 'قلم'],
  ['vector', 'path', 'متجه', 'مسار', 'فكتور'],
  ['shape', 'شكل', 'اشكال'],
  ['boolean', 'union', 'subtract', 'منطقية', 'دمج', 'طرح'],
  ['warp', 'distort', 'التواء', 'تشويه'],
  ['blend', 'مزج'],
  ['pattern', 'نقش'],
  ['trace', 'vectorize', 'تتبع'],
  ['page', 'pages', 'صفحة', 'صفحات'],
  ['master', 'ماستر', 'رئيسية'],
  ['number', 'numbering', 'رقم', 'ترقيم'],
  ['document', 'word', 'docx', 'مستند', 'وورد'],
  ['comment', 'تعليق', 'تعليقات'],
  ['signature', 'sign', 'توقيع', 'وقع'],
  ['collaboration', 'together', 'تعاون', 'معا'],
  ['room', 'غرفة', 'غرف'],
  ['share', 'link', 'مشاركة', 'رابط', 'شارك'],
  ['cloud', 'سحابة', 'السحابة'],
  ['history', 'version', 'سجل', 'اصدار', 'نسخة سابقة'],
  ['restore', 'recover', 'استعادة', 'استرجاع'],
  ['story', 'stories', 'epic', 'قصة', 'قصص', 'ملحمة'],
  ['jira', 'جيرا'],
  ['ai', 'chat', 'assistant', 'ذكاء', 'اصطناعي', 'محادثة', 'مساعد'],
  ['mcp', 'agent', 'وكيل'],
  ['cli', 'command line', 'terminal', 'سطر الاوامر', 'طرفية'],
  ['plugin', 'plugins', 'اضافة', 'اضافات', 'بلجن'],
  ['settings', 'preferences', 'اعدادات', 'تفضيلات'],
  ['install', 'download', 'تثبيت', 'تنزيل', 'تحميل'],
  ['update', 'upgrade', 'تحديث'],
  ['android', 'phone', 'mobile', 'اندرويد', 'جوال', 'هاتف'],
  ['desktop', 'mac', 'windows', 'سطح المكتب', 'ماك', 'ويندوز'],
  ['hidden', 'invisible', 'visible', 'مخفي', 'مخفية', 'ظاهر', 'اختفت', 'يظهر'],
  ['lint', 'تدقيق', 'فحص'],
  ['code', 'css', 'شيفرة', 'كود'],
  ['inspect', 'dev', 'developer', 'مطور'],
  ['zoom', 'تكبير', 'تصغير', 'زوم'],
  ['canvas', 'كانفس'],
  ['frame', 'artboard', 'اطار', 'ارتبورد'],
  ['group', 'مجموعة', 'تجميع'],
  ['align', 'alignment', 'محاذاة'],
  ['undo', 'تراجع'],
  ['lock', 'قفل', 'مقفل'],
  ['help', 'مساعدة'],
  ['problem', 'issue', 'broken', 'not working', 'مشكلة', 'مشاكل', 'لا يعمل'],
  ['ruler', 'guide', 'مسطرة', 'مساطر', 'دليل'],
  ['task', 'tasks', 'progress', 'مهمة', 'مهام', 'تقدم'],
  ['adapt', 'resize', 'responsive', 'تكييف', 'مقاس'],
  ['mockup', 'device', 'موك', 'جهاز'],
  ['social', 'instagram', 'سوشيال', 'انستقرام'],
  ['language', 'لغة', 'اللغة'],
  ['theme', 'سمة', 'مظهر']
]

/** Each term with the terms of its synonym groups. */
const SYNONYMS: ReadonlyMap<string, readonly string[]> = (() => {
  const map = new Map<string, Set<string>>()
  for (const group of SYNONYM_GROUPS) {
    const terms = group.flatMap((word) => helpTerms(word))
    for (const term of terms) {
      const set = map.get(term) ?? new Set<string>()
      for (const other of terms) set.add(other)
      map.set(term, set)
    }
  }
  return new Map([...map].map(([term, set]) => [term, [...set]]))
})()

/** The term and the terms that mean the same. */
export function expandHelpTerm(term: string): readonly string[] {
  return SYNONYMS.get(term) ?? [term]
}
