import packages from './survey-packages.json';

// Survey packages use the Okhtyrka coordinate frame. These measurements join their DEM
// and road decks to the corresponding edge of the published Okhtyrka package.
export interface SurveyPackage {
  name: string;
  road: string;
  seam: {
    axis: 'x' | 'z';
    edge: number;
    outward: -1 | 1;
    terrainShift: number;
    roadShift: number;
    /** Measured cross-section of the joining carriageway on the region boundary. */
    profile?: { centre: number; height: number; slope: number };
  };
  datumShift: number;
  start: { x: number; z: number; yaw: number };
}

export const surveyPackages = packages as Readonly<Record<string, SurveyPackage>>;

export function signedSurveyDistance({ seam }: SurveyPackage, x: number, z: number): number {
  return ((seam.axis === 'x' ? x : z) - seam.edge) * seam.outward;
}
