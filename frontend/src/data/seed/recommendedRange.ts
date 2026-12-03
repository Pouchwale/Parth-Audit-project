// THE RECOMMENDED RANGE PRINTED AT THE TOP OF A TEMPERATURE RECORD IS THE RANGE ITS READINGS ARE JUDGED AGAINST (the owner,
// 3-Dec-2026: "this kind of line is written at the top of the format qc 40 a, b, and c, read that line and fill the whole form
// automatically with this range"). F-QC-40.A, F-QC-40.B and F-QC-40.C each print such a line; the readings' nominal, min and max
// are read from it here, so the printed words and the limits the record judges by cannot disagree.

/** A recommended range read from a printed line: its nominal value, and the lowest and highest it allows (nominal ± tolerance). */
export interface RecommendedBand {
  nominal: number;
  min: number;
  max: number;
}

/**
 * Every "nominal ± tolerance" in a printed line, in the order the line prints them: "25°C ± 2°C / 45 ± 5%" gives 25 ± 2 then
 * 45 ± 5. Anything else in the line (its words, its units) is ignored.
 */
export function recommendedBands(line: string): RecommendedBand[] {
  const out: RecommendedBand[] = [];
  for (const m of line.matchAll(/(\d+(?:\.\d+)?)\s*°?\s*[CS%]?\s*±\s*(\d+(?:\.\d+)?)/g)) {
    const nominal = Number(m[1]);
    const tolerance = Number(m[2]);
    out.push({ nominal, min: Math.round((nominal - tolerance) * 100) / 100, max: Math.round((nominal + tolerance) * 100) / 100 });
  }
  return out;
}

/** F-QC-40.A: the printing area's, the ink kitchen's or the ware house's temperature and humidity (25°C ± 2°C, 45 ± 5%). */
export const RECOMMENDED_40A = "RECOMMENDED TEMPERATURE & HUMIDITY : 25°C ± 2°C / 45 ± 5%";
/** F-QC-40.B: the sleeve division's temperature (28°C ± 2°C). */
export const RECOMMENDED_40B = "RECOMMENDED TEMPERATURE : SLEEVE DIVISION 28°C ± 2°C";
/** F-QC-40.C: the hot room's temperature (45°C ± 2°C). */
export const RECOMMENDED_40C = "RECOMMENDED TEMPERATURE : HOT ROOM 45°C ± 2°C";
