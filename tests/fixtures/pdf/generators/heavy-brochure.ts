/**
 * A heavy, print-like document as HTML, which Chromium prints to the PDF the interaction
 * performance spec opens (`tests/e2e/perf/imported-document.spec.ts`). Its pages hold what
 * importers turn into many small layers: a two-column bilingual menu with hundreds of text runs
 * and clipped cards, a nutrition label of rules and small text, a vector map of thousands of
 * paths in clip groups, and a grid of clipped photos. Everything is placed from a seeded
 * sequence, so every print is the same.
 */

const FONTS = `
@font-face{font-family:"Noto Naskh Arabic";src:url("/tests/fixtures/fonts/NotoNaskhArabic-Regular.ttf")}
@font-face{font-family:"Inter";src:url("/tests/fixtures/fonts/InterVariable-Latin.ttf")}`

const DISHES = [
  ['Grilled halloumi', 'حلومي مشوي'],
  ['Lentil soup', 'شوربة عدس'],
  ['Chicken shawarma', 'شاورما دجاج'],
  ['Falafel plate', 'طبق فلافل'],
  ['Lamb kofta', 'كفتة لحم'],
  ['Fattoush salad', 'سلطة فتوش'],
  ['Stuffed vine leaves', 'ورق عنب محشي'],
  ['Mixed grill', 'مشاوي مشكلة'],
  ['Kunafa', 'كنافة'],
  ['Mint lemonade', 'ليمون بالنعناع']
] as const

const NUTRIENTS = [
  'Total Fat',
  'Saturated Fat',
  'Trans Fat',
  'Cholesterol',
  'Sodium',
  'Total Carbohydrate',
  'Dietary Fiber',
  'Total Sugars',
  'Added Sugars',
  'Protein',
  'Vitamin D',
  'Calcium',
  'Iron',
  'Potassium'
] as const

function sequence(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 32
  }
}

function menuPage(index: number): string {
  const next = sequence(index + 1)
  const items: string[] = []
  for (let item = 0; item < 48; item++) {
    const [english, arabic] = DISHES[(item + index) % DISHES.length]
    const price = (8 + next() * 40).toFixed(2)
    items.push(`<div class="item">
  <div class="thumb" style="background:hsl(${Math.round(next() * 360)} 60% 60%)"></div>
  <div class="name">${english} <span class="no">#${item + 1}</span></div>
  <div class="ar" dir="rtl">${arabic} — طبق اليوم مع خبز طازج</div>
  <div class="desc">Served with rice, pickles and garlic sauce. Contains nuts and dairy.</div>
  <div class="price">${price}</div>
</div>`)
  }
  return `<section class="page menu"><h1>Menu ${index + 1} <span dir="rtl">قائمة الطعام</span></h1>
<div class="items">${items.join('\n')}</div></section>`
}

function nutritionPage(index: number): string {
  const next = sequence(100 + index)
  const labels: string[] = []
  for (let label = 0; label < 6; label++) {
    const rows = NUTRIENTS.map((nutrient) => {
      const grams = (next() * 30).toFixed(1)
      const daily = Math.round(next() * 40)
      return `<tr><td>${nutrient} <b>${grams}g</b></td><td class="dv">${daily}%</td></tr>`
    }).join('')
    labels.push(`<div class="label"><div class="title">Nutrition Facts</div>
<div class="ar" dir="rtl">القيمة الغذائية لكل حصة</div>
<div class="serving">8 servings per container<br>Serving size 2/3 cup (55g)</div>
<div class="cal">Calories <b>${Math.round(100 + next() * 300)}</b></div>
<table>${rows}</table></div>`)
  }
  return `<section class="page nutrition">${labels.join('\n')}</section>`
}

function vectorPage(index: number): string {
  const next = sequence(200 + index)
  const groups: string[] = []
  const clips: string[] = []
  for (let group = 0; group < 30; group++) {
    const gx = (group % 6) * 95
    const gy = Math.floor(group / 6) * 150
    clips.push(
      `<clipPath id="c${index}-${group}"><rect x="${gx}" y="${gy}" width="90" height="140" rx="8"/></clipPath>`
    )
    const paths: string[] = []
    for (let path = 0; path < 80; path++) {
      const x = gx + next() * 90
      const y = gy + next() * 140
      const r = 2 + next() * 9
      paths.push(
        `<path d="M${x.toFixed(1)} ${y.toFixed(1)}l${r.toFixed(1)} ${(r / 2).toFixed(1)}l${(-r / 3).toFixed(1)} ${r.toFixed(1)}q${(-r).toFixed(1)} ${(r / 2).toFixed(1)} ${(-r / 2).toFixed(1)} ${(-r).toFixed(1)}z" fill="hsl(${Math.round(next() * 360)} 55% 50%)" stroke="#123" stroke-width="0.3"/>`
      )
    }
    groups.push(`<g clip-path="url(#c${index}-${group})">${paths.join('')}</g>`)
  }
  return `<section class="page vector"><svg width="570" height="750" viewBox="0 0 570 750">
<defs>${clips.join('')}</defs>${groups.join('\n')}</svg></section>`
}

function photoPage(photo: string): string {
  const cells: string[] = []
  for (let cell = 0; cell < 40; cell++) {
    cells.push(
      `<figure><img src="${photo}" style="transform:scale(${1 + (cell % 5) * 0.2})"><figcaption>Photo ${cell + 1} <span dir="rtl">صورة</span></figcaption></figure>`
    )
  }
  return `<section class="page photos">${cells.join('\n')}</section>`
}

/** The document, `photo` a URL of a small picture to repeat. */
export function heavyBrochureHTML(photo: string, repeat = 2): string {
  const pages: string[] = []
  for (let index = 0; index < repeat; index++) {
    pages.push(menuPage(index), nutritionPage(index), vectorPage(index), photoPage(photo))
  }
  return `<!doctype html><html><head><meta charset="utf-8"><style>${FONTS}
@page{size:595pt 842pt;margin:0}
body{margin:0;font-family:Inter;font-size:7pt;color:#222}
.page{width:595pt;height:842pt;overflow:hidden;break-after:page;position:relative;box-sizing:border-box;padding:12pt}
h1{font-size:16pt;margin:0 0 6pt}
.items{columns:2;column-gap:10pt}
.item{break-inside:avoid;position:relative;border:0.5pt solid #ccc;border-radius:5pt;overflow:hidden;padding:3pt 34pt 3pt 30pt;margin-bottom:3pt;height:24pt}
.thumb{position:absolute;left:3pt;top:3pt;width:24pt;height:24pt;border-radius:12pt}
.name{font-weight:600}.no{color:#999}
.ar{font-family:"Noto Naskh Arabic";font-size:7pt}
.desc{color:#666;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.price{position:absolute;right:4pt;top:8pt;font-weight:700;border-bottom:1pt dotted #999}
.nutrition{display:grid;grid-template-columns:repeat(3,1fr);gap:8pt}
.label{border:1pt solid #000;padding:4pt;overflow:hidden}
.label .title{font-size:14pt;font-weight:800;border-bottom:4pt solid #000}
.label .cal{font-size:11pt;border-bottom:2pt solid #000}
.label table{width:100%;border-collapse:collapse}
.label td{border-bottom:0.5pt solid #000;padding:1pt 0}
.label .dv{text-align:right;font-weight:700}
.photos{display:grid;grid-template-columns:repeat(5,1fr);gap:6pt}
figure{margin:0;overflow:hidden;border-radius:4pt}
figure img{width:100%;height:70pt;object-fit:cover;display:block}
figcaption{font-size:6pt}
</style></head><body>${pages.join('\n')}</body></html>`
}
