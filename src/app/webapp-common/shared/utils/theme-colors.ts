/**
 * Reads every `--color-*` CSS custom property resolved on `document.body`, keyed without the
 * `--color-` prefix. Bridges the SCSS design-system tokens to canvas renderers (Plotly /
 * Chart.js) that cannot consume `var(--color-…)`. Call it *after* the theme class is applied.
 */
export function getAllThemeColors(): Record<string, string> {
  const res: Record<string, string> = {};
  if ('computedStyleMap' in document.body) {
    const styles = document.body.computedStyleMap();
    styles.forEach((val, key) => {
      if (key.startsWith('--color')) {
        res[key.replace('--color-', '')] = val.toString();
      }
    });
  } else {
    const styles = getComputedStyle(document.body);
    Array.from(styles).forEach(propertyName => {
      if (propertyName.startsWith('--color')) {
        res[propertyName.replace('--color-', '')] = styles.getPropertyValue(propertyName);
      }
    });
  }
  return res;
}
