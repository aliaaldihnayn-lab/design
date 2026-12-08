import { params } from '@nanostores/i18n'

import { i18n } from '#vue/i18n/create'

export const filesMessageDefaults = {
  importLabel: 'Import',
  importHTMLCSS: 'Import HTML/CSS',
  importHTMLCSSDescription: 'Paste HTML plus optional CSS or compiled Tailwind CSS.',
  importFailed: 'Import failed. Check the HTML and CSS, then try again.',
  importReplacesDocument: 'Import replaces the current document.',
  importing: 'Importing…',
  importToCanvas: 'Import to canvas',
  newTab: 'New tab',
  home: 'Home',
  closeTab: params('Close {name}'),
  unsavedChanges: 'Unsaved changes',
  saveBeforeClosing: params('Save changes to “{name}”?'),
  saveBeforeClosingDescription: 'Your changes will be discarded if you close without saving.',
  discard: 'Don’t Save',
  clipboardImageUnavailableWeb:
    'Pasted design includes 1 image that cannot be loaded in the web app. Use the desktop app to include it.',
  clipboardImagesUnavailableWeb: params(
    'Pasted design includes {count} images that cannot be loaded in the web app. Use the desktop app to include them.'
  ),
  clipboardImageFetchFailed:
    'Failed to fetch 1 image from Figma. Check that the source file is accessible and try again.',
  clipboardImagesFetchFailed: params(
    'Failed to fetch {count} images from Figma. Check that the source file is accessible and try again.'
  ),
  mermaidPasteFailed: params('Could not read the Mermaid diagram. {error}'),
  recentFiles: 'Recent files',
  recentFilesDescription: 'Continue working on a design or start a new one.',
  noRecentFiles: 'No recent files yet',
  noRecentFilesDescription: 'Files you open in the desktop app will appear here.',
  noRecentDesigns: 'No recent designs',
  noRecentBoards: 'No recent boards',
  searchFiles: 'Search files…',
  searchRecentAndStorageFiles: 'Search recent and storage files…',
  newDesign: 'New design',
  newFile: 'New file',
  createDesign: 'Design',
  createBoard: 'Board',
  allFiles: 'All files',
  fileKind: 'File type',
  createIn: params('Creates it in {place}'),
  noMatchingFiles: params('No files match “{query}”.'),
  documentActions: params('Actions for {name}'),
  deleteDocument: 'Delete',
  deleteDocumentConfirmation: params('Delete “{name}”?'),
  deleteDocumentDescription:
    'The document is deleted for everyone who can open it. This can’t be undone.',
  deleteDocumentFailed: params('Couldn’t delete “{name}”. Try again.'),
  saveAsPrompt: 'Save as:',
  /** Save As: every format Lawha writes, and what each can't keep. */
  saveAsHeading: 'Save as',
  saveAsDescription: 'Choose a format; the file name follows it.',
  saveAsName: 'File name',
  saveAsFormat: 'Format',
  saveAsEditableGroup: 'Keep editing in the file',
  saveAsCopyGroup: 'Save a copy',
  saveAsEditableNote: 'Opens again as this document. Save writes to this file from now on.',
  saveAsCopyNote: 'Saves a copy. This document keeps saving where it did.',
  saveAsLossesHeading: 'What this format can’t keep',
  saveAsKeepFig: 'Also save a .fig file, so nothing is lost',
  saveAsAction: 'Save',
  saveAsFailed: 'The file couldn’t be saved.',
  saveAsNoFile: 'This document isn’t saved to a file yet.',
  saveAsUnwritable:
    'Lawha doesn’t save back to the format this document was opened from, so choose one to save it in.',
  saveAsPermission:
    'The browser didn’t allow saving to the original file. Choose where to save it.',
  lossOnePage: 'Only the current page is saved; other pages are left out.',
  lossOneFrame: 'Only one frame of the current page is saved: its only layer, or its first frame.',
  lossFlatDrawing: 'Layers become a flat drawing: components, auto layout, and variables are lost.',
  lossPixels: 'Everything becomes pixels; text and shapes can’t be edited again.',
  lossPixelLayers:
    'Layers become pixel layers: live text effects, vectors, and masks become pixels.',
  lossCode: 'It’s written as code and doesn’t open again as a design.',
  lossPrototypes: 'Prototype links and interactions are dropped.',
  lossInstances: 'Component instances become plain layers.',
  lossVariables: 'Variables are replaced by their values.',
  lossEffects: 'Some effects and styles are simplified.',
  lossSlides: 'Each top-level frame becomes a slide.',
  lossPdfPages: 'Each top-level frame becomes a page.',
  lossIllustrator:
    'It’s saved in the PDF-compatible form Illustrator opens, as artwork rather than live layers.',
  lossCmyk: 'Colors are converted to CMYK for print.',
  saveInPlaceHeading: params('Save to {name}?'),
  saveInPlaceDescription: params('{format} can’t hold everything in this document:'),
  saveInPlaceAction: 'Save to the original file',
  saveInPlaceKeepFig: 'Also keep a .fig copy next to it',
  saveInPlaceDontAsk: params('Don’t ask again for {format} files'),
  /** What the canvas shows while a document opens, by the step it is on. */
  preparingDocument: 'Preparing document',
  preparationReading: 'Reading document',
  preparationDecoding: 'Decoding Figma document',
  preparationMaterializing: 'Preparing layers',
  preparationPopulatingPage: 'Preparing page',
  preparationResolvingFonts: 'Resolving fonts',
  preparationResolvingFallbacks: 'Finalizing typography',
  preparationLayout: 'Computing layout',
  preparationDrawingShaders: 'Drawing shaders',
  preparationPreparingRender: 'Preparing canvas',
  preparationLoading: 'Loading…',
  preparationProgress: params('{completed} of {total}'),
  browserFileAPINotSupported:
    "Your browser doesn't support the local file API. Files will be downloaded instead of saved in place.",
  createText: 'Text document'
} as const

export const filesMessages = i18n('files', filesMessageDefaults)
