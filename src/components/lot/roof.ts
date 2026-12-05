/** The rendered gable roof projects beyond the Studio floor slab, in feet. */
export const roofOverhang = .42;
export const roofSlope = .21;
export const roofThickness = .28;

export function roofFootprint(slab:{width:number; depth:number}) {
  return {
    width:slab.width + 2*roofOverhang,
    depth:slab.depth + 2*roofOverhang + roofThickness*Math.sin(Math.atan(roofSlope)),
  };
}
