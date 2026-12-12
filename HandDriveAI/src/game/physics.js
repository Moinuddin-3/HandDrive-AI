// Rapier physics (free, open-source). The "compat" build carries its own WASM,
// so there are no extra files to host.
import RAPIER from "@dimforge/rapier3d-compat";

export { RAPIER };

let initPromise = null;
export function initPhysics() {
  if (!initPromise) initPromise = RAPIER.init();
  return initPromise;
}
