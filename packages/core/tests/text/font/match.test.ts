import { describe, expect, test } from 'bun:test'

import {
  FontNameIndex,
  fontNameFamily,
  matchFontFamily,
  parseFontName,
  type NamedFontFace
} from '@lawha/core/text'

/** A face as an installed font lists it. */
function face(
  family: string,
  style: string,
  weight: number,
  names: Partial<Pick<NamedFontFace, 'familyNames' | 'fullName' | 'postscriptName'>> = {},
  italic = /italic|oblique/iu.test(style)
): NamedFontFace {
  return { family, style, weight, italic, ...names }
}

/** Installed fonts as a Mac or Windows machine with a designer's library lists them. */
const INSTALLED: NamedFontFace[] = [
  face('HelveticaNeueLT', 'Regular', 400, {
    fullName: 'HelveticaNeueLT Regular',
    postscriptName: 'HelveticaNeueLT-Regular'
  }),
  face('HelveticaNeueLT', 'Bold', 700, {
    fullName: 'HelveticaNeueLT Bold',
    postscriptName: 'HelveticaNeueLT-Bold'
  }),
  face('HelveticaNeueLT', 'Bold Condensed', 700, {
    fullName: 'HelveticaNeueLT Bold Condensed',
    postscriptName: 'HelveticaNeueLT-BoldCond'
  }),
  face('HelveticaNeueLT', 'Light', 300, { postscriptName: 'HelveticaNeueLT-Light' }),
  face('HelveticaNeueLT', 'Italic', 400, { postscriptName: 'HelveticaNeueLT-Italic' }),
  face('Arial', 'Regular', 400, { fullName: 'Arial', postscriptName: 'ArialMT' }),
  face('Arial', 'Bold', 700, { fullName: 'Arial Bold', postscriptName: 'Arial-BoldMT' }),
  face('Arial', 'Italic', 400, { fullName: 'Arial Italic', postscriptName: 'Arial-ItalicMT' }),
  face('Arial Black', 'Regular', 900, { postscriptName: 'Arial-Black' }),
  face('Myriad Pro', 'Regular', 400, { postscriptName: 'MyriadPro-Regular' }),
  face('Myriad Pro', 'Semibold', 600, { postscriptName: 'MyriadPro-Semibold' }),
  face('Myriad Pro', 'Bold Condensed', 700, { postscriptName: 'MyriadPro-BoldCond' }),
  face('Frutiger LT Std', '55 Roman', 400, { postscriptName: 'FrutigerLTStd-Roman' }),
  face('Frutiger LT Std', '65 Bold', 700, { postscriptName: 'FrutigerLTStd-Bold' }),
  face('Frutiger LT Std', '45 Light', 300, { postscriptName: 'FrutigerLTStd-Light' }),
  face('SF Pro', 'Regular', 400, { postscriptName: 'SFPro-Regular' }),
  face('SF Pro', 'Semibold', 600, { postscriptName: 'SFPro-Semibold' }),
  face('Segoe UI', 'Regular', 400, { postscriptName: 'SegoeUI' }),
  face('Segoe UI', 'Semibold', 600, { postscriptName: 'SegoeUI-Semibold' }),
  face('Segoe UI', 'Bold', 700, { postscriptName: 'SegoeUI-Bold' }),
  face('Times New Roman', 'Regular', 400, { postscriptName: 'TimesNewRomanPSMT' }),
  face('Times New Roman', 'Bold', 700, { postscriptName: 'TimesNewRomanPS-BoldMT' }),
  face('Noto Kufi Arabic', 'Regular', 400, { postscriptName: 'NotoKufiArabic-Regular' }),
  face('Noto Kufi Arabic', 'Bold', 700, { postscriptName: 'NotoKufiArabic-Bold' }),
  face('GE SS Two', 'Light', 300, {
    familyNames: ['جي إي إس إس تو'],
    postscriptName: 'GESSTwoLight-Light'
  }),
  face('GE SS Two', 'Medium', 500, {
    familyNames: ['جي إي إس إس تو'],
    postscriptName: 'GESSTwoMedium-Medium'
  }),
  face('GE SS Two', 'Bold', 700, {
    familyNames: ['جي إي إس إس تو'],
    postscriptName: 'GESSTwoBold-Bold'
  }),
  face('Tajawal', 'Regular', 400, { postscriptName: 'Tajawal-Regular' }),
  face('Tajawal', 'Bold', 700, { postscriptName: 'Tajawal-Bold' }),
  face('29LT Bukra', 'Regular', 400, { postscriptName: '29LTBukra-Regular' }),
  face('29LT Bukra', 'Bold', 700, { postscriptName: '29LTBukra-Bold' }),
  face('DIN Next LT Arabic', 'Regular', 400, {
    familyNames: ['DIN Next LT Arabic'],
    postscriptName: 'DINNextLTArabic-Regular'
  }),
  face('DIN Next LT Arabic', 'Bold', 700, { postscriptName: 'DINNextLTArabic-Bold' }),
  face('Open Sans', 'Regular', 400, { postscriptName: 'OpenSans-Regular' }),
  face('Open Sans', 'SemiBold', 600, { postscriptName: 'OpenSans-SemiBold' }),
  face('Open Sans', 'SemiBold Italic', 600, { postscriptName: 'OpenSans-SemiBoldItalic' }),
  face('Noto Sans', 'Regular', 400),
  face('Inter', 'Regular', 400),
  face('Montserrat', 'Regular', 400),
  face('Montserrat', 'Bold', 700),
  face('Helvetica', 'Regular', 400, { postscriptName: 'Helvetica' }),
  face('Helvetica', 'Bold', 700, { postscriptName: 'Helvetica-Bold' }),
  face('Hiragino Sans', 'W3', 300, { postscriptName: 'HiraginoSans-W3' }),
  face('Hiragino Sans', 'W6', 600, { postscriptName: 'HiraginoSans-W6' })
]

const index = new FontNameIndex(INSTALLED)

/** The installed family and style a document's family and style load as, and how. */
function resolve(family: string, style = 'Regular') {
  const match = index.match(family, style, parseStyle(style))
  return match ? [match.face.family, match.face.style, match.kind] : null
}

function parseStyle(style: string) {
  const parsed = parseFontName(`X-${style.replaceAll(' ', '')}`)
  return { weight: parsed.weight ?? 400, italic: parsed.italic }
}

describe('font name matching', () => {
  test.each([
    // The case in the owner's screenshot: the document names it with spaces, the font without.
    ['Helvetica Neue LT', 'Regular', ['HelveticaNeueLT', 'Regular', 'normalized']],
    ['HelveticaNeueLT', 'Regular', ['HelveticaNeueLT', 'Regular', 'exact']],
    ['helvetica neue lt', 'Regular', ['HelveticaNeueLT', 'Regular', 'normalized']],
    ['Helvetica-Neue-LT', 'Regular', ['HelveticaNeueLT', 'Regular', 'normalized']],
    ['Helvetica_Neue_LT', 'Regular', ['HelveticaNeueLT', 'Regular', 'normalized']],
    ['Helvetica Neue LT', 'Bold', ['HelveticaNeueLT', 'Bold', 'normalized']],
    ['Helvetica Neue LT', 'Bold Italic', ['HelveticaNeueLT', 'Italic', 'normalized']],
    // Another suffix of the same family.
    ['Helvetica Neue LT Std', 'Regular', ['HelveticaNeueLT', 'Regular', 'family']],
    ['Helvetica Neue LT Pro', 'Light', ['HelveticaNeueLT', 'Light', 'family']],
    ['Helvetica Neue', 'Regular', ['HelveticaNeueLT', 'Regular', 'family']],
    // PostScript names carry the face after a hyphen, abbreviated.
    ['HelveticaNeueLTStd-Bd', 'Regular', ['HelveticaNeueLT', 'Bold', 'family']],
    ['HelveticaNeueLTStd-BdCn', 'Regular', ['HelveticaNeueLT', 'Bold Condensed', 'family']],
    ['HelveticaNeueLTStd-Lt', 'Regular', ['HelveticaNeueLT', 'Light', 'family']],
    ['HelveticaNeueLTStd-It', 'Regular', ['HelveticaNeueLT', 'Italic', 'family']],
    ['ABCDEF+HelveticaNeueLTStd-Bd', 'Regular', ['HelveticaNeueLT', 'Bold', 'family']],
    // Linotype's numbered styles.
    ['Helvetica Neue LT Std 75 Bold', 'Regular', ['HelveticaNeueLT', 'Bold', 'family']],
    ['Helvetica Neue LT Std 45 Light', 'Regular', ['HelveticaNeueLT', 'Light', 'family']],
    [
      'Helvetica Neue LT Std 77 Bold Condensed',
      'Regular',
      ['HelveticaNeueLT', 'Bold Condensed', 'family']
    ],
    // Arial and its Monotype PostScript names.
    ['Arial', 'Regular', ['Arial', 'Regular', 'exact']],
    ['ArialMT', 'Regular', ['Arial', 'Regular', 'exact']],
    ['Arial-BoldMT', 'Regular', ['Arial', 'Bold', 'exact']],
    ['Arial-ItalicMT', 'Regular', ['Arial', 'Italic', 'exact']],
    ['Arial Bold', 'Regular', ['Arial', 'Bold', 'exact']],
    ['Arial Black', 'Regular', ['Arial Black', 'Regular', 'exact']],
    ['Times New Roman', 'Regular', ['Times New Roman', 'Regular', 'exact']],
    ['TimesNewRomanPSMT', 'Regular', ['Times New Roman', 'Regular', 'exact']],
    ['TimesNewRomanPS-BoldMT', 'Regular', ['Times New Roman', 'Bold', 'exact']],
    ['Times New Roman Bold', 'Regular', ['Times New Roman', 'Bold', 'normalized']],
    // Adobe and Linotype families.
    ['Myriad Pro', 'Semibold', ['Myriad Pro', 'Semibold', 'exact']],
    ['MyriadPro-Semibold', 'Regular', ['Myriad Pro', 'Semibold', 'exact']],
    ['Myriad', 'Regular', ['Myriad Pro', 'Regular', 'family']],
    ['MyriadPro-BoldCond', 'Regular', ['Myriad Pro', 'Bold Condensed', 'exact']],
    ['Frutiger', 'Regular', ['Frutiger LT Std', '55 Roman', 'family']],
    ['Frutiger LT Std', 'Bold', ['Frutiger LT Std', '65 Bold', 'exact']],
    ['Frutiger LT 45 Light', 'Regular', ['Frutiger LT Std', '45 Light', 'family']],
    ['FrutigerLTStd-Roman', 'Regular', ['Frutiger LT Std', '55 Roman', 'exact']],
    // Apple's hidden system font names, and Segoe UI.
    ['.SFNS', 'Regular', ['SF Pro', 'Regular', 'normalized']],
    ['.SF NS', 'Semibold', ['SF Pro', 'Semibold', 'normalized']],
    ['SF Pro Text', 'Regular', ['SF Pro', 'Regular', 'family']],
    ['Segoe UI', 'Semibold', ['Segoe UI', 'Semibold', 'exact']],
    ['SegoeUI', 'Regular', ['Segoe UI', 'Regular', 'exact']],
    ['SegoeUI-Bold', 'Regular', ['Segoe UI', 'Bold', 'exact']],
    ['segoe ui', 'Bold', ['Segoe UI', 'Bold', 'normalized']],
    // Arabic families, by their Latin, PostScript, and Arabic names.
    ['Noto Kufi Arabic', 'Bold', ['Noto Kufi Arabic', 'Bold', 'exact']],
    ['NotoKufiArabic-Bold', 'Regular', ['Noto Kufi Arabic', 'Bold', 'exact']],
    ['GE SS Two', 'Medium', ['GE SS Two', 'Medium', 'exact']],
    ['GESSTwo', 'Bold', ['GE SS Two', 'Bold', 'normalized']],
    ['GE SS Two Bold', 'Regular', ['GE SS Two', 'Bold', 'normalized']],
    ['GESSTwoBold-Bold', 'Regular', ['GE SS Two', 'Bold', 'exact']],
    ['جي إي إس إس تو', 'Light', ['GE SS Two', 'Light', 'exact']],
    ['Tajawal', 'Bold', ['Tajawal', 'Bold', 'exact']],
    ['Tajawal-Bold', 'Regular', ['Tajawal', 'Bold', 'exact']],
    ['29LT Bukra', 'Bold', ['29LT Bukra', 'Bold', 'exact']],
    ['29LTBukra', 'Regular', ['29LT Bukra', 'Regular', 'normalized']],
    ['29LTBukra-Bold', 'Regular', ['29LT Bukra', 'Bold', 'exact']],
    ['DIN Next LT Arabic', 'Bold', ['DIN Next LT Arabic', 'Bold', 'exact']],
    ['DINNextLTArabic-Regular', 'Regular', ['DIN Next LT Arabic', 'Regular', 'exact']],
    ['DIN Next Arabic', 'Regular', ['DIN Next LT Arabic', 'Regular', 'family']],
    // PDF subsets and other PDF, PSD and PPTX spellings.
    ['ABCDEF+OpenSans-SemiBold', 'Regular', ['Open Sans', 'SemiBold', 'exact']],
    ['QWERTY+OpenSans-SemiBoldItalic', 'Regular', ['Open Sans', 'SemiBold Italic', 'exact']],
    ['OpenSans', 'Regular', ['Open Sans', 'Regular', 'normalized']],
    ['Open Sans SemiBold', 'Regular', ['Open Sans', 'SemiBold', 'normalized']],
    ['Open Sans Condensed', 'Regular', ['Open Sans', 'Regular', 'family']],
    // CSS stacks name their first family.
    [
      '"Helvetica Neue LT", Arial, sans-serif',
      'Regular',
      ['HelveticaNeueLT', 'Regular', 'normalized']
    ],
    ["'Open Sans', sans-serif", 'SemiBold', ['Open Sans', 'SemiBold', 'exact']],
    // Japanese W weights, and typos.
    ['Hiragino Sans', 'W6', ['Hiragino Sans', 'W6', 'exact']],
    ['HiraginoSans-W3', 'Regular', ['Hiragino Sans', 'W3', 'exact']],
    ['Montserat', 'Bold', ['Montserrat', 'Bold', 'fuzzy']]
  ] as const)('%p %p resolves to %p', (family, style, expected) => {
    expect(resolve(family, style)).toEqual([...expected])
  })

  test.each([
    'Arimo',
    'Helvetica Now',
    'Noto Serif',
    'Noto Sans Arabic',
    'Myriad Hebrew',
    'Futura',
    'Avenir Next',
    'Roboto',
    'Inder',
    'GE SS',
    'GE Thameen',
    'Bukra',
    'DIN Next',
    'SF Mono',
    'Segoe Print',
    'Times',
    'Lato',
    ''
  ])('never takes %p for an unrelated family', (family) => {
    expect(resolve(family)).toBeNull()
  })

  test('never takes a family named with a style word for its plain family', () => {
    const only = new FontNameIndex([face('Arial Black', 'Regular', 900)])
    expect(only.match('Arial')).toBeNull()
    expect(only.match('ArialMT')).toBeNull()
  })
})

describe('font names', () => {
  test.each([
    ['ABCDEF+HelveticaNeueLTStd-BdCn', 'Helvetica Neue LT Std', 700, false, 'condensed'],
    ['Helvetica Neue LT Std 75 Bold', 'Helvetica Neue LT Std', 700, false, null],
    ['Helvetica Neue LT Std 56 Italic', 'Helvetica Neue LT Std', 400, true, null],
    ['Arial-BoldItalicMT', 'Arial', 700, true, null],
    ['OpenSans-ExtraBold', 'Open Sans', 800, false, null],
    ['Inter Semi Bold', 'Inter', 600, false, null],
    ['NotoSansArabic-ExtraLight', 'Noto Sans Arabic', 200, false, null],
    ['Cairo', 'Cairo', null, false, null],
    ['IBMPlexSansArabic-Medium', 'IBM Plex Sans Arabic', 500, false, null],
    ['Univers 67 Bold Condensed', 'Univers Condensed', 700, false, 'condensed']
  ] as const)('%p is %p at %p', (name, family, weight, italic, width) => {
    const parsed = parseFontName(name)
    expect(fontNameFamily(name)).toBe(family)
    expect([parsed.weight, parsed.italic, parsed.width]).toEqual([weight, italic, width])
  })
})

describe('catalogue families', () => {
  const GOOGLE = [
    'Arimo',
    'Cairo',
    'IBM Plex Sans Arabic',
    'Montserrat',
    'Noto Kufi Arabic',
    'Noto Sans',
    'Noto Sans Arabic',
    'Open Sans',
    'Tajawal',
    'Inter'
  ]

  test.each([
    ['OpenSans-SemiBold', 'Open Sans'],
    ['ABCDEF+NotoKufiArabic-Bold', 'Noto Kufi Arabic'],
    ['IBMPlexSansArabic', 'IBM Plex Sans Arabic'],
    ['tajawal', 'Tajawal'],
    ['Noto Sans', 'Noto Sans'],
    ['InterVariable', 'Inter']
  ])('%p is %p in a provider catalogue', (name, family) => {
    expect(matchFontFamily(name, GOOGLE)?.family).toBe(family)
  })

  test.each(['Helvetica Neue', 'Futura', 'Arial', 'Noto Serif'])(
    '%p is in no free catalogue',
    (name) => {
      expect(matchFontFamily(name, GOOGLE)).toBeNull()
    }
  )
})
