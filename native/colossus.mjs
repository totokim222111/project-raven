// Machines larger than the shadow map that follows the pilot. Each tells the moving-shadow pass (quay-skin.mjs) where it
// stands and how far its legs reach: {on, x, z, reach}. The map then opens wide enough to hold the two of them.
export const colossi=new Set();
