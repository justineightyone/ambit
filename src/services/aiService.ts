/**
 * AI service — every AI feature runs against the local OpenAI-compatible
 * server (LM Studio, Ollama, llama.cpp, vLLM) configured in
 * Settings > Intelligence. This fork has no cloud AI provider.
 */
import { useSettingsStore } from '../stores/settingsStore';
import type { FilterState, RecoveryStyle, ImageMetadata } from '../types';
import * as local from './localAiService';
import { DEFAULT_LOCAL_AI_BASE_URL, type LocalAiConfig } from './localAiService';

const getLocalConfig = (): LocalAiConfig => {
    const settings = useSettingsStore.getState().settings;
    return {
        baseUrl: settings?.localAiBaseUrl?.trim() || DEFAULT_LOCAL_AI_BASE_URL,
        model: settings?.localAiModel || '',
        visionModel: settings?.localAiVisionModel || settings?.localAiModel || '',
    };
};

export const analyzePromptAndSuggest = (currentPrompt: string, prompts?: Record<string, string>): Promise<string> =>
    local.analyzePromptAndSuggest(currentPrompt, getLocalConfig(), prompts);

export const generatePromptVariations = (currentPrompt: string, prompts?: Record<string, string>): Promise<string[]> =>
    local.generatePromptVariations(currentPrompt, getLocalConfig(), prompts);

export const generateTitleFromPrompt = (promptText: string, prompts?: Record<string, string>): Promise<string> =>
    local.generateTitleFromPrompt(promptText, getLocalConfig(), prompts);

export const generateFiltersFromQuery = (query: string, prompts?: Record<string, string>): Promise<Partial<FilterState>> =>
    local.generateFiltersFromQuery(query, getLocalConfig(), prompts);

export const recoverImageMetadata = (
    base64Image: string,
    style: RecoveryStyle,
    prompts?: Record<string, string>
): Promise<Partial<ImageMetadata>> => local.recoverImageMetadata(base64Image, style, getLocalConfig(), prompts);
