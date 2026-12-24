import { useEffect, useRef } from "react";
import maplibregl, { type GeoJSONSource, type StyleSpecification } from "maplibre-gl";
import type { FeatureCollection, Point, Polygon } from "geojson";
import { LICENSE_URL, REPO_URL, TILE_ASSET_BASE, formatMoneyRange } from "../constants";
import type { DistrictGeo, FenceContact, HiddenLocation, MapLabel, SavedViewport } from "../types";
import { lngLatToUnits, TILES, tilePath, toMapZoom, unitsBoundsToLngLat, unitsToLngLat } from "./coords";
import { registerAllSprites } from "./sprites";

export interface VisiblePinEntry {
  item: HiddenLocation;
  lockedByChapter: boolean;
  collected: boolean;
  starred: boolean;
}

export interface LeonidaMapHandle {
  flyToUnits: (x: number, y: number, zoomLeaflet?: number) => void;
  fitAll: () => void;
  getCenterUnits: () => { x: number; y: number };
}

interface LeonidaMapProps {
  entries: VisiblePinEntry[];
  fences: FenceContact[];
  districts: DistrictGeo[];
  labels: MapLabel[];
  styleMode: "night" | "day";
  showFences: boolean;
  showDistricts: boolean;
  selectedId: string | null;
  pickMode: boolean;
  pickedCoords: { x: number; y: number } | null;
  initialViewport: SavedViewport | null;
  desktopLeftPadding: number;
  onSelectLocation: (id: string) => void;
  onSelectFence: (id: string) => void;
  onClearSelection: () => void;
  onPickCoords: (coords: { x: number; y: number }) => void;
  onViewportChange: (vp: SavedViewport) => void;
  onMapReady: (handle: LeonidaMapHandle) => void;
}

function buildBadgeLabel(item: HiddenLocation): string {
  if (item.totalMax > 0) {
    return formatMoneyRange(item.totalMin, item.totalMax);
  }
  if (item.clues?.safeCodes?.length) {
    return `#${item.clues.safeCodes[0]}`;
  }
  if (item.weapons.length > 0) {
    const short = item.weapons[0].name.length > 15 ? item.weapons[0].name.slice(0, 14) + "…" : item.weapons[0].name;
    return short;
  }
  return item.nameEn.length > 14 ? item.nameEn.slice(0, 13) + "…" : item.nameEn;
}

function entriesToGeoJSON(entries: VisiblePinEntry[]): FeatureCollection<Point> {
  return {
    type: "FeatureCollection",
    features: entries.map(({ item, lockedByChapter, collected, starred }) => {
      const ll = unitsToLngLat(item.x, item.y);
      return {
        type: "Feature",
        geometry: { type: "Point", coordinates: [ll.lng, ll.lat] },
        properties: {
          id: item.id,
          category: item.category,
          icon: `pin:${item.category}:${item.combat}:${collected ? 1 : 0}:${lockedByChapter ? 1 : 0}:${starred ? 1 : 0}`,
          label: buildBadgeLabel(item),
          name: item.name,
          collected: collected ? 1 : 0,
          locked: lockedByChapter ? 1 : 0,
          priority: collected ? 0 : lockedByChapter ? 1 : item.totalMax >= 15000 ? 4 : item.category === "weapon" ? 3 : 2,
        },
      };
    }),
  };
}

function fencesToGeoJSON(fences: FenceContact[], show: boolean): FeatureCollection<Point> {
  return {
    type: "FeatureCollection",
    features: show
      ? fences.map((f) => {
          const ll = unitsToLngLat(f.x, f.y);
          return {
            type: "Feature",
            geometry: { type: "Point", coordinates: [ll.lng, ll.lat] },
            properties: {
              id: f.id,
              icon: `fence:${f.fenceKind}`,
              label: f.nameEn,
            },
          };
        })
      : [],
  };
}

function districtsToGeoJSON(districts: DistrictGeo[]): FeatureCollection<Polygon> {
  return {
    type: "FeatureCollection",
    features: districts.map((d) => ({
      type: "Feature",
      geometry: {
        type: "Polygon",
        coordinates: d.rings.map((ring) =>
          ring.map(([x, y]) => {
            const ll = unitsToLngLat(x, y);
            return [ll.lng, ll.lat];
          }),
        ),
      },
      properties: { name: d.name, nameZh: d.nameZh },
    })),
  };
}

function labelsToGeoJSON(labels: MapLabel[]): FeatureCollection<Point> {
  return {
    type: "FeatureCollection",
    features: labels.map((l) => {
      const ll = unitsToLngLat(l.x, l.y);
      return {
        type: "Feature",
        geometry: { type: "Point", coordinates: [ll.lng, ll.lat] },
        properties: { name: l.nameZh.replace(/（.*）/, ""), nameEn: l.name },
      };
    }),
  };
}

export function LeonidaMap({
  entries,
  fences,
  districts,
  labels,
  styleMode,
  showFences,
  showDistricts,
  selectedId,
  pickMode,
  pickedCoords,
  initialViewport,
  desktopLeftPadding,
  onSelectLocation,
  onSelectFence,
  onClearSelection,
  onPickCoords,
  onViewportChange,
  onMapReady,
}: LeonidaMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const loadedRef = useRef(false);
  const pickMarkerRef = useRef<maplibregl.Marker | null>(null);
  const styleModeRef = useRef(styleMode);
  const pickModeRef = useRef(pickMode);
  const latestRef = useRef({ entries, fences, districts, labels, showFences, showDistricts, selectedId });
  const callbacksRef = useRef({ onSelectLocation, onSelectFence, onClearSelection, onPickCoords, onViewportChange });

  callbacksRef.current = { onSelectLocation, onSelectFence, onClearSelection, onPickCoords, onViewportChange };
  pickModeRef.current = pickMode;
  latestRef.current = { entries, fences, districts, labels, showFences, showDistricts, selectedId };

  const syncSelectedSource = (map: maplibregl.Map) => {
    const { selectedId: selId, entries: curEntries, fences: curFences } = latestRef.current;
    let pt: { x: number; y: number } | null = null;
    if (selId) {
      const loc = curEntries.find((e) => e.item.id === selId)?.item;
      if (loc) pt = { x: loc.x, y: loc.y };
      else {
        const fen = curFences.find((f) => f.id === selId);
        if (fen) pt = { x: fen.x, y: fen.y };
      }
    }
    const fc: FeatureCollection<Point> = {
      type: "FeatureCollection",
      features: pt
        ? [
            {
              type: "Feature",
              geometry: {
                type: "Point",
                coordinates: [unitsToLngLat(pt.x, pt.y).lng, unitsToLngLat(pt.x, pt.y).lat],
              },
              properties: {},
            },
          ]
        : [],
    };
    (map.getSource("selected") as GeoJSONSource | undefined)?.setData(fc);
  };

  const syncAllSources = (map: maplibregl.Map) => {
    const { entries: curEntries, fences: curFences, districts: curDistricts, labels: curLabels, showFences: sf, showDistricts: sd } = latestRef.current;
    (map.getSource("pins") as GeoJSONSource | undefined)?.setData(entriesToGeoJSON(curEntries));
    (map.getSource("fences") as GeoJSONSource | undefined)?.setData(fencesToGeoJSON(curFences, sf));
    (map.getSource("districts") as GeoJSONSource | undefined)?.setData(districtsToGeoJSON(curDistricts));
    (map.getSource("districtLabels") as GeoJSONSource | undefined)?.setData(labelsToGeoJSON(curLabels));
    const vis = sd ? "visible" : "none";
    for (const id of ["district-fill", "district-line", "district-names"]) {
      if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", vis);
    }
    syncSelectedSource(map);
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const sw = unitsToLngLat(TILES.minX, TILES.maxY);
    const ne = unitsToLngLat(TILES.maxX, TILES.minY);
    const initialBounds = unitsBoundsToLngLat(
      [
        [240, 225],
        [585, 755],
      ],
      0.04,
    );

    const tileTemplate = `${location.origin}/__gtatile/${styleMode}/{z}/{x}/{y}`;
    const attribution = `底图：<a href="${REPO_URL}" target="_blank" rel="noopener noreferrer">Open GTA 6 Map</a> (<a href="${LICENSE_URL}" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>)`;

    const style: StyleSpecification = {
      version: 8,
      glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
      sources: {
        base: {
          type: "raster",
          tiles: [tileTemplate],
          tileSize: 512,
          minzoom: 3,
          maxzoom: 10,
          bounds: [sw.lng, sw.lat, ne.lng, ne.lat],
          attribution,
        },
        districts: { type: "geojson", data: districtsToGeoJSON(districts) },
        districtLabels: { type: "geojson", data: labelsToGeoJSON(labels) },
        pins: {
          type: "geojson",
          data: entriesToGeoJSON(entries),
          cluster: true,
          clusterMaxZoom: Math.floor(toMapZoom(1.4) - 1),
          clusterRadius: 42,
        },
        fences: {
          type: "geojson",
          data: fencesToGeoJSON(fences, showFences),
        },
        selected: {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
        },
      },
      layers: [
        {
          id: "bg",
          type: "background",
          paint: { "background-color": styleMode === "night" ? "#0b1a2e" : "#0c4c77" },
        },
        { id: "base-tiles", type: "raster", source: "base" },
        {
          id: "district-fill",
          type: "fill",
          source: "districts",
          layout: { visibility: showDistricts ? "visible" : "none" },
          paint: {
            "fill-color": styleMode === "night" ? "#f5efe6" : "#0f172a",
            "fill-opacity": 0.03,
          },
        },
        {
          id: "district-line",
          type: "line",
          source: "districts",
          layout: { visibility: showDistricts ? "visible" : "none" },
          paint: {
            "line-color": styleMode === "night" ? "rgba(245,239,230,0.28)" : "rgba(15,23,42,0.28)",
            "line-width": 1.2,
            "line-dasharray": [3, 3],
          },
        },
        {
          id: "district-names",
          type: "symbol",
          source: "districtLabels",
          layout: {
            visibility: showDistricts ? "visible" : "none",
            "text-field": ["get", "nameEn"],
            "text-size": ["interpolate", ["linear"], ["zoom"], 3.5, 10, 6.5, 14],
            "text-font": ["Noto Sans Bold"],
            "text-allow-overlap": false,
            "text-padding": 6,
          },
          paint: {
            "text-color": styleMode === "night" ? "rgba(245,239,230,0.68)" : "rgba(15,23,42,0.75)",
            "text-halo-color": styleMode === "night" ? "rgba(8,18,32,0.85)" : "rgba(255,255,255,0.8)",
            "text-halo-width": 1.4,
          },
        },
        {
          id: "selected-pulse",
          type: "circle",
          source: "selected",
          paint: {
            "circle-radius": 22,
            "circle-color": "rgba(255,209,102,0.18)",
            "circle-stroke-color": "#ffd166",
            "circle-stroke-width": 2.6,
          },
        },
        {
          id: "fence-pins",
          type: "symbol",
          source: "fences",
          layout: {
            "icon-image": ["get", "icon"],
            "icon-size": ["interpolate", ["linear"], ["zoom"], 4, 0.72, 7, 1],
            "icon-allow-overlap": true,
            "text-font": ["Noto Sans Bold"],
            "text-field": ["step", ["zoom"], "", toMapZoom(1.4), ["get", "label"]],
            "text-offset": [0, 1.4],
            "text-anchor": "top",
            "text-size": 10.5,
          },
          paint: {
            "text-color": "#e2e8f0",
            "text-halo-color": "rgba(8,18,32,0.92)",
            "text-halo-width": 1.6,
          },
        },
        {
          id: "clusters",
          type: "circle",
          source: "pins",
          filter: ["has", "point_count"],
          paint: {
            "circle-color": [
              "step",
              ["get", "point_count"],
              "rgba(15, 29, 48, 0.92)",
              10,
              "rgba(30, 27, 75, 0.92)",
              25,
              "rgba(124, 45, 18, 0.94)",
            ],
            "circle-radius": ["step", ["get", "point_count"], 16, 10, 20, 25, 24],
            "circle-stroke-width": 2,
            "circle-stroke-color": ["step", ["get", "point_count"], "#22d3ee", 10, "#f59e0b", 25, "#ff6b4a"],
          },
        },
        {
          id: "cluster-count",
          type: "symbol",
          source: "pins",
          filter: ["has", "point_count"],
          layout: {
            "text-field": ["get", "point_count_abbreviated"],
            "text-size": 12.5,
            "text-font": ["Noto Sans Bold"],
          },
          paint: { "text-color": "#f8fafc" },
        },
        {
          id: "unclustered-pins",
          type: "symbol",
          source: "pins",
          filter: ["!", ["has", "point_count"]],
          layout: {
            "icon-image": ["get", "icon"],
            "icon-size": ["interpolate", ["linear"], ["zoom"], 4, 0.72, 7.5, 1.02],
            "icon-allow-overlap": true,
            "icon-ignore-placement": true,
            "symbol-sort-key": ["-", ["get", "priority"]],
            "text-field": ["step", ["zoom"], "", toMapZoom(1.7), ["get", "label"]],
            "text-offset": [0, 1.38],
            "text-anchor": "top",
            "text-size": 10.5,
            "text-font": ["Noto Sans Bold"],
            "text-optional": true,
          },
          paint: {
            "text-color": ["case", ["==", ["get", "collected"], 1], "rgba(148,163,184,0.8)", "#fef3c7"],
            "text-halo-color": "rgba(7,17,31,0.92)",
            "text-halo-width": 1.6,
          },
        },
      ],
    };

    const maxSw = unitsToLngLat(TILES.minX - 60, TILES.maxY + 60);
    const maxNe = unitsToLngLat(TILES.maxX + 60, TILES.minY - 60);

    const initLL = initialViewport ? unitsToLngLat(initialViewport.x, initialViewport.y) : null;
    const map = new maplibregl.Map({
      container: el,
      style,
      ...(initLL && initialViewport
        ? { center: [initLL.lng, initLL.lat], zoom: initialViewport.zoom }
        : {
            bounds: initialBounds,
            fitBoundsOptions: {
              padding: {
                left: desktopLeftPadding,
                right: 24,
                top: 48,
                bottom: 48,
              },
            },
          }),
      maxBounds: [
        [maxSw.lng, maxSw.lat],
        [maxNe.lng, maxNe.lat],
      ],
      minZoom: toMapZoom(-1),
      maxZoom: toMapZoom(6.2),
      renderWorldCopies: false,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      maxPitch: 0,
      attributionControl: false,
      transformRequest: (url) => {
        const m = /\/__gtatile\/(\w+)\/(\d+)\/(\d+)\/(\d+)$/.exec(url);
        if (!m) return { url };
        return { url: new URL(tilePath(m[1], +m[2], +m[3], +m[4]), TILE_ASSET_BASE).href };
      },
    });

    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");

    map.on("load", () => {
      registerAllSprites(map);
      loadedRef.current = true;
      // Crucial: flush any data that finished fetching before MapLibre emitted "load"
      syncAllSources(map);
      const handle: LeonidaMapHandle = {
        flyToUnits: (x, y, zoomLeaflet = 2.6) => {
          const ll = unitsToLngLat(x, y);
          const isDesktop = window.innerWidth >= 960;
          map.flyTo({
            center: [ll.lng, ll.lat],
            zoom: Math.max(map.getZoom(), toMapZoom(zoomLeaflet)),
            padding: isDesktop ? { left: 320, right: 320, top: 40, bottom: 40 } : { left: 16, right: 16, top: 72, bottom: 260 },
            duration: 550,
            essential: true,
          });
        },
        fitAll: () => {
          const isDesktop = window.innerWidth >= 960;
          map.fitBounds(initialBounds, {
            padding: isDesktop ? { left: 360, right: 40, top: 56, bottom: 40 } : { left: 20, right: 20, top: 72, bottom: 72 },
            duration: 500,
          });
        },
        getCenterUnits: () => {
          const c = map.getCenter();
          return lngLatToUnits({ lng: c.lng, lat: c.lat });
        },
      };
      onMapReady(handle);
    });

    map.on("moveend", () => {
      const c = map.getCenter();
      const u = lngLatToUnits({ lng: c.lng, lat: c.lat });
      callbacksRef.current.onViewportChange({
        x: Number(u.x.toFixed(1)),
        y: Number(u.y.toFixed(1)),
        zoom: Number(map.getZoom().toFixed(2)),
      });
    });

    // Click handlers
    map.on("click", "clusters", async (e) => {
      if (pickModeRef.current) return;
      const feature = e.features?.[0];
      if (!feature) return;
      const clusterId = feature.properties?.cluster_id as number;
      const src = map.getSource("pins") as GeoJSONSource;
      try {
        const zoom = await src.getClusterExpansionZoom(clusterId);
        const coords = (feature.geometry as Point).coordinates as [number, number];
        map.easeTo({ center: coords, zoom: zoom + 0.35, duration: 360 });
      } catch {
        // ignore expansion error
      }
    });

    map.on("click", "unclustered-pins", (e) => {
      if (pickModeRef.current) return;
      const id = e.features?.[0]?.properties?.id as string | undefined;
      if (id) callbacksRef.current.onSelectLocation(id);
    });

    map.on("click", "fence-pins", (e) => {
      if (pickModeRef.current) return;
      const id = e.features?.[0]?.properties?.id as string | undefined;
      if (id) callbacksRef.current.onSelectFence(id);
    });

    map.on("click", (e) => {
      if (pickModeRef.current) {
        const u = lngLatToUnits({ lng: e.lngLat.lng, lat: e.lngLat.lat });
        callbacksRef.current.onPickCoords({
          x: Number(u.x.toFixed(2)),
          y: Number(u.y.toFixed(2)),
        });
        return;
      }
      const hits = map.queryRenderedFeatures(e.point, { layers: ["unclustered-pins", "clusters", "fence-pins"] });
      if (!hits.length) callbacksRef.current.onClearSelection();
    });

    // Pointer cursor feedback on desktop
    for (const layer of ["clusters", "unclustered-pins", "fence-pins"]) {
      map.on("mouseenter", layer, () => {
        if (!pickModeRef.current) map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", layer, () => {
        map.getCanvas().style.cursor = pickModeRef.current ? "crosshair" : "";
      });
    }

    mapRef.current = map;
    return () => {
      loadedRef.current = false;
      pickMarkerRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
    // Intentionally mount MapLibre instance once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update cursor when pickMode toggles
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.getCanvas().style.cursor = pickMode ? "crosshair" : "";
  }, [pickMode]);

  // Sync pin data
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;
    (map.getSource("pins") as GeoJSONSource | undefined)?.setData(entriesToGeoJSON(entries));
  }, [entries]);

  // Sync fences layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;
    (map.getSource("fences") as GeoJSONSource | undefined)?.setData(fencesToGeoJSON(fences, showFences));
  }, [fences, showFences]);

  // Sync districts visibility & static data
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;
    (map.getSource("districts") as GeoJSONSource | undefined)?.setData(districtsToGeoJSON(districts));
    (map.getSource("districtLabels") as GeoJSONSource | undefined)?.setData(labelsToGeoJSON(labels));
    const vis = showDistricts ? "visible" : "none";
    for (const id of ["district-fill", "district-line", "district-names"]) {
      if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", vis);
    }
  }, [districts, labels, showDistricts]);

  // Highlight selected location/fence ring
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;
    let pt: { x: number; y: number } | null = null;
    if (selectedId) {
      const loc = entries.find((e) => e.item.id === selectedId)?.item;
      if (loc) pt = { x: loc.x, y: loc.y };
      else {
        const fen = fences.find((f) => f.id === selectedId);
        if (fen) pt = { x: fen.x, y: fen.y };
      }
    }
    const fc: FeatureCollection<Point> = {
      type: "FeatureCollection",
      features: pt
        ? [
            {
              type: "Feature",
              geometry: {
                type: "Point",
                coordinates: [unitsToLngLat(pt.x, pt.y).lng, unitsToLngLat(pt.x, pt.y).lat],
              },
              properties: {},
            },
          ]
        : [],
    };
    (map.getSource("selected") as GeoJSONSource | undefined)?.setData(fc);
  }, [selectedId, entries, fences]);

  // Switch night / day base tiles without remounting
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loadedRef.current || styleModeRef.current === styleMode) return;
    styleModeRef.current = styleMode;
    const baseSrc = map.getSource("base") as maplibregl.RasterTileSource | undefined;
    baseSrc?.setTiles([`${location.origin}/__gtatile/${styleMode}/{z}/{x}/{y}`]);
    map.setPaintProperty("bg", "background-color", styleMode === "night" ? "#0b1a2e" : "#0c4c77");
    map.setPaintProperty("district-fill", "fill-color", styleMode === "night" ? "#f5efe6" : "#0f172a");
    map.setPaintProperty(
      "district-line",
      "line-color",
      styleMode === "night" ? "rgba(245,239,230,0.28)" : "rgba(15,23,42,0.28)",
    );
    map.setPaintProperty(
      "district-names",
      "text-color",
      styleMode === "night" ? "rgba(245,239,230,0.68)" : "rgba(15,23,42,0.75)",
    );
    map.setPaintProperty(
      "district-names",
      "text-halo-color",
      styleMode === "night" ? "rgba(8,18,32,0.85)" : "rgba(255,255,255,0.8)",
    );
  }, [styleMode]);

  // Show crosshair preview marker for custom pin placement
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!pickedCoords) {
      pickMarkerRef.current?.remove();
      pickMarkerRef.current = null;
      return;
    }
    const ll = unitsToLngLat(pickedCoords.x, pickedCoords.y);
    if (!pickMarkerRef.current) {
      const el = document.createElement("div");
      el.className = "w-6 h-6 rounded-full border-2 border-amber-300 bg-amber-400/30 shadow-[0_0_16px_rgba(251,191,36,0.9)] flex items-center justify-center";
      el.innerHTML = `<div class="w-1.5 h-1.5 rounded-full bg-white"></div>`;
      pickMarkerRef.current = new maplibregl.Marker({ element: el }).setLngLat([ll.lng, ll.lat]).addTo(map);
    } else {
      pickMarkerRef.current.setLngLat([ll.lng, ll.lat]);
    }
  }, [pickedCoords]);

  return <div ref={containerRef} className="w-full h-full relative" />;
}
