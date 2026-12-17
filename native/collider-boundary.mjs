// COLLIDE-1/2: course boundaries, the edge of the flyable corridor. They may stand above the picture;
// they are reported apart (not counted as invisible walls) and never retired. Pure data.
const boundaryIds=/^(abyss-wall-|abyss-corridor-roof|abyss-dome-approach-roof|archive-(back|reading|court|egress|cooling)-wall|archive-vault-bend|archive-egress-collar|duo-entry|runway-entry|gate-terminal$|intake-drumyard$)/;
export const boundary=(b)=>b.boundary===true||boundaryIds.test(b.id??'');
