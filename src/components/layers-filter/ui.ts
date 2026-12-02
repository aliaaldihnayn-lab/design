import { tv } from 'tailwind-variants'

import type { ComponentUI } from '@/components/ui/types'
import layersFilterTheme from '@/theme/layers-filter'

export const layersFilter = tv(layersFilterTheme)
export type LayersFilterUI = ComponentUI<typeof layersFilterTheme>
