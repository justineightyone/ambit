import { afterEach, describe, expect, it, vi } from 'vitest';
import { areDeveloperFeaturesEnabled, getEffectiveSystemPrompts } from '../settingsUtils';
import type { AppSettings } from '../../types';

const createAiSettings = (): Pick<AppSettings, 'devMode' | 'systemPrompts'> => ({
    devMode: true,
    systemPrompts: {
        analyze: 'custom prompt',
    },
});

describe('settingsUtils', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('disables developer features in production even when persisted devMode is true', () => {
        vi.stubEnv('DEV', false);

        expect(areDeveloperFeaturesEnabled({ devMode: true })).toBe(false);
    });

    it('honors settings.devMode in dev builds', () => {
        vi.stubEnv('DEV', true);

        expect(areDeveloperFeaturesEnabled({ devMode: true })).toBe(true);
        expect(areDeveloperFeaturesEnabled({ devMode: false })).toBe(false);
    });

    it('uses default AI config in production despite persisted overrides', () => {
        vi.stubEnv('DEV', false);
        const settings = createAiSettings();

        expect(getEffectiveSystemPrompts(settings)).toBeUndefined();
    });

    it('honors persisted system prompt overrides in developer mode', () => {
        vi.stubEnv('DEV', true);
        const settings = createAiSettings();

        expect(getEffectiveSystemPrompts(settings)).toEqual({ analyze: 'custom prompt' });
    });
});
