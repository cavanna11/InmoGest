import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { THEME_COLORS } from './theme-colors.ts';

const css = readFileSync(fileURLToPath(new URL('../styles/tokens.css', import.meta.url)), 'utf8');
const [light = '', dark = ''] = css.split(":root[data-theme='dark']");

describe('THEME_COLORS', () => {
  it('coincide con el fondo de cada tema', () => {
    expect(light).toContain(`--background: ${THEME_COLORS.light};`);
    expect(dark).toContain(`--background: ${THEME_COLORS.dark};`);
  });
});
