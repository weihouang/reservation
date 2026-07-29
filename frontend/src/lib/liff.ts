import liff from '@line/liff';

const LIFF_ID = import.meta.env.VITE_LIFF_ID;

export async function initLiff(): Promise<boolean> {
  if (!LIFF_ID) {
    console.warn('VITE_LIFF_ID is not set — running in dev mode without LIFF');
    return false;
  }
  try {
    await liff.init({ liffId: LIFF_ID });
    return true;
  } catch (err) {
    console.error('LIFF init failed:', err);
    return false;
  }
}

export { liff };
