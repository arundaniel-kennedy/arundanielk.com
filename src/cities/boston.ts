import type { CityData } from "../world/cityPlan";

/**
 * Boston, loosely: the Charles River and the Esplanade along the top, the Back
 * Bay grid (Beacon, Marlborough, Commonwealth Avenue with its mall, Newbury,
 * Boylston), the Public Garden and the Common to the east, the Back Bay Fens to
 * the west, Copley Square and the towers along Boylston, Northeastern's campus
 * past Huntington Avenue, and the South End below. Shapes are Boston-inspired,
 * not exact, and at about 40% of the real size.
 *
 * Map key: W river, E Esplanade, F Fens, R rowhouses, S shops, T towers,
 * Q Copley Square, G Public Garden, P Common, C Northeastern.
 */
export const BOSTON: CityData = {
  name: "Boston",
  columns: [-300, -234, -182, -130, -78, -26, 26, 78, 130, 234],
  rows: [-280, -224, -196, -150, -94, -40, 6, 66, 112, 158],
  columnWidths: [10, 14, 10, 10, 10, 10, 11, 12, 11, 12],
  rowWidths: [0, 0, 11, 10, 34, 9, 12, 14, 11, 11],
  rowMedians: { 4: 14 },
  streetNames: {
    columns: [
      "Park Drive",
      "Massachusetts Avenue",
      "Hereford Street",
      "Gloucester Street",
      "Fairfield Street",
      "Exeter Street",
      "Dartmouth Street",
      "Arlington Street",
      "Charles Street",
      "Tremont Street",
    ],
    rows: [
      "",
      "",
      "Beacon Street",
      "Marlborough Street",
      "Commonwealth Avenue",
      "Newbury Street",
      "Boylston Street",
      "Huntington Avenue",
      "Columbus Avenue",
      "Washington Street",
    ],
  },
  map: [
    "WWWWWWWWW",
    "EEEEEEEEE",
    "FRRRRRRGP",
    "FRRRRRRGP",
    "FRRRRRRGP",
    "FSSSSSSGP",
    "FRTTRQTRR",
    "CCRRRRRRR",
    "CCRRRRRRR",
  ],
  legend: {
    W: "water",
    E: "esplanade",
    F: "fens",
    R: "rowhouses",
    S: "shops",
    T: "towers",
    Q: "plaza",
    G: "garden",
    P: "park",
    C: "campus",
  },
  areas: [
    { name: "Charles River Esplanade", from: [0, 1], to: [8, 1] },
    { name: "Back Bay", from: [1, 2], to: [6, 6] },
    { name: "Boston Common", from: [7, 2], to: [8, 5] },
    { name: "Northeastern", from: [0, 7], to: [1, 8] },
    { name: "Back Bay Fens", from: [0, 2], to: [0, 6] },
    { name: "South End", from: [2, 7], to: [8, 8] },
  ],
  // the skyline along Boylston: a tall grey tower, a pair, and the tallest blue one by Copley
  towerHeights: { "2,6": [78], "3,6": [42, 30], "6,6": [92] },
  // parked on Boylston by Copley Square, facing east; you're on the Copley side
  start: { x: -4, z: 9.5, heading: Math.PI / 2, walker: { x: -5, z: 12.7 } },
  // Hereford, Beacon, Arlington, Boylston
  loop: [2, 2, 7, 6],
  content: {
    // projects on the tower plazas along Huntington; "My skills" boards round town
    // (Copley Square, the Esplanade, the Fens, the Public Garden and the Common)
    billboards: [
      { cell: [2, 6], items: ["kingsgarden", "kambaz"] },
      { cell: [6, 6], items: ["photodrop", "risenln"] },
      { cell: [5, 6], items: ["skills"] },
      { cell: [3, 1], items: ["skillsPython", "skillsCloud"], along: [0.32, 0.62] },
      { cell: [0, 2], items: ["skillsNode"] },
      { cell: [7, 2], items: ["skillsTypes"] },
      { cell: [8, 2], items: ["skillsData"] },
    ],
    busAds: ["hiring", "github", "linkedin", "stack"],
    signs: [
      // past offices in the pair of towers, the SVCE websites and Skopsys on Newbury, Northeastern on its quad
      { cell: [3, 6], index: 0, item: "avrl" },
      { cell: [3, 6], index: 1, item: "eternosoft" },
      { cell: [4, 5], index: 1, item: "svce" },
      { cell: [5, 5], index: 1, item: "skopsys" },
      { cell: [0, 7], index: 1, item: "northeastern" },
    ],
  },
};
