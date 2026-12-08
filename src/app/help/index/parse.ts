import * as v from 'valibot'

import { helpIndexSchema } from '../schema.js'
import type { HelpIndexData } from '../types.js'

/** The index from its generated JSON text, checked against its schema. */
export function parseHelpIndex(json: string): HelpIndexData {
  return v.parse(v.pipe(v.string(), v.parseJson(), helpIndexSchema), json)
}
