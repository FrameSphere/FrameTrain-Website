import type { ManifestTool } from './types'

// Statisches Manifest, solange noch nie ein Geraet des Nutzers gesehen wurde.
export const FALLBACK_TOOLS: ManifestTool[] = [
  {
    name: 'system_status',
    title: 'FrameTrain status',
    description:
      'Explains how to connect the FrameTrain desktop app. Relevant when no other FrameTrain tools are ' +
      'available: it returns setup steps (install the app, sign in, enable remote access). FrameTrain runs ' +
      'training and data locally on the user\'s computer, so the app must be running.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
]
