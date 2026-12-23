import * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '../../../../test/testUtils';
import type { AppSettings } from '../../../../types';
import { IntelligenceTab } from '../IntelligenceTab';

// Fork (local-ai): the tab only configures a local OpenAI-compatible server. There is no cloud
// provider, API key field or cloud model picker to test.

const addToastMock = vi.hoisted(() => vi.fn());
const verifyLocalEndpointMock = vi.hoisted(() => vi.fn());

vi.mock('../../../../hooks/useToast', () => ({
    useToast: () => ({
        addToast: addToastMock,
    }),
}));

vi.mock('../../../../services/localAiService', () => ({
    DEFAULT_LOCAL_AI_BASE_URL: 'http://localhost:11434/v1',
    verifyLocalEndpoint: verifyLocalEndpointMock,
}));

const createSettings = (overrides: Partial<AppSettings> = {}): AppSettings => ({
    hasCompletedOnboarding: true,
    theme: 'dark',
    thumbnailSize: 200,
    confirmDelete: true,
    defaultTheaterMode: false,
    monitoredFolders: [],
    promptMaskingEnabled: true,
    maskedKeywords: [],
    maskingMode: 'blur',
    enableAI: true,
    localAiBaseUrl: 'http://127.0.0.1:1234/v1',
    ...overrides,
});

let latestSettings: AppSettings | null = null;

const Harness = ({ initialSettings }: { initialSettings: AppSettings }) => {
    const [settings, setSettings] = React.useState(initialSettings);
    latestSettings = settings;
    return <IntelligenceTab settings={settings} setSettings={setSettings} />;
};

const getModelSelects = (): [HTMLSelectElement, HTMLSelectElement] => {
    const selects = screen.getAllByRole('combobox') as HTMLSelectElement[];
    expect(selects).toHaveLength(2);
    return [selects[0], selects[1]];
};

const getOptionLabels = (select: HTMLSelectElement): string[] => Array.from(select.options).map((option) => option.textContent ?? '');

describe('IntelligenceTab', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        latestSettings = null;
        verifyLocalEndpointMock.mockResolvedValue({ valid: true, models: ['text-model', 'vision-model'] });
    });

    it('has no cloud provider, API key or cloud wording', async () => {
        render(<Harness initialSettings={createSettings()} />);
        await waitFor(() => expect(verifyLocalEndpointMock).toHaveBeenCalled());

        const text = document.body.textContent ?? '';
        expect(text).not.toMatch(/gemini|google|api key|cloud/i);
        expect(screen.queryByRole('button', { name: /gemini/i })).toBeNull();
        expect(screen.getByText('Everything runs on your own machine. No data ever leaves your computer.')).toBeTruthy();
    });

    it('auto-connects silently to the saved server and lists its models', async () => {
        render(<Harness initialSettings={createSettings()} />);

        await waitFor(() => expect(screen.getByText('Connected — 2 models available.')).toBeTruthy());
        expect(verifyLocalEndpointMock).toHaveBeenCalledWith('http://127.0.0.1:1234/v1');
        expect(addToastMock).not.toHaveBeenCalled();

        const [textSelect, visionSelect] = getModelSelects();
        expect(getOptionLabels(textSelect)).toEqual(['Select a model…', 'text-model', 'vision-model']);
        expect(getOptionLabels(visionSelect)).toEqual(['Same as text model', 'text-model', 'vision-model']);
    });

    it('does not contact the server while AI features are off', () => {
        render(<Harness initialSettings={createSettings({ enableAI: false })} />);

        expect(verifyLocalEndpointMock).not.toHaveBeenCalled();
        expect(screen.queryByText('Server URL')).toBeNull();
    });

    it('toggles AI features and reports the new state', () => {
        render(<Harness initialSettings={createSettings({ enableAI: false })} />);

        fireEvent.click(screen.getByRole('switch', { name: 'Enable AI Features' }));

        expect(latestSettings?.enableAI).toBe(true);
        expect(addToastMock).toHaveBeenCalledWith('AI features enabled', 'success');
    });

    it('saves the chosen text and vision models', async () => {
        render(<Harness initialSettings={createSettings()} />);
        await waitFor(() => expect(screen.getByText('Connected — 2 models available.')).toBeTruthy());

        const [textSelect, visionSelect] = getModelSelects();
        fireEvent.change(textSelect, { target: { value: 'text-model' } });
        fireEvent.change(visionSelect, { target: { value: 'vision-model' } });

        expect(latestSettings?.localAiModel).toBe('text-model');
        expect(latestSettings?.localAiVisionModel).toBe('vision-model');
        expect(addToastMock).toHaveBeenCalledWith('Text model set to text-model', 'success');
        expect(addToastMock).toHaveBeenCalledWith('Vision model set to vision-model', 'success');
    });

    it('reports a server that cannot be reached when Connect is clicked', async () => {
        render(<Harness initialSettings={createSettings()} />);
        await waitFor(() => expect(verifyLocalEndpointMock).toHaveBeenCalledTimes(1));

        verifyLocalEndpointMock.mockResolvedValueOnce({ valid: false, error: 'Cannot reach http://localhost:9/v1.', models: [] });
        fireEvent.change(screen.getByPlaceholderText('http://localhost:11434/v1'), { target: { value: 'http://localhost:9/v1' } });
        fireEvent.click(screen.getByRole('button', { name: /connect/i }));

        await waitFor(() => expect(addToastMock).toHaveBeenCalledWith('Cannot reach http://localhost:9/v1.', 'error'));
        expect(verifyLocalEndpointMock).toHaveBeenLastCalledWith('http://localhost:9/v1');
        expect(latestSettings?.localAiBaseUrl).toBe('http://localhost:9/v1');
        expect(screen.getByText('Cannot reach http://localhost:9/v1.')).toBeTruthy();
    });
});
