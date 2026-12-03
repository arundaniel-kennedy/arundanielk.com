import * as THREE from "three";

/** The city is Boston, so the sky follows Boston's real sun. */
export const BOSTON = { latitude: 42.3601, longitude: -71.0589, timeZone: "America/New_York" } as const;

/** Degrees. Azimuth is measured clockwise from north (90 = east, 180 = south). */
export interface SunPosition {
  azimuth: number;
  elevation: number;
}

const RAD = Math.PI / 180;
const mod = (value: number, m: number) => ((value % m) + m) % m;

/**
 * Where the sun is in the sky at `date` for a place on Earth.
 * Low-precision solar formulas (accurate to well under a degree), plenty for lighting.
 */
export function solarPosition(date: Date, latitude: number = BOSTON.latitude, longitude: number = BOSTON.longitude): SunPosition {
  const days = date.getTime() / 86_400_000 + 2440587.5 - 2451545.0; // days since J2000.0
  const meanLongitude = mod(280.46 + 0.9856474 * days, 360);
  const meanAnomaly = mod(357.528 + 0.9856003 * days, 360) * RAD;
  const eclipticLongitude =
    (meanLongitude + 1.915 * Math.sin(meanAnomaly) + 0.02 * Math.sin(2 * meanAnomaly)) * RAD;
  const obliquity = (23.439 - 0.0000004 * days) * RAD;

  const rightAscension = Math.atan2(Math.cos(obliquity) * Math.sin(eclipticLongitude), Math.cos(eclipticLongitude));
  const declination = Math.asin(Math.sin(obliquity) * Math.sin(eclipticLongitude));

  const siderealHours = mod(18.697374558 + 24.06570982441908 * days, 24);
  const hourAngle = (siderealHours * 15 + longitude) * RAD - rightAscension;
  const lat = latitude * RAD;

  const elevation = Math.asin(
    Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination) * Math.cos(hourAngle),
  );
  // measured from south, positive towards the west; shift to "from north, clockwise"
  const fromSouth = Math.atan2(
    Math.sin(hourAngle),
    Math.cos(hourAngle) * Math.sin(lat) - Math.tan(declination) * Math.cos(lat),
  );
  return { azimuth: mod(fromSouth / RAD + 180, 360), elevation: elevation / RAD };
}

/**
 * Unit vector pointing from the city towards a sky position.
 * World axes: +x is east, -z is north, +y is up (the camera looks from the south-east).
 */
export function skyDirection({ azimuth, elevation }: SunPosition, target = new THREE.Vector3()): THREE.Vector3 {
  const az = azimuth * RAD;
  const el = elevation * RAD;
  return target.set(Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az));
}
