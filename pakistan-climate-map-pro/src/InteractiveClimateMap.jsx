import React, { useEffect, useMemo, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import DeckGL from "@deck.gl/react";
import { ScatterplotLayer, GeoJsonLayer, ArcLayer } from "@deck.gl/layers";

/**
 * Interactive Climate Map (MLV)
 * - React + Mapbox GL (basemap)
 * - deck.gl layers (pins + overlays + corridors)
 *
 * How to run (Vite):
 * 1) npm i react react-dom mapbox-gl @deck.gl/react @deck.gl/layers
 * 2) Set MAPBOX_TOKEN in your env (Vite): VITE_MAPBOX_TOKEN=...
 * 3) mapboxgl.accessToken = import.meta.env.VITE_MAPBOX_TOKEN
 */

// --- Styling ---------------------------------------------------------------
const ui = {
  font: "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial",
  bg: "#0B1020",
  panel: "rgba(15, 23, 42, 0.82)",
  panelBorder: "rgba(148, 163, 184, 0.14)",
  text: "rgba(255,255,255,0.92)",
  subtext: "rgba(255,255,255,0.66)",
  accent: "#34D399",
  accent2: "#60A5FA",
  warm: "#FBBF24",
  danger: "#FB7185",
};

// --- Helpers ---------------------------------------------------------------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const ERA = [
  { id: "signals", label: "Baseline", range: [2025, 2028], caption: "Signals + pilots in major cities." },
  { id: "scale", label: "Growth", range: [2029, 2033], caption: "Scaling + replication across secondary cities." },
  { id: "industry", label: "Shift", range: [2034, 2037], caption: "Industrial decarbonization clusters take over." },
  { id: "mature", label: "2040", range: [2038, 2040], caption: "System maturity: solutions connect into systems." },
];

function getEra(year) {
  return ERA.find((e) => year >= e.range[0] && year <= e.range[1]) ?? ERA[0];
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// Turn a year into an alpha/intensity inside [start, end]
function yearIntensity(year, start, end) {
  if (year < start) return 0;
  if (year > end) return 1;
  return smoothstep(start, end, year);
}
// --- Pakistan boundary (simplified GeoJSON) --------------------------------
// This is a simplified outline for demo purposes (not for GIS-grade use).
// Replace with an official boundary GeoJSON later if needed.
const PAKISTAN_GEOJSON = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: { name: "Pakistan" },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [61.0, 25.0],
            [61.5, 25.1],
            [62.1, 25.3],
            [62.6, 25.6],
            [63.2, 26.0],
            [63.8, 26.4],
            [64.5, 26.8],
            [65.2, 27.1],
            [66.0, 27.4],
            [66.8, 27.6],
            [67.6, 27.9],
            [68.3, 28.2],
            [69.0, 28.6],
            [69.7, 29.1],
            [70.3, 29.7],
            [70.9, 30.3],
            [71.4, 30.9],
            [71.9, 31.5],
            [72.4, 32.0],
            [73.0, 32.5],
            [73.6, 33.0],
            [74.2, 33.4],
            [74.9, 33.8],
            [75.5, 34.3],
            [75.9, 34.7],
            [75.7, 35.1],
            [75.1, 35.3],
            [74.4, 35.2],
            [73.6, 35.0],
            [72.9, 34.8],
            [72.2, 34.5],
            [71.6, 34.3],
            [71.0, 34.0],
            [70.4, 33.6],
            [69.8, 33.2],
            [69.2, 32.8],
            [68.6, 32.3],
            [68.0, 31.7],
            [67.5, 31.1],
            [67.0, 30.5],
            [66.5, 29.8],
            [66.0, 29.2],
            [65.4, 28.6],
            [64.7, 28.1],
            [64.0, 27.6],
            [63.3, 27.1],
            [62.6, 26.6],
            [61.9, 26.1],
            [61.3, 25.6],
            [61.0, 25.0]
          ]
        ]
      }
    }
  ]
};


// --- Example data -----------------------------------------------------------
// Dataset 1: Ventures (pins) with milestones
const VENTURES = [
  {
    id: "cv-loop",
    name: "Concept Loop",
    category: "circularity",
    impactTags: ["waste", "jobs"],
    milestones: [
      {
        year: 2025,
        stage: "Pilot",
        scale_score: 0.2,
        locations: [
          { city: "Lahore", province: "Punjab", lat: 31.5204, lng: 74.3587 },
          { city: "Karachi", province: "Sindh", lat: 24.8607, lng: 67.0011 },
        ],
        impactIndex: { co2: 10, jobs: 15, waste: 30, water: 5 },
      },
      {
        year: 2030,
        stage: "Scaling",
        scale_score: 0.55,
        locations: [
          { city: "Lahore", province: "Punjab", lat: 31.5204, lng: 74.3587 },
          { city: "Karachi", province: "Sindh", lat: 24.8607, lng: 67.0011 },
          { city: "Islamabad", province: "ICT", lat: 33.6844, lng: 73.0479 },
          { city: "Faisalabad", province: "Punjab", lat: 31.418, lng: 73.079 },
        ],
        impactIndex: { co2: 35, jobs: 55, waste: 60, water: 15 },
      },
      {
        year: 2037,
        stage: "Mature",
        scale_score: 0.9,
        locations: [
          { city: "Lahore", province: "Punjab", lat: 31.5204, lng: 74.3587 },
          { city: "Karachi", province: "Sindh", lat: 24.8607, lng: 67.0011 },
          { city: "Islamabad", province: "ICT", lat: 33.6844, lng: 73.0479 },
          { city: "Peshawar", province: "KP", lat: 34.0151, lng: 71.5249 },
          { city: "Quetta", province: "Balochistan", lat: 30.1798, lng: 66.975 },
          { city: "Multan", province: "Punjab", lat: 30.1575, lng: 71.5249 },
          { city: "Sialkot", province: "Punjab", lat: 32.4945, lng: 74.5229 },
          { city: "Hyderabad", province: "Sindh", lat: 25.396, lng: 68.3578 },
        ],
        impactIndex: { co2: 80, jobs: 120, waste: 90, water: 25 },
      },
    ],
  },
  {
    id: "ev-fleet",
    name: "EV Fleet Pilots",
    category: "ev",
    impactTags: ["emissions", "jobs"],
    milestones: [
      {
        year: 2025,
        stage: "Pilot",
        scale_score: 0.25,
        locations: [
          { city: "Karachi", province: "Sindh", lat: 24.8607, lng: 67.0011 },
          { city: "Lahore", province: "Punjab", lat: 31.5204, lng: 74.3587 },
        ],
        impactIndex: { co2: 12, jobs: 10, waste: 0, water: 0 },
      },
      {
        year: 2031,
        stage: "Scaling",
        scale_score: 0.6,
        locations: [
          { city: "Karachi", province: "Sindh", lat: 24.8607, lng: 67.0011 },
          { city: "Lahore", province: "Punjab", lat: 31.5204, lng: 74.3587 },
          { city: "Islamabad", province: "ICT", lat: 33.6844, lng: 73.0479 },
          { city: "Rawalpindi", province: "Punjab", lat: 33.5651, lng: 73.0169 },
          { city: "Gujranwala", province: "Punjab", lat: 32.1877, lng: 74.1945 },
        ],
        impactIndex: { co2: 45, jobs: 45, waste: 0, water: 0 },
      },
      {
        year: 2038,
        stage: "Mature",
        scale_score: 0.95,
        locations: [
          { city: "Karachi", province: "Sindh", lat: 24.8607, lng: 67.0011 },
          { city: "Lahore", province: "Punjab", lat: 31.5204, lng: 74.3587 },
          { city: "Islamabad", province: "ICT", lat: 33.6844, lng: 73.0479 },
          { city: "Peshawar", province: "KP", lat: 34.0151, lng: 71.5249 },
          { city: "Quetta", province: "Balochistan", lat: 30.1798, lng: 66.975 },
          { city: "Multan", province: "Punjab", lat: 30.1575, lng: 71.5249 },
          { city: "Sukkur", province: "Sindh", lat: 27.7052, lng: 68.8574 },
          { city: "Gwadar", province: "Balochistan", lat: 25.1264, lng: 62.3225 },
        ],
        impactIndex: { co2: 92, jobs: 120, waste: 0, water: 0 },
      },
    ],
  },
  {
    id: "clean-cook",
    name: "Clean Cooking Pilots",
    category: "clean_cooking",
    impactTags: ["health", "emissions"],
    milestones: [
      {
        year: 2025,
        stage: "Pilot",
        scale_score: 0.18,
        locations: [
          { city: "Lahore", province: "Punjab", lat: 31.5204, lng: 74.3587 },
          { city: "Multan", province: "Punjab", lat: 30.1575, lng: 71.5249 },
        ],
        impactIndex: { co2: 8, jobs: 8, waste: 0, water: 0 },
      },
      {
        year: 2030,
        stage: "Scaling",
        scale_score: 0.5,
        locations: [
          { city: "Multan", province: "Punjab", lat: 30.1575, lng: 71.5249 },
          { city: "Bahawalpur", province: "Punjab", lat: 29.3956, lng: 71.6836 },
          { city: "Sukkur", province: "Sindh", lat: 27.7052, lng: 68.8574 },
          { city: "Hyderabad", province: "Sindh", lat: 25.396, lng: 68.3578 },
        ],
        impactIndex: { co2: 30, jobs: 25, waste: 0, water: 0 },
      },
      {
        year: 2036,
        stage: "Mature",
        scale_score: 0.85,
        locations: [
          { city: "Multan", province: "Punjab", lat: 30.1575, lng: 71.5249 },
          { city: "Bahawalpur", province: "Punjab", lat: 29.3956, lng: 71.6836 },
          { city: "DG Khan", province: "Punjab", lat: 30.0452, lng: 70.6403 },
          { city: "Sukkur", province: "Sindh", lat: 27.7052, lng: 68.8574 },
          { city: "Larkana", province: "Sindh", lat: 27.559, lng: 68.212 },
          { city: "Peshawar", province: "KP", lat: 34.0151, lng: 71.5249 },
          { city: "Mardan", province: "KP", lat: 34.198, lng: 72.04 },
        ],
        impactIndex: { co2: 70, jobs: 65, waste: 0, water: 0 },
      },
    ],
  },
  {
    id: "agri-resilience",
    name: "Precision Agri-Tech",
    category: "agri_tech",
    impactTags: ["productivity", "water"],
    milestones: [
      {
        year: 2029,
        stage: "Pilot",
        scale_score: 0.25,
        locations: [
          { city: "Faisalabad", province: "Punjab", lat: 31.418, lng: 73.079 },
          { city: "Sahiwal", province: "Punjab", lat: 30.6612, lng: 73.1086 },
        ],
        impactIndex: { co2: 0, jobs: 12, waste: 0, water: 25 },
      },
      {
        year: 2033,
        stage: "Scaling",
        scale_score: 0.55,
        locations: [
          { city: "Faisalabad", province: "Punjab", lat: 31.418, lng: 73.079 },
          { city: "Multan", province: "Punjab", lat: 30.1575, lng: 71.5249 },
          { city: "Hyderabad", province: "Sindh", lat: 25.396, lng: 68.3578 },
          { city: "Sukkur", province: "Sindh", lat: 27.7052, lng: 68.8574 },
        ],
        impactIndex: { co2: 0, jobs: 35, waste: 0, water: 60 },
      },
      {
        year: 2039,
        stage: "Mature",
        scale_score: 0.9,
        locations: [
          { city: "Faisalabad", province: "Punjab", lat: 31.418, lng: 73.079 },
          { city: "Multan", province: "Punjab", lat: 30.1575, lng: 71.5249 },
          { city: "Bahawalpur", province: "Punjab", lat: 29.3956, lng: 71.6836 },
          { city: "Sahiwal", province: "Punjab", lat: 30.6612, lng: 73.1086 },
          { city: "Hyderabad", province: "Sindh", lat: 25.396, lng: 68.3578 },
          { city: "Sukkur", province: "Sindh", lat: 27.7052, lng: 68.8574 },
          { city: "Larkana", province: "Sindh", lat: 27.559, lng: 68.212 },
        ],
        impactIndex: { co2: 0, jobs: 80, waste: 0, water: 90 },
      },
    ],
  },
];

// Dataset 2: Layers (coverage). For MLV, we use a few simplified GeoJSON shapes.
// NOTE: Replace these with real/proper GeoJSON later.
const LAYERS = {
  agriZones: {
    layer_id: "agri_zones",
    category: "agri_tech",
    states: [
      {
        year_start: 2029,
        year_end: 2040,
        intensity: 1,
        geojson: {
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              properties: { name: "Punjab Belt" },
              geometry: {
                type: "Polygon",
                coordinates: [
                  [
                    [70.2, 33.4],
                    [74.9, 33.4],
                    [74.9, 29.6],
                    [70.2, 29.6],
                    [70.2, 33.4],
                  ],
                ],
              },
            },
            {
              type: "Feature",
              properties: { name: "Sindh Belt" },
              geometry: {
                type: "Polygon",
                coordinates: [
                  [
                    [66.8, 28.5],
                    [70.8, 28.5],
                    [70.8, 23.8],
                    [66.8, 23.8],
                    [66.8, 28.5],
                  ],
                ],
              },
            },
          ],
        },
      },
    ],
  },
  greenConstruction: {
    layer_id: "green_construction",
    category: "construction",
    states: [
      {
        year_start: 2034,
        year_end: 2040,
        intensity: 1,
        geojson: {
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              properties: { name: "Urban Adoption Ring" },
              geometry: {
                type: "Polygon",
                coordinates: [
                  [
                    [66.2, 26.9],
                    [69.0, 26.9],
                    [69.0, 24.4],
                    [66.2, 24.4],
                    [66.2, 26.9],
                  ],
                ],
              },
            },
            {
              type: "Feature",
              properties: { name: "Punjab Metro Ring" },
              geometry: {
                type: "Polygon",
                coordinates: [
                  [
                    [72.0, 32.8],
                    [75.3, 32.8],
                    [75.3, 30.6],
                    [72.0, 30.6],
                    [72.0, 32.8],
                  ],
                ],
              },
            },
          ],
        },
      },
    ],
  },
};

// Clean logistics corridor (as arcs) - simplified Karachi <-> Lahore <-> Islamabad <-> Peshawar, plus Karachi <-> Gwadar
const CORRIDORS = [
  {
    id: "m2",
    name: "Clean Logistics Corridor",
    year_start: 2030,
    year_end: 2040,
    from: { city: "Karachi", lat: 24.8607, lng: 67.0011 },
    to: { city: "Lahore", lat: 31.5204, lng: 74.3587 },
  },
  {
    id: "m2b",
    name: "Clean Logistics Corridor",
    year_start: 2031,
    year_end: 2040,
    from: { city: "Lahore", lat: 31.5204, lng: 74.3587 },
    to: { city: "Islamabad", lat: 33.6844, lng: 73.0479 },
  },
  {
    id: "m1",
    name: "Clean Logistics Corridor",
    year_start: 2032,
    year_end: 2040,
    from: { city: "Islamabad", lat: 33.6844, lng: 73.0479 },
    to: { city: "Peshawar", lat: 34.0151, lng: 71.5249 },
  },
  {
    id: "ports",
    name: "Green Port Link",
    year_start: 2033,
    year_end: 2040,
    from: { city: "Karachi", lat: 24.8607, lng: 67.0011 },
    to: { city: "Gwadar", lat: 25.1264, lng: 62.3225 },
  },
];

const CATEGORY = [
  { id: "ev", label: "EV" },
  { id: "circularity", label: "Circularity" },
  { id: "agri_tech", label: "Agri-tech" },
  { id: "clean_cooking", label: "Clean cooking" },
  { id: "construction", label: "Construction" },
];

function stageToRadius(stage, year) {
  // Base radius by stage
  const base = stage === "Pilot" ? 2200 : stage === "Scaling" ? 4200 : 6500;
  // Subtle growth by time so it feels alive
  const t = clamp((year - 2025) / 15, 0, 1);
  return base + t * 800;
}

function categoryColor(cat) {
  // professional, muted accents (works well on dark basemap)
  switch (cat) {
    case "ev":
      return [96, 165, 250, 200]; // muted blue
    case "circularity":
      return [52, 211, 153, 210]; // teal/green
    case "agri_tech":
      return [110, 231, 183, 185]; // soft mint
    case "clean_cooking":
      return [251, 191, 36, 185]; // muted amber
    case "construction":
      return [167, 139, 250, 175]; // muted violet
    default:
      return [226, 232, 240, 160]; // slate
  }
}

function stageStroke(stage) {
  switch (stage) {
    case "Pilot":
      return [255, 255, 255, 90];
    case "Scaling":
      return [255, 255, 255, 130];
    case "Mature":
      return [255, 255, 255, 170];
    default:
      return [255, 255, 255, 110];
  }
}

function isFastGrowing(venture, year) {
  // Heuristic: if the next milestone is close and scale jumps, pulse it around 2030-ish.
  const ms = venture.milestones.slice().sort((a, b) => a.year - b.year);
  const prev = [...ms].reverse().find((m) => m.year <= year);
  const next = ms.find((m) => m.year > year);
  if (!prev || !next) return false;
  const jump = (next.scale_score ?? 0) - (prev.scale_score ?? 0);
  const near = next.year - year <= 2;
  return year >= 2029 && year <= 2032 && near && jump >= 0.25;
}

function resolveVentureState(venture, year) {
  // Find the most recent milestone at or before year
  const ms = venture.milestones.slice().sort((a, b) => a.year - b.year);
  const last = [...ms].reverse().find((m) => m.year <= year);
  if (!last) return null;
  return last;
}

function buildPoints(ventures, year, filters) {
  const pts = [];
  for (const v of ventures) {
    if (filters.category.size && !filters.category.has(v.category)) continue;

    const st = resolveVentureState(v, year);
    if (!st) continue;
    if (filters.stage.size && !filters.stage.has(st.stage)) continue;

    for (const loc of st.locations) {
      if (filters.province.size && !filters.province.has(loc.province)) continue;
      pts.push({
        ventureId: v.id,
        name: v.name,
        category: v.category,
        impactTags: v.impactTags,
        stage: st.stage,
        year: st.year,
        scale_score: st.scale_score,
        impactIndex: st.impactIndex,
        city: loc.city,
        province: loc.province,
        position: [loc.lng, loc.lat],
        fast: isFastGrowing(v, year),
      });
    }
  }
  return pts;
}

function aggregateOutcomes(points) {
  // Summed indices (illustrative)
  let co2 = 0,
    jobs = 0,
    waste = 0,
    water = 0;
  for (const p of points) {
    co2 += p.impactIndex?.co2 ?? 0;
    jobs += p.impactIndex?.jobs ?? 0;
    waste += p.impactIndex?.waste ?? 0;
    water += p.impactIndex?.water ?? 0;
  }
  const n = Math.max(points.length, 1);
  // Normalize to something that doesn't explode visually
  const norm = {
    emissionsDown: Math.round(clamp(co2 / (n * 3), 0, 100)),
    greenJobsUp: Math.round(clamp(jobs / (n * 4), 0, 100)),
    wasteReduced: Math.round(clamp(waste / (n * 4), 0, 100)),
    waterProductivity: Math.round(clamp(water / (n * 4), 0, 100)),
  };
  return norm;
}

// --- Main component --------------------------------------------------------
export default function InteractiveClimateMap() {
  // Access token: set VITE_MAPBOX_TOKEN in env
  // eslint-disable-next-line no-undef
  mapboxgl.accessToken = import.meta.env.VITE_MAPBOX_TOKEN || "";

  const mapRef = useRef(null);
  const mapContainerRef = useRef(null);

  const [year, setYear] = useState(2025);
  const [showIntro, setShowIntro] = useState(true);
  const [mode, setMode] = useState("explore"); // explore | guided
  const [isPlaying, setIsPlaying] = useState(false);
  const [hovered, setHovered] = useState(null);
  const [selected, setSelected] = useState(null);

  const [toggles, setToggles] = useState({
    agriZones: true,
    corridors: true,
    greenConstruction: false,
    policy: false,
  });

  const [filters, setFilters] = useState({
    category: new Set(),
    stage: new Set(),
    province: new Set(),
    scalingOnly: false,
  });

  // Base view (Pakistan)
  const [viewState, setViewState] = useState({
    longitude: 69.3451,
    latitude: 30.3753,
    zoom: 4.2,
    bearing: 0,
    pitch: 25,
  });

  // Map init
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    if (!mapboxgl.accessToken) {
      // You can still render deck.gl layers (it'll be blank basemap). Set token for full experience.
      console.warn("Missing Mapbox token. Set VITE_MAPBOX_TOKEN for basemap.");
    }

    const map = new mapboxgl.Map({
      container: mapContainerRef.current,
      style: "mapbox://styles/mapbox/dark-v11",
      center: [viewState.longitude, viewState.latitude],
      zoom: viewState.zoom,
      bearing: viewState.bearing,
      pitch: viewState.pitch,
      attributionControl: false,
    });

    map.addControl(new mapboxgl.NavigationControl({ showCompass: true }), "bottom-right");

    map.on("load", () => {
      // Premium-ish feel: subtle dim + local emphasis
      // Optional: add a light fog if supported by style.
      try {
        map.setFog({
          range: [0.5, 10],
          color: "#0b1220",
          "horizon-blend": 0.12,
        });
      } catch (e) {
        // ignore
      }
    });

    map.on("move", () => {
      const c = map.getCenter();
      setViewState((vs) => ({
        ...vs,
        longitude: c.lng,
        latitude: c.lat,
        zoom: map.getZoom(),
        bearing: map.getBearing(),
        pitch: map.getPitch(),
      }));
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Guided play
  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      setYear((y) => {
        const next = y + 1;
        if (next > 2040) {
          window.clearInterval(id);
          setIsPlaying(false);
          return 2040;
        }
        return next;
      });
    }, 520);

    return () => window.clearInterval(id);
  }, [isPlaying]);

  const era = useMemo(() => getEra(year), [year]);

  const points = useMemo(() => {
    const p = buildPoints(VENTURES, year, filters);
    const final = filters.scalingOnly ? p.filter((x) => x.stage === "Scaling") : p;
    return final;
  }, [year, filters]);

  const outcomes = useMemo(() => aggregateOutcomes(points), [points]);

  // Map tint “turns greener” via a pseudo overlay: using a transparent GeoJson fill layer.
  // In a real build, you’d drive this with real data overlays.
  const pakistanFill = useMemo(() => {
    const t = clamp((year - 2025) / 15, 0, 1); // by ~2040 it’s max
    const alpha = Math.round(lerp(0, 70, t));
    return new GeoJsonLayer({
      id: "pakistan-fill",
      data: PAKISTAN_GEOJSON,
      stroked: false,
      filled: true,
      getFillColor: [52, 211, 153, alpha],
      pickable: false,
      transitions: { getFillColor: 500 },
      updateTriggers: { getFillColor: [alpha] },
    });
  }, [year]);

  const pakistanOutline = useMemo(() => {
    return new GeoJsonLayer({
      id: "pakistan-outline",
      data: PAKISTAN_GEOJSON,
      stroked: true,
      filled: false,
      getLineColor: [226, 232, 240, 140],
      lineWidthMinPixels: 1,
      pickable: false,
    });
  }, []);

  const ventureLayer = useMemo(() => {
    const baseAlpha = 220;
    return new ScatterplotLayer({
      id: "ventures",
      data: points,
      pickable: true,
      radiusMinPixels: 3,
      radiusMaxPixels: 18,
      getPosition: (d) => d.position,
      getRadius: (d) => stageToRadius(d.stage, year) * (d.fast ? 1.1 : 1),
      getFillColor: (d) => {
        const c = categoryColor(d.category);
        const a = Math.round(baseAlpha * clamp(d.scale_score ?? 0.4, 0.25, 1));
        return [c[0], c[1], c[2], a];
      },
      getLineColor: (d) => stageStroke(d.stage),
      lineWidthMinPixels: 1,
      getLineWidth: (d) => (d.stage === "Mature" ? 2 : 1),
      onHover: (info) => {
        setHovered(info?.object ?? null);
      },
      onClick: (info) => {
        if (info?.object) setSelected(info.object);
      },
      // Smooth transitions
      transitions: {
        getRadius: 300,
        getFillColor: 250,
      },
      updateTriggers: {
        getRadius: [year],
        getFillColor: [year, filters],
      },
    });
  }, [points, year, filters]);

  const agriLayer = useMemo(() => {
    if (!toggles.agriZones) return null;
    const s = LAYERS.agriZones.states[0];
    const a = yearIntensity(year, s.year_start, Math.min(s.year_start + 3, s.year_end));
    const fillA = Math.round(lerp(0, 80, a));
    return new GeoJsonLayer({
      id: "agri-zones",
      data: s.geojson,
      pickable: true,
      stroked: true,
      filled: true,
      getFillColor: [168, 255, 124, fillA],
      getLineColor: [255, 255, 255, Math.round(lerp(0, 90, a))],
      lineWidthMinPixels: 1,
      onHover: (info) => {
        if (info?.object) {
          setHovered({
            type: "layer",
            title: "Agri-tech adoption zone",
            subtitle: info.object.properties?.name,
          });
        }
      },
      transitions: { getFillColor: 400 },
      updateTriggers: { getFillColor: [fillA] },
    });
  }, [toggles.agriZones, year]);

  const constructionLayer = useMemo(() => {
    if (!toggles.greenConstruction) return null;
    const s = LAYERS.greenConstruction.states[0];
    const a = yearIntensity(year, s.year_start, Math.min(s.year_start + 3, s.year_end));
    const fillA = Math.round(lerp(0, 65, a));
    return new GeoJsonLayer({
      id: "green-construction",
      data: s.geojson,
      pickable: true,
      stroked: true,
      filled: true,
      getFillColor: [200, 200, 255, fillA],
      getLineColor: [255, 255, 255, Math.round(lerp(0, 90, a))],
      lineWidthMinPixels: 1,
      onHover: (info) => {
        if (info?.object) {
          setHovered({
            type: "layer",
            title: "Green construction adoption",
            subtitle: info.object.properties?.name,
          });
        }
      },
      transitions: { getFillColor: 400 },
      updateTriggers: { getFillColor: [fillA] },
    });
  }, [toggles.greenConstruction, year]);

  const corridorLayer = useMemo(() => {
    if (!toggles.corridors) return null;
    const active = CORRIDORS.filter((c) => year >= c.year_start);
    const alpha = Math.round(lerp(0, 190, yearIntensity(year, 2029, 2033)));
    return new ArcLayer({
      id: "corridors",
      data: active,
      pickable: true,
      getSourcePosition: (d) => [d.from.lng, d.from.lat],
      getTargetPosition: (d) => [d.to.lng, d.to.lat],
      getSourceColor: [134, 168, 255, alpha],
      getTargetColor: [124, 255, 178, alpha],
      getWidth: 3,
      greatCircle: true,
      onHover: (info) => {
        if (info?.object) {
          setHovered({
            type: "layer",
            title: info.object.name,
            subtitle: `${info.object.from.city} → ${info.object.to.city}`,
          });
        }
      },
      transitions: { getSourceColor: 400, getTargetColor: 400 },
      updateTriggers: { getSourceColor: [alpha], getTargetColor: [alpha] },
    });
  }, [toggles.corridors, year]);

  const deckLayers = useMemo(
    () => [pakistanFill, agriLayer, constructionLayer, corridorLayer, ventureLayer, pakistanOutline].filter(Boolean),
    [pakistanFill, agriLayer, constructionLayer, corridorLayer, ventureLayer, pakistanOutline]
  );

  const headline = useMemo(() => {
    if (year === 2025) return "Pakistan’s climate venture ecosystem: early signal, low coverage, high potential.";
    if (year <= 2028) return "Signals are visible — mostly pilots, mostly big cities.";
    if (year <= 2033) return "Scaling is happening: replication spreads to secondary cities.";
    if (year <= 2037) return "Industrial shift: clusters start to dominate the map.";
    return "2040: dense coverage, connected systems, low-carbon competitiveness feels normal.";
  }, [year]);

  const tooltip = hovered
    ? {
        title: hovered.title || hovered.name,
        subtitle: hovered.subtitle || `${hovered.city ?? ""}${hovered.province ? ", " + hovered.province : ""}`,
      }
    : null;

  // UI actions
  const jumpToEra = (eraId) => {
    const e = ERA.find((x) => x.id === eraId) || ERA[0];
    setYear(e.range[0]);
  };

  const toggleSet = (key, value) => {
    setToggles((t) => ({ ...t, [key]: value }));
  };

  const toggleChip = (type, id) => {
    setFilters((f) => {
      const next = new Set(f[type]);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return { ...f, [type]: next };
    });
  };

  const toggleStage = (stage) => toggleChip("stage", stage);

  const resetSelection = () => setSelected(null);

  return (
    <div
      style={{
        width: "100vw",
        height: "100vh",
        background: ui.bg,
        fontFamily: ui.font,
        overflow: "hidden",
        position: "relative",
      }}
    >
      {/* Map container */}
      <div ref={mapContainerRef} style={{ position: "absolute", inset: 0 }} />

      {/* DeckGL overlay */}
      <div style={{ position: "absolute", inset: 0 }}>
        <DeckGL
          layers={deckLayers}
          viewState={viewState}
          controller={true}
          onViewStateChange={({ viewState: vs }) => {
            setViewState(vs);
            // Keep Mapbox in sync
            const map = mapRef.current;
            if (map) {
              map.jumpTo({ center: [vs.longitude, vs.latitude], zoom: vs.zoom, bearing: vs.bearing, pitch: vs.pitch });
            }
          }}
          getTooltip={null}
        />
      </div>

      {/* Top bar */}
      <div
        style={{
          position: "absolute",
          top: 16,
          left: 16,
          right: 16,
          display: "flex",
          alignItems: "center",
          gap: 12,
          pointerEvents: "none",
        }}
      >
        <div
          style={{
            pointerEvents: "auto",
            padding: "10px 12px",
            borderRadius: 16,
            background: ui.panel,
            border: `1px solid ${ui.panelBorder}`,
            backdropFilter: "blur(10px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            minWidth: 340,
            boxShadow: "0 10px 30px rgba(0,0,0,0.25)",
          }}
        >
          <div>
            <div style={{ color: ui.text, fontWeight: 650, fontSize: 13, letterSpacing: 0.2 }}>Pakistan Climate Venture Map</div>
            <div style={{ color: ui.subtext, fontSize: 12, marginTop: 2 }}>{headline}</div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            {ERA.map((e) => (
              <button
                key={e.id}
                onClick={() => jumpToEra(e.id)}
                style={btnSmall(year >= e.range[0] && year <= e.range[1])}
              >
                {e.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ flex: 1 }} />

        <div
          style={{
            pointerEvents: "auto",
            padding: "10px 12px",
            borderRadius: 16,
            background: ui.panel,
            border: `1px solid ${ui.panelBorder}`,
            backdropFilter: "blur(10px)",
            boxShadow: "0 10px 30px rgba(0,0,0,0.25)",
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <SegmentToggle value={mode} onChange={(v) => setMode(v)} />
          <button
            onClick={() => {
              if (mode === "guided") {
                setIsPlaying((p) => !p);
              }
            }}
            disabled={mode !== "guided"}
            style={btnPrimary(mode === "guided")}
          >
            {isPlaying ? "Pause" : "Play"}
          </button>
        </div>
      </div>

      {/* Left panel */}
      <div
        style={{
          position: "absolute",
          top: 92,
          left: 16,
          width: 360,
          maxWidth: "calc(100vw - 32px)",
          pointerEvents: "auto",
        }}
      >
        <Panel title="Timeline">
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
            <div style={{ color: ui.text, fontWeight: 700, fontSize: 28, letterSpacing: 0.3 }}>{year}</div>
            <div style={{ color: ui.subtext, fontSize: 12 }}>{era.caption}</div>
          </div>

          <input
            type="range"
            min={2025}
            max={2040}
            value={year}
            onChange={(e) => setYear(parseInt(e.target.value, 10))}
            style={{ width: "100%", marginTop: 14 }}
          />

          {/* event markers */}
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, color: ui.subtext, fontSize: 11 }}>
            <div>2025</div>
            <div>2030</div>
            <div>2035</div>
            <div>2040</div>
          </div>

          <div style={{ marginTop: 14, display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Pill label="Clinic" meta="2026" />
            <Pill label="Roadshows" meta="2027–2028" />
            <Pill label="Replication" meta="2030" />
            <Pill label="Industry shift" meta="2034" />
          </div>
        </Panel>

        <Panel title="Filters">
          <div style={{ color: ui.subtext, fontSize: 12, marginBottom: 10 }}>Keep it simple: show what matters.</div>

          <div style={{ color: ui.text, fontWeight: 650, fontSize: 12, marginBottom: 8 }}>Category</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {CATEGORY.map((c) => (
              <Chip
                key={c.id}
                label={c.label}
                active={filters.category.has(c.id)}
                onClick={() => toggleChip("category", c.id)}
              />
            ))}
          </div>

          <div style={{ height: 12 }} />

          <div style={{ color: ui.text, fontWeight: 650, fontSize: 12, marginBottom: 8 }}>Stage</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {[
              { id: "Pilot", label: "Pilot" },
              { id: "Scaling", label: "Scaling" },
              { id: "Mature", label: "Mature" },
            ].map((s) => (
              <Chip key={s.id} label={s.label} active={filters.stage.has(s.id)} onClick={() => toggleStage(s.id)} />
            ))}
          </div>

          <div style={{ height: 12 }} />

          <label style={{ display: "flex", alignItems: "center", gap: 10, color: ui.text, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={filters.scalingOnly}
              onChange={(e) => setFilters((f) => ({ ...f, scalingOnly: e.target.checked }))}
            />
            Show only scaling ventures
          </label>
        </Panel>

        <Panel title="Layers">
          <ToggleRow
            label="Agri-tech zones"
            hint="Punjab/Sindh belts first, then broader"
            checked={toggles.agriZones}
            onChange={(v) => toggleSet("agriZones", v)}
          />
          <ToggleRow
            label="Clean logistics corridors"
            hint="Motorways / ports / trade routes"
            checked={toggles.corridors}
            onChange={(v) => toggleSet("corridors", v)}
          />
          <ToggleRow
            label="Green construction"
            hint="Urban adoption expands outward"
            checked={toggles.greenConstruction}
            onChange={(v) => toggleSet("greenConstruction", v)}
          />
          <ToggleRow
            label="Policy / MRV readiness"
            hint="(Optional) more policy-coded layer"
            checked={toggles.policy}
            onChange={(v) => toggleSet("policy", v)}
          />
        </Panel>
      </div>

      {/* Right panel: Context / Outcome */}
      <div
        style={{
          position: "absolute",
          top: 92,
          right: 16,
          width: 360,
          maxWidth: "calc(100vw - 32px)",
          pointerEvents: "auto",
        }}
      >
        <Panel title={selected ? "Venture" : "Outcome panel"}>
          {selected ? (
            <>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <div>
                  <div style={{ color: ui.text, fontWeight: 750, fontSize: 16 }}>{selected.name}</div>
                  <div style={{ color: ui.subtext, fontSize: 12, marginTop: 2 }}>
                    {selected.city}, {selected.province} • {selected.category} • {selected.stage}
                  </div>
                </div>
                <button onClick={resetSelection} style={btnSmall(false)}>
                  Close
                </button>
              </div>

              <div style={{ marginTop: 14, display: "flex", gap: 10, flexWrap: "wrap" }}>
                <Tag label={`Stage: ${selected.stage}`} />
                <Tag label={`Scale: ${Math.round((selected.scale_score ?? 0) * 100)}%`} />
                {selected.impactTags?.map((t) => (
                  <Tag key={t} label={t} />
                ))}
              </div>

              <div style={{ marginTop: 16, color: ui.subtext, fontSize: 12 }}>
                Footprint in {year}: This point represents a city where the venture is active at the current time.
              </div>

              <div style={{ marginTop: 12, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <Metric label="Emissions" value={selected.impactIndex?.co2 ?? 0} suffix="idx" />
                <Metric label="Jobs" value={selected.impactIndex?.jobs ?? 0} suffix="idx" />
                <Metric label="Waste" value={selected.impactIndex?.waste ?? 0} suffix="idx" />
                <Metric label="Water" value={selected.impactIndex?.water ?? 0} suffix="idx" />
              </div>
            </>
          ) : (
            <>
              <div style={{ color: ui.subtext, fontSize: 12 }}>
                Illustrative outcomes based on what’s currently visible on the map.
              </div>

              <div style={{ marginTop: 12, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <Metric label="Emissions down" value={outcomes.emissionsDown} suffix="%" />
                <Metric label="Energy efficiency" value={Math.round(clamp(outcomes.emissionsDown * 0.9 + 12, 0, 100))} suffix="%" />
                <Metric label="Green jobs" value={outcomes.greenJobsUp} suffix="idx" />
                <Metric label="Export edge" value={Math.round(clamp(outcomes.emissionsDown * 0.8 + 18, 0, 100))} suffix="idx" />
              </div>

              <div style={{ marginTop: 14, color: ui.subtext, fontSize: 12, lineHeight: 1.5 }}>
                The goal is not “more pins.” It’s density + cohesion: solutions connect into systems (corridors, clusters,
                supply chains, finance access points).
              </div>
            </>
          )}
        </Panel>

        <Panel title="Legend">
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <LegendRow label="Pilot" hint="small dots" swatch={{ fill: [255, 255, 255, 80], stroke: [255, 255, 255, 90] }} />
            <LegendRow label="Scaling" hint="bigger + occasional pulse" swatch={{ fill: [124, 255, 178, 160], stroke: [255, 255, 255, 130] }} />
            <LegendRow label="Mature" hint="cluster-ready" swatch={{ fill: [134, 168, 255, 170], stroke: [255, 255, 255, 170] }} />
            <div style={{ borderTop: `1px solid ${ui.panelBorder}`, marginTop: 6, paddingTop: 10 }}>
              <div style={{ color: ui.subtext, fontSize: 12 }}>Overlays are the vibe. Pins are the proof.</div>
            </div>
          </div>
        </Panel>
      </div>

      {/* Tooltip */}
      {tooltip && (
        <div
          style={{
            position: "absolute",
            bottom: 18,
            left: 16,
            padding: "10px 12px",
            borderRadius: 14,
            background: ui.panel,
            border: `1px solid ${ui.panelBorder}`,
            backdropFilter: "blur(10px)",
            color: ui.text,
            boxShadow: "0 10px 30px rgba(0,0,0,0.25)",
            pointerEvents: "none",
            maxWidth: 420,
          }}
        >
          <div style={{ fontWeight: 700, fontSize: 13 }}>{tooltip.title}</div>
          {tooltip.subtitle && <div style={{ color: ui.subtext, fontSize: 12, marginTop: 2 }}>{tooltip.subtitle}</div>}
        </div>
      )}

      {/* Landing overlay */}
      {showIntro && (
        <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.35)", display: "grid", placeItems: "center" }}>
          <div
            style={{
              width: "min(640px, calc(100vw - 32px))",
              borderRadius: 20,
              background: ui.panel,
              border: `1px solid ${ui.panelBorder}`,
              backdropFilter: "blur(12px)",
              padding: 18,
              boxShadow: "0 20px 60px rgba(0,0,0,0.35)",
            }}
          >
            <div style={{ color: ui.text, fontWeight: 800, fontSize: 18 }}>Pakistan’s climate venture ecosystem</div>
            <div style={{ color: ui.subtext, marginTop: 8, lineHeight: 1.55, fontSize: 13 }}>
              Early signal, low coverage, high potential. Drag the timeline from 2025 → 2040 to see how pilots become
              systems.
            </div>

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 14 }}>
              <Tag label="Pins" />
              <Tag label="Overlays" />
              <Tag label="Corridors" />
              <Tag label="Guided mode" />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 16 }}>
              <button
                onClick={() => {
                  setShowIntro(false);
                  setYear(2025);
                }}
                style={btnSmall(false)}
              >
                Start at baseline
              </button>
              <button
                onClick={() => {
                  setShowIntro(false);
                  setMode("guided");
                  setYear(2025);
                  setIsPlaying(true);
                }}
                style={btnPrimary(true)}
              >
                Play story
              </button>
            </div>

            {!mapboxgl.accessToken && (
              <div style={{ marginTop: 10, color: ui.danger, fontSize: 12 }}>
                Heads up: Mapbox token not found. Set <b>VITE_MAPBOX_TOKEN</b> to see the basemap.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// --- UI components ---------------------------------------------------------
function Panel({ title, children }) {
  return (
    <div
      style={{
        background: ui.panel,
        border: `1px solid ${ui.panelBorder}`,
        borderRadius: 18,
        padding: 14,
        marginBottom: 12,
        backdropFilter: "blur(10px)",
        boxShadow: "0 10px 30px rgba(0,0,0,0.25)",
      }}
    >
      <div style={{ color: ui.text, fontWeight: 750, fontSize: 13, marginBottom: 10 }}>{title}</div>
      {children}
    </div>
  );
}

function Chip({ label, active, onClick }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: "8px 10px",
        borderRadius: 999,
        border: `1px solid ${active ? "rgba(124,255,178,0.55)" : "rgba(255,255,255,0.12)"}`,
        background: active ? "rgba(124,255,178,0.14)" : "rgba(255,255,255,0.06)",
        color: active ? ui.text : ui.subtext,
        cursor: "pointer",
        fontSize: 12,
        fontWeight: 650,
      }}
    >
      {label}
    </button>
  );
}

function Pill({ label, meta }) {
  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        padding: "8px 10px",
        borderRadius: 999,
        border: "1px solid rgba(255,255,255,0.10)",
        background: "rgba(255,255,255,0.06)",
        color: ui.text,
        fontSize: 12,
      }}
    >
      <span style={{ fontWeight: 750 }}>{label}</span>
      <span style={{ color: ui.subtext }}>{meta}</span>
    </div>
  );
}

function Tag({ label }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "6px 10px",
        borderRadius: 999,
        border: "1px solid rgba(255,255,255,0.10)",
        background: "rgba(255,255,255,0.06)",
        color: ui.subtext,
        fontSize: 12,
        fontWeight: 650,
      }}
    >
      {label}
    </span>
  );
}

function ToggleRow({ label, hint, checked, onChange }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 0" }}>
      <div>
        <div style={{ color: ui.text, fontSize: 13, fontWeight: 650 }}>{label}</div>
        <div style={{ color: ui.subtext, fontSize: 12, marginTop: 2 }}>{hint}</div>
      </div>
      <label style={{ display: "inline-flex", alignItems: "center", gap: 8, color: ui.subtext }}>
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      </label>
    </div>
  );
}

function Metric({ label, value, suffix }) {
  return (
    <div style={{ padding: 10, borderRadius: 16, border: `1px solid ${ui.panelBorder}`, background: "rgba(255,255,255,0.04)" }}>
      <div style={{ color: ui.subtext, fontSize: 12 }}>{label}</div>
      <div style={{ color: ui.text, fontWeight: 850, fontSize: 20, marginTop: 6 }}>
        {value}
        <span style={{ color: ui.subtext, fontSize: 12, fontWeight: 700, marginLeft: 6 }}>{suffix}</span>
      </div>
    </div>
  );
}

function LegendRow({ label, hint, swatch }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
      <div>
        <div style={{ color: ui.text, fontSize: 13, fontWeight: 700 }}>{label}</div>
        <div style={{ color: ui.subtext, fontSize: 12, marginTop: 2 }}>{hint}</div>
      </div>
      <div
        style={{
          width: 22,
          height: 22,
          borderRadius: 999,
          border: `2px solid rgba(${swatch.stroke.join(",")})`,
          background: `rgba(${swatch.fill.join(",")})`,
        }}
      />
    </div>
  );
}

function SegmentToggle({ value, onChange }) {
  return (
    <div
      style={{
        display: "inline-flex",
        borderRadius: 999,
        border: "1px solid rgba(255,255,255,0.10)",
        overflow: "hidden",
        background: "rgba(255,255,255,0.06)",
      }}
    >
      <button onClick={() => onChange("explore")} style={segBtn(value === "explore")}>
        Explore
      </button>
      <button onClick={() => onChange("guided")} style={segBtn(value === "guided")}>
        Guided
      </button>
    </div>
  );
}

function segBtn(active) {
  return {
    padding: "8px 12px",
    border: "none",
    cursor: "pointer",
    color: active ? ui.text : ui.subtext,
    background: active ? "rgba(124,255,178,0.16)" : "transparent",
    fontWeight: 750,
    fontSize: 12,
  };
}

function btnSmall(active) {
  return {
    padding: "8px 10px",
    borderRadius: 12,
    border: `1px solid ${active ? "rgba(124,255,178,0.5)" : "rgba(255,255,255,0.12)"}`,
    background: active ? "rgba(124,255,178,0.14)" : "rgba(255,255,255,0.06)",
    color: active ? ui.text : ui.subtext,
    cursor: "pointer",
    fontWeight: 750,
    fontSize: 12,
  };
}

function btnPrimary(enabled) {
  return {
    padding: "8px 12px",
    borderRadius: 12,
    border: `1px solid ${enabled ? "rgba(124,255,178,0.55)" : "rgba(255,255,255,0.12)"}`,
    background: enabled ? "rgba(124,255,178,0.22)" : "rgba(255,255,255,0.06)",
    color: enabled ? ui.text : ui.subtext,
    cursor: enabled ? "pointer" : "not-allowed",
    fontWeight: 850,
    fontSize: 12,
  };
}
