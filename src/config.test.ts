import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { DEFAULT_CONFIG, connectTabs, isLocalStudio, parseConfig } from './config';

describe('instance config', () => {
  it('falls back to the defaults for anything missing or malformed', () => {
    expect(parseConfig(null)).toEqual(DEFAULT_CONFIG);
    expect(parseConfig({ features: { byoKey: 'no' }, defaultLanguage: 'fr', instanceName: '  ' })).toEqual(DEFAULT_CONFIG);
  });

  it('features.byoKey=false hides the API key option', () => {
    const c = parseConfig({ instanceName: 'Liceo Musicale', defaultLanguage: 'it', features: { byoKey: false }, collabServer: { relay: 'wss://music.school/collab', signaling: ['wss://music.school/signal', 3] } });
    expect(connectTabs(c.features)).toEqual(['desktop', 'cli']);
    expect(connectTabs(DEFAULT_CONFIG.features)).toEqual(['desktop', 'cli', 'key']);
    expect(connectTabs(DEFAULT_CONFIG.features, true)).toEqual(['remote', 'desktop', 'cli', 'key']);
    expect(parseConfig({ remoteMcp: true }).remoteMcp).toBe(true);
    expect(parseConfig({ remoteMcp: 'yes' }).remoteMcp).toBe(false);
    expect(c).toMatchObject({ instanceName: 'Liceo Musicale', defaultLanguage: 'it', collabServer: { relay: 'wss://music.school/collab', signaling: ['wss://music.school/signal'] } });
  });

  it('ships an account-free MonkeyMoa Studio config that hides the AI / collaboration extras', () => {
    const shipped = parseConfig(JSON.parse(readFileSync(new URL('../public/config.json', import.meta.url), 'utf8')));
    expect(shipped).toMatchObject({ instanceName: 'MonkeyMoa Studio', defaultLanguage: 'en', features: { byoKey: false, plugins: false, collab: false }, remoteMcp: false });
    expect(isLocalStudio(shipped)).toBe(true);
    expect(isLocalStudio(DEFAULT_CONFIG)).toBe(false);
    expect(isLocalStudio(parseConfig({ features: { byoKey: false, collab: false }, remoteMcp: true }))).toBe(false);
  });
});
