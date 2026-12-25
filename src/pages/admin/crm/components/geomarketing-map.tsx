import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Crosshair,
  MapPin,
} from 'lucide-react';
import type LType from 'leaflet';
import { BrandLazyLoader } from '@/components/feedback/brand-lazy-loader';
import { MapControlsOverlay } from '@/components/shared/map-controls-overlay';
import { Button } from '@/components/ui/button';
import {
  INDONESIA_MAP_BOUNDS,
  MAP_MAX_BOUNDS_VISCOSITY,
  MAP_MAX_ZOOM,
  MAP_TILE_MAX_NATIVE_ZOOM,
  MAP_ZOOM_DELTA,
  MAP_ZOOM_SNAP,
  computeListMapConstraints,
  type GeographicBounds,
} from '@/lib/peta/map-bounds';
import { attachPinchZoomListeners } from '@/lib/peta/map-gesture';
import {
  computePinCenterOffsetPx,
  resolveMapPinDetailHref,
} from '@/lib/peta/map-popup';
import {
  DEFAULT_MAP_TILE_MODE,
  MAP_TILE_URLS,
  type MapTileMode,
} from '@/lib/peta/road-routing';
import {
  formatCoordinateString,
  type UnifiedMapPin,
} from '@/services/geomarketing-logic';
import type { CrmKategoriRecord } from '@/types/blueprint';
import { resolveNamaKota } from '@/pages/admin/database/lib/address-helpers';
import {
  KLIEN_KATEGORI_LIST,
  getKlienKategoriMeta,
  normalizeKlienKategori,
} from '@/pages/admin/database/lib/klien-kategori';

export interface GeoMarketingMapProps {
  pins: readonly UnifiedMapPin[];
  selectedPinId: string | null;
  onSelectPin: (id: string) => void;
  pickCoordinateMode: boolean;
  onTogglePickMode: () => void;
  draftCoords: { latitude: number; longitude: number } | null;
  onPickCoordinates: (latitude: number, longitude: number) => void;
  canWrite: boolean;
  fitKey?: string;
  fullBleed?: boolean;
  heightClassName?: string;
  legendMode?: 'all' | 'klien' | 'mitra';
  showLegend?: boolean;
  showPickButton?: boolean;
}

// Tile presets sourced from @/lib/peta/road-routing (MAP_TILE_URLS)

function isDarkThemeActive(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.classList.contains('dark');
}

function toLeafletBounds(
  L: typeof LType,
  bounds: GeographicBounds,
): LType.LatLngBounds {
  return L.latLngBounds(
    [bounds.south, bounds.west],
    [bounds.north, bounds.east],
  );
}

function getPinPalette(kategori: CrmKategoriRecord): {
  fill: string;
  stroke: string;
  label: string;
} {
  if (kategori === 'mitra_strategis') {
    return {
      fill: '#0EA5E9',
      stroke: '#0369A1',
      label: 'Mitra Strategis',
    };
  }
  const meta = getKlienKategoriMeta(kategori);
  return {
    fill: meta.hex,
    stroke: meta.strokeHex,
    label: meta.label,
  };
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function buildMarkerSvg(
  kategori: CrmKategoriRecord,
  isSelected: boolean,
): string {
  const palette = getPinPalette(kategori);
  const size = isSelected ? 36 : 28;
  const strokeWidth = isSelected ? 2.6 : 1.8;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M12 2C7.86 2 4.5 5.36 4.5 9.5c0 5.33 6.32 11.42 7.05 12.1a.66.66 0 0 0 .9 0C13.18 20.92 19.5 14.83 19.5 9.5 19.5 5.36 16.14 2 12 2Z" fill="${palette.fill}" stroke="${isSelected ? '#FFFFFF' : palette.stroke}" stroke-width="${strokeWidth}" />
    <circle cx="12" cy="9.5" r="3" fill="#0F172A" />
  </svg>`;
}

function buildDraftMarkerSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="9" fill="#D4A843" fill-opacity="0.22" stroke="#D4A843" stroke-width="2" stroke-dasharray="3 2" />
    <circle cx="12" cy="12" r="3.2" fill="#D4A843" stroke="#0F172A" stroke-width="1.5" />
  </svg>`;
}

function buildPopupHtml(pin: UnifiedMapPin): string {
  const palette = getPinPalette(pin.kategori);
  const kota = resolveNamaKota(pin.alamatLengkap, pin.kotaProvinsi);
  const principalId =
    'principalId' in pin && typeof pin.principalId === 'string'
      ? pin.principalId
      : null;
  const detailHref = resolveMapPinDetailHref({
    id: pin.id,
    kategori: pin.kategori,
    principalId,
  });

  return `<div style="max-width:260px;font-family:inherit;line-height:1.35;text-align:center;">
    <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:${palette.fill};margin-bottom:2px;">
      ${escapeHtml(palette.label)} · ${escapeHtml(kota)}
    </div>
    <div style="font-size:13px;font-weight:700;line-height:1.3;margin-bottom:2px;">
      <a href="${escapeHtml(detailHref)}" data-pin-detail-link="true" class="gmg-map-popup-title">${escapeHtml(pin.namaLokasi)}</a>
    </div>
    <div style="font-size:11px;opacity:0.85;">
      ${escapeHtml(pin.industri || '-')}
    </div>
  </div>`;
}

export function GeoMarketingMap({
  pins,
  selectedPinId,
  onSelectPin,
  pickCoordinateMode,
  onTogglePickMode,
  draftCoords,
  onPickCoordinates,
  canWrite,
  fitKey,
  fullBleed = false,
  heightClassName = 'aspect-[4/3] sm:aspect-[3/1]',
  legendMode = 'all',
  showLegend = true,
  showPickButton = true,
}: GeoMarketingMapProps) {
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const leafletRef = useRef<typeof LType | null>(null);
  const mapRef = useRef<LType.Map | null>(null);
  const tileLayerRef = useRef<LType.TileLayer | null>(null);
  const markersLayerRef = useRef<LType.LayerGroup | null>(null);
  const draftLayerRef = useRef<LType.LayerGroup | null>(null);
  const markerMapRef = useRef<Map<string, LType.Marker>>(new Map());
  const hasFittedInitialRef = useRef(false);
  const lastFitKeyRef = useRef<string | undefined>(undefined);

  const pinsRef = useRef(pins);
  const onSelectPinRef = useRef(onSelectPin);
  const selectedPinIdRef = useRef(selectedPinId);
  const pickModeRef = useRef(pickCoordinateMode);
  const onPickCoordsRef = useRef(onPickCoordinates);

  pinsRef.current = pins;
  onSelectPinRef.current = onSelectPin;
  selectedPinIdRef.current = selectedPinId;
  pickModeRef.current = pickCoordinateMode;
  onPickCoordsRef.current = onPickCoordinates;

  const [mapReady, setMapReady] = useState(false);
  const [isFullView, setIsFullView] = useState(false);
  const [tileMode, setTileMode] = useState<MapTileMode>(DEFAULT_MAP_TILE_MODE);
  const tileModeRef = useRef<MapTileMode>(DEFAULT_MAP_TILE_MODE);
  tileModeRef.current = tileMode;
  const [zoomState, setZoomState] = useState({
    zoom: 5,
    minZoom: 4,
    maxZoom: MAP_MAX_ZOOM,
  });

  const applyTileLayer = useCallback((mode: MapTileMode) => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }
    const isDark = isDarkThemeActive();
    const preset = MAP_TILE_URLS[mode];
    const darkTileClass =
      isDark && preset.invertDark
        ? 'invert hue-rotate-180 brightness-[0.88] contrast-[0.95] saturate-[0.7]'
        : '';
    tileLayerRef.current = L.tileLayer(isDark ? preset.dark : preset.light, {
      maxNativeZoom: Math.min(MAP_TILE_MAX_NATIVE_ZOOM, preset.maxZoom),
      maxZoom: MAP_MAX_ZOOM,
      noWrap: true,
      className: darkTileClass,
    }).addTo(map);
  }, []);

  const syncZoomState = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    setZoomState({
      zoom: map.getZoom(),
      minZoom: map.getMinZoom(),
      maxZoom: map.getMaxZoom(),
    });
  }, []);

  const applyListConstraints = useCallback(
    (currentPins: readonly UnifiedMapPin[]) => {
      const L = leafletRef.current;
      const map = mapRef.current;
      const el = containerRef.current;
      if (!L || !map) return null;

      const size = map.getSize();
      const widthPx = size.x || el?.clientWidth || 960;
      const heightPx = size.y || el?.clientHeight || 320;
      const constraints = computeListMapConstraints({
        pins: currentPins,
        containerWidthPx: widthPx,
        containerHeightPx: heightPx,
      });

      map.setMinZoom(constraints.minZoom);
      map.setMaxZoom(constraints.maxZoom);
      map.setMaxBounds(toLeafletBounds(L, constraints.maxBounds));
      if (map.getZoom() < constraints.minZoom) {
        map.setZoom(constraints.minZoom, { animate: false });
      }
      syncZoomState();
      return constraints;
    },
    [syncZoomState],
  );

  const focusPinOnMap = useCallback(
    (pin: UnifiedMapPin, marker: LType.Marker) => {
      const L = leafletRef.current;
      const map = mapRef.current;
      if (!L || !map) return;

      const targetZoom = Math.max(map.getZoom(), 11);
      const size = map.getSize();
      const heightPx = size.y || containerRef.current?.clientHeight || 320;
      const offsetDownPx = computePinCenterOffsetPx(heightPx);
      const targetPoint = map.project([pin.latitude, pin.longitude], targetZoom);
      const shiftedCenter = map.unproject(
        L.point(targetPoint.x, targetPoint.y - offsetDownPx),
        targetZoom,
      );
      map.setView(shiftedCenter, targetZoom, { animate: true });
      marker.openPopup();
    },
    [],
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handlePopupLinkClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const target = event.target;
      if (!(target instanceof Element)) return;
      const link = target.closest('a[data-pin-detail-link="true"]');
      if (!(link instanceof HTMLAnchorElement)) return;
      const href = link.getAttribute('href');
      if (!href || !href.startsWith('/admin/database/')) return;
      event.preventDefault();
      event.stopPropagation();
      navigate(href);
    };

    el.addEventListener('click', handlePopupLinkClick);
    return () => {
      el.removeEventListener('click', handlePopupLinkClick);
    };
  }, [navigate]);

  const counts = useMemo(() => {
    const res = {
      lead: 0,
      prospek: 0,
      qualified: 0,
      klien: 0,
      dormant: 0,
      mitra: 0,
    };
    for (const p of pins) {
      if (p.kategori === 'mitra_strategis') {
        res.mitra += 1;
      } else {
        res[normalizeKlienKategori(p.kategori)] += 1;
      }
    }
    return res;
  }, [pins]);

  useEffect(() => {
    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;
    let themeObserver: MutationObserver | null = null;
    let invalidateTimer: number | null = null;

    async function initMap() {
      if (!containerRef.current || mapRef.current) return;

      const L = await import('leaflet');
      if (cancelled || !containerRef.current) return;

      leafletRef.current = L;

      const initialWidth = containerRef.current.clientWidth || 960;
      const initialHeight = containerRef.current.clientHeight || 320;
      const initialConstraints = computeListMapConstraints({
        pins: pinsRef.current,
        containerWidthPx: initialWidth,
        containerHeightPx: initialHeight,
      });

      const map = L.map(containerRef.current, {
        center: [-2.5, 118.0],
        zoom: initialConstraints.minZoom,
        minZoom: initialConstraints.minZoom,
        maxZoom: initialConstraints.maxZoom,
        zoomSnap: MAP_ZOOM_SNAP,
        zoomDelta: MAP_ZOOM_DELTA,
        maxBounds: toLeafletBounds(L, initialConstraints.maxBounds),
        maxBoundsViscosity: MAP_MAX_BOUNDS_VISCOSITY,
        bounceAtZoomLimits: false,
        worldCopyJump: false,
        zoomControl: false,
        attributionControl: false,
        scrollWheelZoom: false,
        touchZoom: true,
        doubleClickZoom: true,
      });

      mapRef.current = map;
      applyTileLayer(tileModeRef.current);

      if (typeof MutationObserver !== 'undefined') {
        themeObserver = new MutationObserver(() => {
          applyTileLayer(tileModeRef.current);
        });
        themeObserver.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ['class'],
        });
      }

      const markersLayer = L.layerGroup().addTo(map);
      const draftLayer = L.layerGroup().addTo(map);

      map.on('click', (evt: LType.LeafletMouseEvent) => {
        if (!pickModeRef.current) return;
        const lat = Number(evt.latlng.lat.toFixed(6));
        const lng = Number(evt.latlng.lng.toFixed(6));
        onPickCoordsRef.current(lat, lng);
      });

      map.on('zoomend', syncZoomState);

      mapRef.current = map;
      markersLayerRef.current = markersLayer;
      draftLayerRef.current = draftLayer;

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => {
          map.invalidateSize({ animate: false });
          applyListConstraints(pinsRef.current);
        });
        resizeObserver.observe(containerRef.current);
      }

      invalidateTimer = window.setTimeout(() => {
        map.invalidateSize({ animate: false });
        applyListConstraints(pinsRef.current);
      }, 160);

      syncZoomState();
      setMapReady(true);
    }

    initMap();

    return () => {
      cancelled = true;
      if (invalidateTimer !== null) {
        window.clearTimeout(invalidateTimer);
      }
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
      if (themeObserver) {
        themeObserver.disconnect();
      }
      if (mapRef.current) {
        try {
          mapRef.current.stop();
          mapRef.current.remove();
        } catch {
          // Abaikan error pembersihan peta saat perpindahan rute cepat.
        }
        mapRef.current = null;
      }
      tileLayerRef.current = null;
      markersLayerRef.current = null;
      draftLayerRef.current = null;
      markerMapRef.current.clear();
      hasFittedInitialRef.current = false;
    };
  }, [applyListConstraints, applyTileLayer, syncZoomState]);

  useEffect(() => {
    if (!mapReady) return;
    applyTileLayer(tileMode);
  }, [mapReady, tileMode, applyTileLayer]);

  useEffect(() => {
    const el = containerRef.current;
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!mapReady || !el || !map || !L) return;

    return attachPinchZoomListeners({
      element: el,
      getZoom: () => map.getZoom(),
      getMinZoom: () => map.getMinZoom(),
      getMaxZoom: () => map.getMaxZoom(),
      onZoomAroundClientPoint: (point, nextZoom) => {
        const anchor = map.containerPointToLatLng(L.point(point.x, point.y));
        map.setZoomAround(anchor, nextZoom, { animate: false });
        syncZoomState();
      },
    });
  }, [mapReady, syncZoomState]);

  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const markersLayer = markersLayerRef.current;
    if (!mapReady || !L || !map || !markersLayer) return;

    markersLayer.clearLayers();
    markerMapRef.current.clear();

    for (const pin of pins) {
      const isSelected = pin.id === selectedPinId;
      const iconSize = isSelected ? 36 : 28;
      const icon = L.divIcon({
        className: 'gmg-leaflet-div-icon',
        html: buildMarkerSvg(pin.kategori, isSelected),
        iconSize: [iconSize, iconSize],
        iconAnchor: [iconSize / 2, iconSize - 2],
        popupAnchor: [0, -(iconSize - 6)],
      });

      const marker = L.marker([pin.latitude, pin.longitude], {
        icon,
        title: `${pin.namaLokasi} (${formatCoordinateString(pin.latitude, pin.longitude)})`,
      });

      marker.bindPopup(buildPopupHtml(pin), {
        maxWidth: 260,
        autoPan: false,
      });

      marker.on('click', () => {
        if (selectedPinIdRef.current === pin.id) {
          focusPinOnMap(pin, marker);
        } else {
          onSelectPinRef.current(pin.id);
        }
      });

      marker.addTo(markersLayer);
      markerMapRef.current.set(pin.id, marker);
    }

    const constraints = applyListConstraints(pins);

    const shouldFit =
      !hasFittedInitialRef.current || lastFitKeyRef.current !== fitKey;

    if (shouldFit) {
      const animateFit = hasFittedInitialRef.current;
      if (pins.length === 0) {
        map.fitBounds(toLeafletBounds(L, INDONESIA_MAP_BOUNDS), {
          paddingTopLeft: constraints?.padding.topLeft ?? [16, 16],
          paddingBottomRight: constraints?.padding.bottomRight ?? [16, 16],
          animate: animateFit,
        });
      } else {
        const bounds = L.latLngBounds(
          pins.map((p) => [p.latitude, p.longitude] as [number, number]),
        );
        const spanLat = Math.abs(bounds.getNorth() - bounds.getSouth());
        const spanLng = Math.abs(bounds.getEast() - bounds.getWest());
        const singlePin = pins[0];
        if (singlePin && (pins.length === 1 || (spanLat < 1e-5 && spanLng < 1e-5))) {
          map.setView(
            [singlePin.latitude, singlePin.longitude],
            Math.min(13, MAP_MAX_ZOOM),
            { animate: animateFit },
          );
        } else {
          map.fitBounds(bounds, {
            paddingTopLeft: constraints?.padding.topLeft ?? [48, 30],
            paddingBottomRight: constraints?.padding.bottomRight ?? [24, 18],
            maxZoom: 15,
            animate: animateFit,
          });
        }
      }
      hasFittedInitialRef.current = true;
      lastFitKeyRef.current = fitKey;
      syncZoomState();
    }
  }, [mapReady, pins, selectedPinId, fitKey, applyListConstraints, focusPinOnMap, syncZoomState]);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || !selectedPinId) return;

    const pin = pins.find((p) => p.id === selectedPinId);
    const marker = markerMapRef.current.get(selectedPinId);
    if (!pin || !marker) return;

    focusPinOnMap(pin, marker);
  }, [mapReady, pins, selectedPinId, focusPinOnMap]);

  useEffect(() => {
    const L = leafletRef.current;
    const draftLayer = draftLayerRef.current;
    if (!mapReady || !L || !draftLayer) return;

    draftLayer.clearLayers();
    if (draftCoords) {
      const icon = L.divIcon({
        className: 'gmg-leaflet-div-icon',
        html: buildDraftMarkerSvg(),
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });
      L.marker([draftCoords.latitude, draftCoords.longitude], {
        icon,
        title: `Koordinat Dipilih (${formatCoordinateString(draftCoords.latitude, draftCoords.longitude)})`,
      }).addTo(draftLayer);
    }
  }, [mapReady, draftCoords]);

  const handleFitAll = useCallback(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map) return;

    const currentPins = pinsRef.current;
    const constraints = applyListConstraints(currentPins);
    if (currentPins.length === 0) {
      map.fitBounds(toLeafletBounds(L, INDONESIA_MAP_BOUNDS), {
        paddingTopLeft: constraints?.padding.topLeft ?? [16, 16],
        paddingBottomRight: constraints?.padding.bottomRight ?? [16, 16],
      });
      syncZoomState();
      return;
    }

    const bounds = L.latLngBounds(
      currentPins.map((p) => [p.latitude, p.longitude] as [number, number]),
    );
    const spanLat = Math.abs(bounds.getNorth() - bounds.getSouth());
    const spanLng = Math.abs(bounds.getEast() - bounds.getWest());
    const singlePin = currentPins[0];
    if (
      singlePin &&
      (currentPins.length === 1 || (spanLat < 1e-5 && spanLng < 1e-5))
    ) {
      map.setView(
        [singlePin.latitude, singlePin.longitude],
        Math.min(13, MAP_MAX_ZOOM),
        { animate: false },
      );
    } else {
      map.fitBounds(bounds, {
        paddingTopLeft: constraints?.padding.topLeft ?? [20, 42],
        paddingBottomRight: constraints?.padding.bottomRight ?? [20, 18],
        maxZoom: 15,
        animate: false,
      });
    }
    syncZoomState();
  }, [applyListConstraints, syncZoomState]);

  const handleExpandScope = useCallback(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map) return;

    const constraints = applyListConstraints(pinsRef.current);
    const indonesiaBounds = toLeafletBounds(L, INDONESIA_MAP_BOUNDS);
    map.fitBounds(indonesiaBounds, {
      padding: [6, 6],
      animate: false,
    });
    if (constraints && map.getZoom() > constraints.minZoom) {
      map.setView(indonesiaBounds.getCenter(), constraints.minZoom, {
        animate: false,
      });
    }
    syncZoomState();
  }, [applyListConstraints, syncZoomState]);

  useEffect(() => {
    if (!isFullView) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsFullView(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFullView]);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    const raf = window.requestAnimationFrame(() => {
      map.invalidateSize({ animate: false });
      handleFitAll();
    });
    const timer = window.setTimeout(() => {
      map.invalidateSize({ animate: false });
      handleFitAll();
    }, 90);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [isFullView, mapReady, handleFitAll]);

  function handleZoomIn() {
    mapRef.current?.zoomIn(MAP_ZOOM_DELTA);
  }

  function handleZoomOut() {
    mapRef.current?.zoomOut(MAP_ZOOM_DELTA);
  }

  const canZoomIn = mapReady && zoomState.zoom < zoomState.maxZoom - 0.05;
  const canZoomOut = mapReady && zoomState.zoom > zoomState.minZoom + 0.05;

  const inMapControls = (
    <MapControlsOverlay
      mapReady={mapReady}
      isFullView={isFullView}
      onToggleFullView={() => setIsFullView((prev) => !prev)}
      onZoomIn={handleZoomIn}
      onZoomOut={handleZoomOut}
      canZoomIn={canZoomIn}
      canZoomOut={canZoomOut}
      onFit={handleFitAll}
      onExpandScope={handleExpandScope}
      tileMode={tileMode}
      onChangeTileMode={setTileMode}
      testIdPrefix="map"
      fitTestId="fit-all-pins"
      fitTitle="Fit titik data"
      expandScopeTitle="Perluas tampilan peta (Indonesia)"
    />
  );

  const legendContent = showLegend ? (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 ${
        fullBleed
          ? 'border-b border-[var(--warna-border)] bg-[var(--warna-permukaan)] px-4 py-2.5 sm:px-6'
          : ''
      }`}
    >
      <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--warna-teks-sekunder)]">
        {(legendMode === 'all' || legendMode === 'klien') && (
          <>
            {KLIEN_KATEGORI_LIST.map((item) => (
              <span key={item.value} className="inline-flex items-center gap-1.5">
                <MapPin className={`h-3.5 w-3.5 ${item.textClass}`} aria-hidden="true" />
                <span>
                  {item.label} (
                  <strong className="tabular-nums text-[var(--warna-teks-utama)]">
                    {counts[item.value]}
                  </strong>
                  )
                </span>
              </span>
            ))}
          </>
        )}
        {(legendMode === 'all' || legendMode === 'mitra') && (
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-[#0EA5E9]" aria-hidden="true" />
            <span>
              Mitra / Principal (<strong className="tabular-nums text-[var(--warna-teks-utama)]">{counts.mitra}</strong>)
            </span>
          </span>
        )}
      </div>

      {canWrite && showPickButton && (
        <Button
          type="button"
          size="sm"
          variant={pickCoordinateMode ? 'primary' : 'outline'}
          onClick={onTogglePickMode}
          data-testid="toggle-pick-coordinate"
        >
          <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            {pickCoordinateMode
              ? 'Mode Pilih Koordinat Aktif'
              : 'Pilih Titik di Peta'}
          </span>
        </Button>
      )}
    </div>
  ) : null;

  return (
    <div className={fullBleed ? 'space-y-0' : 'space-y-3'}>
      {fullBleed && (
        <>
          <div
            data-map-root="true"
            data-full-view={isFullView ? 'true' : 'false'}
            className={`${
              isFullView
                ? 'fixed inset-0 z-[1100] !m-0 h-dvh w-screen overflow-hidden bg-[var(--warna-permukaan-sekunder)]'
                : `relative isolate z-0 overflow-hidden border-b border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] ${heightClassName} w-full`
            } ${pickCoordinateMode ? 'cursor-crosshair' : ''}`}
          >
            {!mapReady && (
              <BrandLazyLoader
                mode="overlay"
                size="md"
                label="Memuat peta lokasi..."
                className="pointer-events-none z-10 bg-[var(--warna-permukaan-sekunder)]"
              />
            )}
            <div
              ref={containerRef}
              data-testid="geomarketing-map-canvas"
              data-zoom={zoomState.zoom.toFixed(2)}
              data-min-zoom={zoomState.minZoom.toFixed(2)}
              aria-label="Peta sebaran titik koordinat"
              className="absolute inset-0 h-full w-full touch-none"
            />
            {inMapControls}
          </div>
          {legendContent}
        </>
      )}

      {!fullBleed && legendContent}

      {pickCoordinateMode && (
        <div
          role="status"
          className="rounded-md border border-[var(--warna-aksen-emas)]/40 bg-[var(--warna-aksen-emas-bg)]/15 px-3.5 py-2 text-xs text-[var(--warna-teks-utama)]"
        >
          Klik area mana saja pada peta di bawah untuk menyalin koordinat Latitude dan Longitude ke formulir titik baru.
        </div>
      )}

      {!fullBleed && (
        <div
          data-map-root="true"
          data-full-view={isFullView ? 'true' : 'false'}
          className={`${
            isFullView
              ? 'fixed inset-0 z-[1100] !m-0 h-dvh w-screen overflow-hidden bg-[var(--warna-permukaan-sekunder)]'
              : `relative isolate z-0 overflow-hidden rounded-lg border border-[var(--warna-border)] bg-[var(--warna-permukaan-sekunder)] ${heightClassName} w-full`
          } ${pickCoordinateMode ? 'cursor-crosshair' : ''}`}
        >
          {!mapReady && (
            <BrandLazyLoader
              mode="overlay"
              size="md"
              label="Memuat peta koordinat..."
              className="pointer-events-none z-10 bg-[var(--warna-permukaan-sekunder)]"
            />
          )}
          <div
            ref={containerRef}
            data-testid="geomarketing-map-canvas"
            data-zoom={zoomState.zoom.toFixed(2)}
            data-min-zoom={zoomState.minZoom.toFixed(2)}
            aria-label="Peta sebaran titik koordinat GeoMarketing"
            className="absolute inset-0 h-full w-full touch-none"
          />
          {inMapControls}
        </div>
      )}
    </div>
  );
}
