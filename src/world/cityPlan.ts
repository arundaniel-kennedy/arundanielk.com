import type { ContentId } from "../content/content";

/**
 * A city as data: a grid of streets with a map of what fills each square
 * between them. The plan worked out here (which streets exist, where blocks,
 * parks and the river are) is turned into the 3D city by cityBuilder.
 *
 * Coordinates: +x is east, +z is south (so north is -z), in world units (the
 * car is 4.4 long).
 */

/** What fills one square of the grid. */
export type CellKind =
  | "rowhouses"
  | "shops"
  | "towers"
  | "campus"
  | "plaza"
  | "park"
  | "garden"
  | "fens"
  | "esplanade"
  | "water";

export interface CityData {
  name: string;
  /** x of each north-south grid line, west to east. */
  columns: number[];
  /** z of each east-west grid line, north to south. */
  rows: number[];
  /** Width of the street along each grid line, where there is one. */
  columnWidths: number[];
  rowWidths: number[];
  /** Boulevards: a planted strip this wide down the middle of the street on that row line. */
  rowMedians?: Record<number, number>;
  /** Street names along each line (for signs later). */
  streetNames: { columns: string[]; rows: string[] };
  /** One character per square, one string per row of squares, north to south. */
  map: string[];
  legend: Record<string, CellKind>;
  /** Named parts of the city, as ranges of squares [column, row] (inclusive). */
  areas: { name: string; from: [number, number]; to: [number, number] }[];
  /** Exact heights for some tower squares (the skyline), by "column,row". */
  towerHeights?: Record<string, number[]>;
  /** Where the car is parked at the start (you stand on the sidewalk beside it). */
  start: { x: number; z: number; heading: number; walker: { x: number; z: number } };
  /** Grid lines (indices) the lab's autopilot drives around: [west, north, east, south]. */
  loop: [number, number, number, number];
  /** What's on the billboards, bus-stop ads and building signs (see content/content.ts). */
  content: {
    /**
     * Billboards along the south edge of a square (or of the park or campus it's
     * part of), facing south, west to east. `along`: where each goes, 0 (west) to
     * 1 (east); evenly spaced if left out.
     */
    billboards: { cell: [number, number]; items: ContentId[]; along?: number[] }[];
    /** Bus-stop ads, used in turn round the city. */
    busAds: ContentId[];
    /**
     * Name signs over doors: on the `index`-th building (west to east) of a
     * square whose front faces south (rowhouses: the south row; towers; campus:
     * the buildings along the north edge, facing the quad).
     */
    signs: { cell: [number, number]; index: number; item: ContentId }[];
  };
}

export interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export interface Cell {
  col: number;
  row: number;
  kind: CellKind;
  /** Between its four grid lines. */
  rect: Rect;
  region: Region;
}

/** Squares of the same open kind next to each other join up (one park, one campus). */
export interface Region {
  kind: CellKind;
  cells: Cell[];
  /** Between the grid lines round the outside. */
  rect: Rect;
  /** What's left once the streets round it are taken off. */
  lot: Rect;
  /** Which sides have a street along them. */
  streets: { north: boolean; south: boolean; west: boolean; east: boolean };
}

/** A stretch of street along one grid line, from one crossing line to another. */
export interface Segment {
  /** "row": runs east-west along a row line; "column": north-south along a column line. */
  along: "row" | "column";
  line: number;
  /** Position of the line (z for a row, x for a column). */
  at: number;
  /** Start and end along the street (x for a row, z for a column), at the crossing lines. */
  from: number;
  to: number;
  width: number;
  median: number;
}

/** Where streets cross or meet. */
export interface Junction {
  x: number;
  z: number;
  /** Width of the north-south street there, and of the east-west one. */
  columnWidth: number;
  rowWidth: number;
  /** Which arms have a street. */
  north: boolean;
  south: boolean;
  west: boolean;
  east: boolean;
}

export interface CityPlan {
  data: CityData;
  cells: Cell[][];
  regions: Region[];
  segments: Segment[];
  junctions: Junction[];
  /** The whole grid, outer lines included. */
  bounds: Rect;
}

/** Kinds that join with their neighbours into one region. */
const OPEN: ReadonlySet<CellKind> = new Set(["park", "garden", "fens", "esplanade", "water", "campus"]);
/** Kinds with no street along the edge of the city. */
const NO_EDGE_STREET: ReadonlySet<CellKind> = new Set(["water", "esplanade", "fens"]);

export function planCity(data: CityData): CityPlan {
  const nx = data.columns.length - 1;
  const nz = data.rows.length - 1;
  if (data.map.length !== nz || data.map.some((line) => line.length !== nx)) {
    throw new Error(`${data.name}: the map must be ${nz} rows of ${nx} characters`);
  }

  // squares
  const cells: Cell[][] = [];
  for (let row = 0; row < nz; row++) {
    cells.push([]);
    for (let col = 0; col < nx; col++) {
      const kind = data.legend[data.map[row][col]];
      if (!kind) throw new Error(`${data.name}: no legend entry for "${data.map[row][col]}"`);
      const rect = { x0: data.columns[col], x1: data.columns[col + 1], z0: data.rows[row], z1: data.rows[row + 1] };
      cells[row].push({ col, row, kind, rect, region: null as unknown as Region });
    }
  }
  const cell = (col: number, row: number): Cell | undefined => cells[row]?.[col];

  // join open squares into regions (flood fill)
  const regions: Region[] = [];
  for (const line of cells) {
    for (const start of line) {
      if (start.region) continue;
      const region: Region = {
        kind: start.kind,
        cells: [],
        rect: { ...start.rect },
        lot: { ...start.rect },
        streets: { north: false, south: false, west: false, east: false },
      };
      const queue = [start];
      start.region = region;
      while (queue.length) {
        const c = queue.pop()!;
        region.cells.push(c);
        region.rect.x0 = Math.min(region.rect.x0, c.rect.x0);
        region.rect.x1 = Math.max(region.rect.x1, c.rect.x1);
        region.rect.z0 = Math.min(region.rect.z0, c.rect.z0);
        region.rect.z1 = Math.max(region.rect.z1, c.rect.z1);
        if (!OPEN.has(c.kind)) continue;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const n = cell(c.col + dx, c.row + dz);
          if (n && !n.region && n.kind === c.kind) {
            n.region = region;
            queue.push(n);
          }
        }
      }
      regions.push(region);
    }
  }

  /** Is there a street between these two squares (either may be off the map)? */
  const streetBetween = (a: Cell | undefined, b: Cell | undefined): boolean => {
    if (!a && !b) return false;
    if (a && b) return a.region !== b.region && a.kind !== "water" && b.kind !== "water";
    const inside = (a ?? b)!;
    return !NO_EDGE_STREET.has(inside.kind);
  };

  // stretches of street, square by square
  const segments: Segment[] = [];
  for (let j = 0; j <= nz; j++) {
    for (let col = 0; col < nx; col++) {
      if (!streetBetween(cell(col, j - 1), cell(col, j))) continue;
      segments.push({
        along: "row",
        line: j,
        at: data.rows[j],
        from: data.columns[col],
        to: data.columns[col + 1],
        width: data.rowWidths[j],
        median: data.rowMedians?.[j] ?? 0,
      });
    }
  }
  for (let i = 0; i <= nx; i++) {
    for (let row = 0; row < nz; row++) {
      if (!streetBetween(cell(i - 1, row), cell(i, row))) continue;
      segments.push({
        along: "column",
        line: i,
        at: data.columns[i],
        from: data.rows[row],
        to: data.rows[row + 1],
        width: data.columnWidths[i],
        median: 0,
      });
    }
  }

  // junctions: grid points with streets going both ways
  const has = (along: "row" | "column", line: number, from: number, to: number) =>
    segments.some((s) => s.along === along && s.line === line && s.from === from && s.to === to);
  const junctions: Junction[] = [];
  for (let i = 0; i <= nx; i++) {
    for (let j = 0; j <= nz; j++) {
      const x = data.columns[i];
      const z = data.rows[j];
      const west = i > 0 && has("row", j, data.columns[i - 1], x);
      const east = i < nx && has("row", j, x, data.columns[i + 1]);
      const north = j > 0 && has("column", i, data.rows[j - 1], z);
      const south = j < nz && has("column", i, z, data.rows[j + 1]);
      if ((west || east) && (north || south)) {
        junctions.push({ x, z, columnWidth: data.columnWidths[i], rowWidth: data.rowWidths[j], north, south, west, east });
      }
    }
  }

  // each region's lot: its squares minus half of each street along its edges
  for (const region of regions) {
    const { rect } = region;
    const edge = (along: "row" | "column", at: number, lo: number, hi: number) =>
      segments.filter((s) => s.along === along && s.at === at && s.to > lo && s.from < hi);
    const north = edge("row", rect.z0, rect.x0, rect.x1);
    const south = edge("row", rect.z1, rect.x0, rect.x1);
    const west = edge("column", rect.x0, rect.z0, rect.z1);
    const east = edge("column", rect.x1, rect.z0, rect.z1);
    const half = (list: Segment[]) => Math.max(0, ...list.map((s) => s.width / 2));
    region.streets = { north: north.length > 0, south: south.length > 0, west: west.length > 0, east: east.length > 0 };
    region.lot = { x0: rect.x0 + half(west), x1: rect.x1 - half(east), z0: rect.z0 + half(north), z1: rect.z1 - half(south) };
  }

  const bounds = { x0: data.columns[0], x1: data.columns[nx], z0: data.rows[0], z1: data.rows[nz] };
  return { data, cells, regions, segments, junctions, bounds };
}

/** Joins a line's stretches of street that meet end to end into longer runs. */
export function streetRuns(segments: Segment[]): Segment[] {
  const sorted = [...segments].sort((a, b) => (a.along === b.along ? a.line - b.line || a.from - b.from : a.along < b.along ? -1 : 1));
  const runs: Segment[] = [];
  for (const s of sorted) {
    const last = runs[runs.length - 1];
    if (last && last.along === s.along && last.line === s.line && last.to === s.from && last.width === s.width && last.median === s.median) {
      last.to = s.to;
    } else {
      runs.push({ ...s });
    }
  }
  return runs;
}
