// Test shim: the store's React hooks are not used by the logic under test.
export const useState = (v: any) => [typeof v === 'function' ? v() : v, () => {}];
export const useEffect = () => {};
