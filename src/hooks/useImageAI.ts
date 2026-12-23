import { useState } from 'react';

/**
 * Turns a local AI error into a user-facing message. The local AI service already
 * writes readable messages (server unreachable, timed out, no model selected), so
 * those are shown as they are.
 */
function parseAiError(error: unknown): string {
    const msg = error instanceof Error ? error.message : String(error);
    const lowerMsg = msg.toLowerCase();

    if (lowerMsg.includes('local ai') || lowerMsg.includes('local model')) {
        return msg;
    }
    if (lowerMsg.includes('network') || lowerMsg.includes('fetch')) {
        return 'Cannot reach the local AI server. Check that it is running.';
    }

    return 'AI request failed. Please try again.';
}

interface UseImageAIOptions {
    enableAI?: boolean;
    prompts?: Record<string, string>; // System prompt overrides
    onError?: (message: string) => void;
}

export const useImageAI = ({ enableAI, prompts, onError }: UseImageAIOptions) => {
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [modalOpen, setModalOpen] = useState(false);
    const [modalType, setModalType] = useState<'analysis' | 'variations'>('analysis');
    const [result, setResult] = useState<string | string[] | null>(null);

    const analyzePrompt = async (prompt: string, onOpenSettings: () => void) => {
        if (!enableAI) {
            onOpenSettings();
            return;
        }

        setIsAnalyzing(true);
        try {
            const { analyzePromptAndSuggest } = await import('../services/aiService');
            const insight = await analyzePromptAndSuggest(prompt, prompts);
            setResult(insight);
            setModalType('analysis');
            setModalOpen(true);
        } catch (e) {
            console.error('AI Analysis Error:', e);
            onError?.(parseAiError(e));
        } finally {
            setIsAnalyzing(false);
        }
    };

    const generateVariations = async (prompt: string, onOpenSettings: () => void) => {
        if (!enableAI) {
            onOpenSettings();
            return;
        }

        setIsAnalyzing(true);
        try {
            const { generatePromptVariations } = await import('../services/aiService');
            const vars = await generatePromptVariations(prompt, prompts);
            setResult(vars);
            setModalType('variations');
            setModalOpen(true);
        } catch (e) {
            console.error('AI Variations Error:', e);
            onError?.(parseAiError(e));
        } finally {
            setIsAnalyzing(false);
        }
    };

    const closeModal = () => setModalOpen(false);
    const openModal = () => {
        if (result) setModalOpen(true);
    };

    return {
        isAnalyzing,
        modalOpen,
        modalType,
        result,
        analyzePrompt,
        generateVariations,
        closeModal,
        openModal,
    };
};
