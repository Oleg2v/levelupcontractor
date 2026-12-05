/** Pass a submitted address to the planner in the same tab, without putting it in a URL. */
const key = 'lot:entry-address';
const lifetime = 60_000;

export function queueLotAddress(value: string): void {
  const address = value.trim();
  try {
    if (address && address.length <= 220) {
      sessionStorage.setItem(key, JSON.stringify({ address, expires: Date.now() + lifetime }));
    } else {
      sessionStorage.removeItem(key);
    }
  } catch { /* With storage disabled, the link still opens the planner. */ }
}

export function takeLotAddress(): string {
  try {
    const item = sessionStorage.getItem(key);
    if (!item) return '';
    sessionStorage.removeItem(key);
    const { address, expires } = JSON.parse(item);
    const now = Date.now();
    if (typeof address === 'string' && address.length <= 220 &&
        typeof expires === 'number' && expires > now && expires <= now + lifetime) return address.trim();
  } catch { /* Invalid or inaccessible tab state leaves the usual address field. */ }
  return '';
}
