import * as React from 'react';
import { FlaskConical, Cpu, RefreshCw, Eye } from 'lucide-react';
import { AppSettings } from '../../../types';
import { useToast } from '../../../hooks/useToast';
import { verifyLocalEndpoint, DEFAULT_LOCAL_AI_BASE_URL } from '../../../services/localAiService';

interface TabProps {
    settings: AppSettings;
    setSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
}

const selectClassName =
    'w-full rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm text-gray-700 outline-none transition-colors focus:border-amethyst-500 dark:border-white/10 dark:bg-black/20 dark:text-gray-300';

export const IntelligenceTab: React.FC<TabProps> = React.memo(({ settings, setSettings }) => {
    const { addToast } = useToast();
    const [localModels, setLocalModels] = React.useState<string[]>([]);
    const [isConnecting, setIsConnecting] = React.useState(false);
    const [localStatus, setLocalStatus] = React.useState<'idle' | 'success' | 'error'>('idle');
    const [localError, setLocalError] = React.useState<string | null>(null);
    // Dedicated input state: deriving the field from settings with a || fallback
    // made it impossible to clear (every deletion snapped back to the default).
    const [baseUrlInput, setBaseUrlInput] = React.useState(settings.localAiBaseUrl ?? DEFAULT_LOCAL_AI_BASE_URL);

    const handleBaseUrlChange = (value: string) => {
        setBaseUrlInput(value);
        setSettings((prev) => ({ ...prev, localAiBaseUrl: value }));
    };

    const connectLocalServer = React.useCallback(
        async (baseUrl: string, silent = false) => {
            setIsConnecting(true);
            setLocalError(null);
            const result = await verifyLocalEndpoint(baseUrl);
            setIsConnecting(false);
            if (result.valid) {
                setLocalStatus('success');
                setLocalModels(result.models);
                if (!silent) {
                    addToast(`Connected — ${result.models.length} model${result.models.length === 1 ? '' : 's'} available`, 'success');
                }
            } else {
                setLocalStatus('error');
                setLocalModels([]);
                setLocalError(result.error || 'Connection failed');
                if (!silent) {
                    addToast(result.error || 'Connection failed', 'error');
                }
            }
        },
        [addToast]
    );

    // Auto-connect once when the tab opens with AI enabled
    const hasAutoConnected = React.useRef(false);
    React.useEffect(() => {
        if (settings.enableAI && !hasAutoConnected.current) {
            hasAutoConnected.current = true;
            void connectLocalServer(baseUrlInput, true);
        }
    }, [settings.enableAI, baseUrlInput, connectLocalServer]);

    const handleAIToggle = () => {
        const newValue = !settings.enableAI;
        setSettings((prev) => ({ ...prev, enableAI: newValue }));
        addToast(newValue ? 'AI features enabled' : 'AI features disabled', 'success');
    };

    const renderModelOptions = (current: string | undefined, includeInherit: boolean) => {
        const options = [...localModels];
        if (current && !options.includes(current)) options.unshift(current);
        return (
            <>
                {includeInherit && (
                    <option value="" className="dark:bg-zinc-900">
                        Same as text model
                    </option>
                )}
                {!includeInherit && !current && (
                    <option value="" className="dark:bg-zinc-900">
                        Select a model…
                    </option>
                )}
                {options.map((id) => (
                    <option key={id} value={id} className="dark:bg-zinc-900">
                        {id}
                    </option>
                ))}
            </>
        );
    };

    return (
        <div className="space-y-6 max-w-2xl">
            <section className="bg-white dark:bg-white/5 border border-gray-200 dark:border-white/5 rounded-xl p-6 shadow-sm">
                <h4 className="mb-6 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amethyst-600 dark:text-amethyst-300">
                    <FlaskConical className="w-4 h-4" /> Ambit Intelligence
                </h4>

                <div className="space-y-6">
                    <div onClick={handleAIToggle} className="flex items-center justify-between cursor-pointer group">
                        <div className="min-w-0 pr-4">
                            <div className="text-base font-medium text-gray-900 transition-colors group-hover:text-amethyst-600 dark:text-gray-200 dark:group-hover:text-amethyst-300">
                                Enable AI Features
                            </div>
                            <div className="text-sm text-gray-500">
                                Unlocks natural language search, prompt analysis, and metadata recovery using an AI server on your own
                                machine.
                            </div>
                        </div>
                        <button
                            type="button"
                            role="switch"
                            aria-checked={settings.enableAI}
                            aria-label="Enable AI Features"
                            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${settings.enableAI ? 'bg-amethyst-600' : 'bg-gray-200 dark:bg-white/10'}`}
                        >
                            <div
                                className={`absolute top-1 w-5 h-5 bg-white rounded-full shadow-sm transition-all ${settings.enableAI ? 'left-6' : 'left-1'}`}
                            />
                        </button>
                    </div>

                    {settings.enableAI && (
                        <div className="animate-in fade-in duration-150 motion-reduce:animate-none space-y-4">
                            <div>
                                <label className="text-sm font-bold text-gray-900 dark:text-white block mb-2">Server URL</label>
                                <div className="flex gap-2">
                                    <input
                                        type="text"
                                        value={baseUrlInput}
                                        onChange={(e) => handleBaseUrlChange(e.target.value)}
                                        placeholder={DEFAULT_LOCAL_AI_BASE_URL}
                                        spellCheck={false}
                                        className="flex-1 rounded-xl border border-gray-200 bg-gray-50 p-3 font-mono text-sm text-gray-700 outline-none transition-colors focus:border-amethyst-500 dark:border-white/10 dark:bg-black/20 dark:text-gray-300"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => connectLocalServer(baseUrlInput)}
                                        disabled={isConnecting}
                                        className="px-4 rounded-xl bg-amethyst-600 hover:bg-amethyst-500 text-white text-sm font-medium transition-colors disabled:opacity-50 flex items-center gap-2"
                                    >
                                        <RefreshCw className={`w-4 h-4 ${isConnecting ? 'animate-spin' : ''}`} />
                                        {isConnecting ? 'Connecting…' : 'Connect'}
                                    </button>
                                </div>
                                <p className="text-[10px] text-gray-500 mt-2 ml-1">
                                    Any OpenAI-compatible server: Ollama (http://localhost:11434/v1), LM Studio (http://localhost:1234/v1),
                                    llama.cpp, vLLM.
                                </p>
                                {localStatus === 'error' && localError && <p className="text-xs text-red-500 mt-2 ml-1">{localError}</p>}
                                {localStatus === 'success' && (
                                    <p className="text-xs text-amethyst-600 dark:text-amethyst-300 mt-2 ml-1">
                                        Connected — {localModels.length} model{localModels.length === 1 ? '' : 's'} available.
                                    </p>
                                )}
                            </div>

                            <div>
                                <label className="text-sm font-bold text-gray-900 dark:text-white block mb-2 flex items-center gap-2">
                                    <Cpu className="w-4 h-4 text-gray-400" /> Text Model
                                </label>
                                <select
                                    value={settings.localAiModel || ''}
                                    onChange={(e) => {
                                        setSettings((prev) => ({ ...prev, localAiModel: e.target.value }));
                                        if (e.target.value) addToast(`Text model set to ${e.target.value}`, 'success');
                                    }}
                                    className={selectClassName}
                                >
                                    {renderModelOptions(settings.localAiModel, false)}
                                </select>
                                <p className="text-[10px] text-gray-500 mt-2 ml-1">
                                    Used for prompt analysis, variations, titles, and natural language search.
                                </p>
                            </div>

                            <div>
                                <label className="text-sm font-bold text-gray-900 dark:text-white block mb-2 flex items-center gap-2">
                                    <Eye className="w-4 h-4 text-gray-400" /> Vision Model
                                </label>
                                <select
                                    value={settings.localAiVisionModel || ''}
                                    onChange={(e) => {
                                        setSettings((prev) => ({ ...prev, localAiVisionModel: e.target.value || undefined }));
                                        if (e.target.value) addToast(`Vision model set to ${e.target.value}`, 'success');
                                    }}
                                    className={selectClassName}
                                >
                                    {renderModelOptions(settings.localAiVisionModel, true)}
                                </select>
                                <p className="text-[10px] text-gray-500 mt-2 ml-1">
                                    Used for image-based prompt recovery. Pick a vision-capable model (e.g. a LLaVA/JoyCaption, Gemma 3 or
                                    GLM-V variant).
                                </p>
                            </div>

                            <p className="text-xs text-gray-500 mt-2">
                                Everything runs on your own machine. No data ever leaves your computer.
                            </p>
                        </div>
                    )}
                </div>
            </section>
        </div>
    );
});
