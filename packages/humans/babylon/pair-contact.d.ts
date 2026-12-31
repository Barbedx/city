export type ContactKind = 'handshake' | 'highFive' | 'hug' | 'linked';
export const contactSeconds: number;
interface Palm {
  left: boolean;
  x: number;
  y: number;
  z: number;
  weight: number;
  exact: true;
}
export function pairContact(
  kind: ContactKind,
  seconds: number,
  height: number,
  otherHeight: number,
  x: number,
  y: number,
  z: number,
  first: boolean,
): { forward: number; lateral: number; target: Palm; secondTarget?: Palm };
