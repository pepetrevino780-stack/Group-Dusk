// The two OFL fonts (section 12.1), loaded as single files so the build ships exactly two
// font files: DSEG7 Classic Bold (timing-board digits) and Russo One (display text).
import dsegUrl from 'dseg/fonts/DSEG7-Classic/DSEG7Classic-Bold.woff2?url';
import russoUrl from '@fontsource/russo-one/files/russo-one-latin-400-normal.woff2?url';

let loading: Promise<void> | null = null;

/** Never rejects: a missing font only falls back to the CSS fallback stack. */
export function loadFonts(): Promise<void> {
  if (!loading) {
    loading = (async () => {
      try {
        const faces = [new FontFace('DSEG7', `url(${dsegUrl})`, { weight: '700' }), new FontFace('Russo One', `url(${russoUrl})`)];
        await Promise.all(
          faces.map(async (f) => {
            await f.load();
            document.fonts.add(f);
          }),
        );
      } catch (e: unknown) {
        console.warn('font load failed', e);
      }
    })();
  }
  return loading;
}
