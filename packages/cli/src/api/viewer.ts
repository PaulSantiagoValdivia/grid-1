/**
 * VEW-110: Grid's viewer for a developer's own page, `planViewer(plan)`: the preview page written
 * whole, with each floor's drawing (the viewer's SVG, every part with its `data-id`) and the model
 * the page draws in 3D with WebGL, which it turns, zooms, walks and cuts away itself. It calls
 * nothing and loads nothing: a click on a part selects it by its plan id, on the drawing or on the
 * model, and the page posts the selection to the page it is embedded in
 * (`{ type: 'grid-viewer/selection', selection }`, each part with its id, kind, name and floor).
 */
import { liveModel } from '@ongrid/floorplan/geometry/export/live'
import { planFloors, resolveFloor } from '@ongrid/floorplan/geometry'
import { planPicture, pictureToSvg } from '@ongrid/viewer/src/picture'
import { viewerPageHtml, type ViewerPageData } from '@ongrid/viewer/src/page/previewPage'
import { partBounds } from '../draw/partBoxes'
import { cameraFor } from '../draw/cameraAsk'
import { WALK_EYE_HEIGHT } from '../describe/walk'
import { planParts } from '../preview/record'
import { surveyPlan } from '../quantities/survey'
import { readInMemory, refused, type PlanInput, type Refused } from './read'

/** What `planViewer` takes. */
export interface PlanViewerOptions {
  /** The page's title; "Grid viewer" when left out. */
  readonly title?: string
  /** The floor the 2D drawing opens on; the ground floor when left out. */
  readonly floor?: string
  /** `dark` for the drawing on a dark page; `working` (the default) on a light one. */
  readonly look?: 'working' | 'dark'
}

const round = (n: number): number => Math.round(n * 1000) / 1000

/** The plan as one HTML page to embed (an `iframe`'s `srcdoc`, or a file): its drawings, its 3D model and the same picking as Grid's preview. */
export function planViewer(plan: PlanInput, options: PlanViewerOptions = {}): ({ readonly ok: true; readonly html: string }) | Refused {
  try {
    const loaded = readInMemory(plan).plan
    const look = options.look ?? 'working'
    const first = resolveFloor(loaded, options.floor ?? null)
    const floors = planFloors(loaded)
    // The floor asked for comes first: the page opens on the first floor it is given.
    const ordered = [...floors.filter((f) => f.id === first), ...floors.filter((f) => f.id !== first)]
    const drawings: Record<string, ViewerPageData['drawings'][string]> = {}
    for (const floor of ordered) {
      const picture = planPicture(loaded, { floor: floor.id, look, showDimensions: true })
      const boxes = partBounds(loaded, floor.id).map((part) => ({ id: part.id, x: round(part.bounds.min.x), y: round(-part.bounds.max.y), width: round(part.bounds.width), height: round(part.bounds.height) }))
      drawings[floor.id] = { svg: pictureToSvg(picture, 1, { label: false }), boxes }
    }
    const data: ViewerPageData = {
      planFile: null,
      floors: ordered.map((f) => ({ id: f.id, name: f.name })),
      parts: [...planParts(loaded).values()].map((p) => ({ id: p.id, kind: p.kind, name: p.name, floor: p.floor })),
      drawings,
      model: liveModel(loaded),
      camera: cameraFor(loaded, surveyPlan(loaded), {}),
      eyeHeight: WALK_EYE_HEIGHT,
    }
    return { ok: true, html: viewerPageHtml(data, options.title) }
  } catch (error) {
    return refused(error, 'call/arguments')
  }
}
