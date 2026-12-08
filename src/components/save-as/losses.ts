import { computed } from 'vue'

import { useFileMessages } from '@lawha/vue/i18n'

import type { SaveLoss } from '@/app/document/save-as/formats'

/** Each thing a format can lose, as a sentence in the person's language. */
export function useSaveLossLabels() {
  const t = useFileMessages()
  return computed<Record<SaveLoss, string>>(() => ({
    onePage: t.value.lossOnePage,
    oneFrame: t.value.lossOneFrame,
    flatDrawing: t.value.lossFlatDrawing,
    pixels: t.value.lossPixels,
    pixelLayers: t.value.lossPixelLayers,
    code: t.value.lossCode,
    prototypes: t.value.lossPrototypes,
    instances: t.value.lossInstances,
    variables: t.value.lossVariables,
    effects: t.value.lossEffects,
    slides: t.value.lossSlides,
    pdfPages: t.value.lossPdfPages,
    illustrator: t.value.lossIllustrator,
    cmyk: t.value.lossCmyk
  }))
}
