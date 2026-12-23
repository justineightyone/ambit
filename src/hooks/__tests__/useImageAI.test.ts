import { renderHook, act, waitFor } from '../../test/testUtils';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useImageAI } from '../useImageAI';

// --- Mocks ---
const mockAnalyze = vi.fn().mockResolvedValue('Suggested prompt');
const mockVariations = vi.fn().mockResolvedValue(['Var 1', 'Var 2']);

vi.mock('../../services/aiService', () => ({
    analyzePromptAndSuggest: (...args: unknown[]) => mockAnalyze(...args),
    generatePromptVariations: (...args: unknown[]) => mockVariations(...args),
}));

describe('useImageAI', () => {
    const mockOnOpenSettings = vi.fn();

    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('should call analyzePromptAndSuggest when AI is enabled', async () => {
        const { result } = renderHook(() => useImageAI({ enableAI: true }));

        await act(async () => {
            await result.current.analyzePrompt('a cat', mockOnOpenSettings);
        });

        expect(mockAnalyze).toHaveBeenCalledWith('a cat', undefined);
        expect(result.current.result).toBe('Suggested prompt');
        expect(result.current.modalOpen).toBe(true);
        expect(result.current.modalType).toBe('analysis');
    });

    it('should handle variations correctly', async () => {
        const { result } = renderHook(() => useImageAI({ enableAI: true }));

        await act(async () => {
            await result.current.generateVariations('a cat', mockOnOpenSettings);
        });

        expect(mockVariations).toHaveBeenCalledWith('a cat', undefined);
        expect(result.current.result).toEqual(['Var 1', 'Var 2']);
        expect(result.current.modalType).toBe('variations');
    });

    it('forwards system prompt overrides to image AI requests', async () => {
        const prompts = { ANALYZE: 'custom analysis prompt' };
        const { result } = renderHook(() => useImageAI({ enableAI: true, prompts }));

        await act(async () => {
            await result.current.analyzePrompt('a cat', mockOnOpenSettings);
        });

        expect(mockAnalyze).toHaveBeenCalledWith('a cat', prompts);
    });

    it('should handle loading state', async () => {
        let resolvePromise: (val: string) => void;
        mockAnalyze.mockReturnValue(
            new Promise((resolve) => {
                resolvePromise = resolve;
            })
        );

        const { result } = renderHook(() => useImageAI({ enableAI: true }));

        act(() => {
            result.current.analyzePrompt('a cat', mockOnOpenSettings);
        });

        expect(result.current.isAnalyzing).toBe(true);

        await act(async () => {
            resolvePromise!('done');
        });

        expect(result.current.isAnalyzing).toBe(false);
    });

    it('opens settings when AI is disabled', async () => {
        const { result } = renderHook(() => useImageAI({ enableAI: false }));

        await act(async () => result.current.analyzePrompt('a cat', mockOnOpenSettings));

        expect(mockOnOpenSettings).toHaveBeenCalled();
        expect(mockAnalyze).not.toHaveBeenCalled();
    });

    it('opens settings before generating variations when AI is disabled', async () => {
        const { result } = renderHook(() => useImageAI({ enableAI: false }));

        await act(async () => result.current.generateVariations('a cat', mockOnOpenSettings));

        expect(mockOnOpenSettings).toHaveBeenCalled();
        expect(mockVariations).not.toHaveBeenCalled();
    });

    it.each([
        [
            'Cannot reach local AI server at http://localhost:1234/v1. Is it running?',
            'Cannot reach local AI server at http://localhost:1234/v1. Is it running?',
        ],
        ['No local model selected. Pick one in Settings > Intelligence.', 'No local model selected. Pick one in Settings > Intelligence.'],
        ['network unavailable', 'Cannot reach the local AI server. Check that it is running.'],
        ['fetch rejected', 'Cannot reach the local AI server. Check that it is running.'],
        ['unexpected failure', 'AI request failed. Please try again.'],
    ])('maps analysis error %s to a useful message', async (message, expected) => {
        const onError = vi.fn();
        mockAnalyze.mockRejectedValueOnce(new Error(message));
        const { result } = renderHook(() => useImageAI({ enableAI: true, onError }));

        await act(async () => result.current.analyzePrompt('a cat', mockOnOpenSettings));

        expect(onError).toHaveBeenCalledWith(expected);
        expect(result.current.isAnalyzing).toBe(false);
        expect(result.current.modalOpen).toBe(false);
    });

    it('stringifies non-Error failures and tolerates an omitted error callback', async () => {
        mockAnalyze.mockRejectedValueOnce('network unavailable');
        const onError = vi.fn();
        const first = renderHook(() => useImageAI({ enableAI: true, onError }));
        await act(async () => first.result.current.analyzePrompt('a cat', mockOnOpenSettings));
        expect(onError).toHaveBeenCalledWith('Cannot reach the local AI server. Check that it is running.');
        first.unmount();

        mockAnalyze.mockRejectedValueOnce(new Error('unknown'));
        const second = renderHook(() => useImageAI({ enableAI: true }));
        await act(async () => second.result.current.analyzePrompt('a cat', mockOnOpenSettings));
        expect(second.result.current.isAnalyzing).toBe(false);
    });

    it('reports variation failures and resets their loading state', async () => {
        const onError = vi.fn();
        mockVariations.mockRejectedValueOnce(new Error('Local AI server returned an empty response.'));
        const { result } = renderHook(() => useImageAI({ enableAI: true, onError }));

        await act(async () => result.current.generateVariations('a cat', mockOnOpenSettings));

        expect(onError).toHaveBeenCalledWith('Local AI server returned an empty response.');
        expect(result.current.isAnalyzing).toBe(false);
    });

    it('closes and reopens a populated modal but does not open an empty modal', async () => {
        const empty = renderHook(() => useImageAI({ enableAI: true }));
        act(() => empty.result.current.openModal());
        expect(empty.result.current.modalOpen).toBe(false);
        empty.unmount();

        const populated = renderHook(() => useImageAI({ enableAI: true }));
        await act(async () => populated.result.current.analyzePrompt('a cat', mockOnOpenSettings));
        act(() => populated.result.current.closeModal());
        expect(populated.result.current.modalOpen).toBe(false);
        act(() => populated.result.current.openModal());
        expect(populated.result.current.modalOpen).toBe(true);
    });
});
