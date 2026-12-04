/** Non-Android bundled Adhan assets (Android plays directly from `res/raw` without Metro duplication). */
export const MUADHIN_BUNDLED_ASSETS: Record<string, number | undefined> = {
  makkah: require('../../assets/sounds/adhan_makkah.mp3') as number,
  abdulbasit: require('../../assets/sounds/adhan_abdulbasit.mp3') as number,
  alafasy: require('../../assets/sounds/adhan_alafasy.mp3') as number,
  qatami: require('../../assets/sounds/adhan_qatami.mp3') as number,
  fajr: require('../../assets/sounds/adhan_fajr.mp3') as number,
  zahrani: require('../../assets/sounds/adhan_zahrani.mp3') as number,
};
