/**
 * Barrel re-export untuk seluruh tipe & helper routing peta jalan.
 * Menjaga kompatibilitas penuh seluruh impor `@/lib/peta/road-routing`.
 */

export {
  DEFAULT_MAX_SAME_ISLAND_JUMP_KM,
  ISLAND_REGION_LABELS,
  DEFAULT_MAP_TILE_MODE,
  MAP_TILE_MODE_LABELS,
  ROAD_CLASS_LABELS,
  ROUTE_SOURCE_LABELS,
  MAP_TILE_URLS,
  classifyRoadClass,
  formatDurationId,
  extractRoadsFromOsrmSteps,
  buildPrimaryRouteLabel,
  buildChunkedIndices,
  simplifyTrailPoints,
  detectIndonesianIslandRegion,
  splitWaypointsByIslandOrJump,
  buildStraightRouteForWaypoints,
  type RoadClass,
  type RouteResolutionSource,
  type RouteLineMode,
  type IndonesianIslandRegion,
  type MapTileMode,
  type RouteWaypoint,
  type DetectedRoadSegment,
  type RouteLegDetail,
  type ResolvedSalesRoute,
  type OsrmStepLike,
  type OsrmLegLike,
} from './road-routing-types.ts';

export {
  clearRoadRouteCache,
  fetchRoadRouteForWaypoints,
  matchGpsTrailToRoads,
} from './road-routing-osrm.ts';

export {
  sampleDirectionArrows,
  sliceRouteSegmentOnPolyline,
  type DirectionArrowPoint,
  type SliceRouteSegmentOptions,
} from './road-routing-geometry.ts';
