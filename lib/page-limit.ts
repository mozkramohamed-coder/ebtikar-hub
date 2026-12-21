export const pageLimit = (v: string | undefined, def = 50) => Math.min(5000, Math.max(def, Math.floor(Number(v)) || def));
