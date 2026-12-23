import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { AppSettings, AppSettingsUpdate } from '../types';
import { appRepository } from '../services/repository';
import { requestLibraryFolderGrant, revokeLibraryGrant, waitForLibraryGrants } from '../services/assetScope';
import { isBrowserMockMode } from '../services/runtime';
import { createDefaultAppSettings } from '../constants/defaultSettings';
import { getEffectiveMaskedKeywords } from '../utils/maskingUtils';
import { settingsPersistenceCoordinator, type SettingsPersistencePermit } from '../utils/settingsPersistenceCoordinator';

type SettingsInitializationStatus = 'loading' | 'ready' | 'failed';
export type PrivacyMaskIndexStatus = 'pending' | 'ready' | 'failed';

// Fork (local-ai): keys that settings files from builds with a cloud AI provider can still
// carry. They are dropped on load and the cleaned settings are saved back.
const RETIRED_SETTING_KEYS = ['googleGeminiApiKey', 'aiProvider', 'aiModel', 'aiThinkingMode'] as const;

const removeRetiredSettings = (settings: AppSettings): boolean => {
    const record = settings as unknown as Record<string, unknown>;
    let removed = false;
    for (const key of RETIRED_SETTING_KEYS) {
        if (key in record) {
            delete record[key];
            removed = true;
        }
    }
    return removed;
};

const normalizePrivacyKeywords = (keywords: string[]): string =>
    keywords
        .map((keyword) => keyword.trim().toLowerCase())
        .filter(Boolean)
        .sort()
        .join('\u001f');

interface SettingsState {
    settings: AppSettings;
    privacyEnabled: boolean;
    privacyMaskIndexStatus: PrivacyMaskIndexStatus;
    privacyMaskIndexError: string | null;
    privacyMaskIndexRetryToken: number;
    initializationStatus: SettingsInitializationStatus;
    isLoaded: boolean;

    // Actions
    setSettings: (settings: AppSettingsUpdate) => void;
    rollbackSettings: (permit: SettingsPersistencePermit, settings: AppSettingsUpdate) => AppSettings | null;
    setPrivacyEnabled: (enabled: boolean) => void;
    setPrivacyMaskIndexState: (status: PrivacyMaskIndexStatus, error?: string | null) => void;
    retryPrivacyMaskIndex: () => void;
    flushSettings: (settingsOverride?: AppSettings) => Promise<void>;
    cancelPendingSave: () => void;
    updateFolderLastScanned: (id: string, timestamp: number) => void;
    initialize: () => Promise<void>;
}

const DEFAULT_SETTINGS = createDefaultAppSettings();

// Debounce timer for auto-save
let saveTimeout: NodeJS.Timeout | null = null;
let initializePromise: Promise<void> | null = null;

const persistSettings = async (settings: AppSettings): Promise<void> => {
    await appRepository.update((appState) => ({
        ...appState,
        settings: {
            ...settings,
            invokeSyncBoards: settings.invokeSyncBoards !== false,
            syncBoardsToCollections: settings.invokeSyncBoards !== false,
        },
    }));
};

export const useSettingsStore = create<SettingsState>()(
    devtools(
        (set, get) => ({
            settings: DEFAULT_SETTINGS,
            privacyEnabled: true,
            privacyMaskIndexStatus: 'pending',
            privacyMaskIndexError: null,
            privacyMaskIndexRetryToken: 0,
            initializationStatus: 'loading',
            isLoaded: false,

            setSettings: (update) => {
                if (!settingsPersistenceCoordinator.isAccepting()) return;

                const previousSettings = get().settings;
                let nextSettings = previousSettings;

                set((state) => {
                    const newSettings =
                        typeof update === 'function' ? { ...state.settings, ...update(state.settings) } : { ...state.settings, ...update };
                    newSettings.invokeSyncBoards = newSettings.invokeSyncBoards !== false;
                    newSettings.syncBoardsToCollections = newSettings.invokeSyncBoards;
                    nextSettings = newSettings;

                    // Register new folders with Tauri scope immediately if they changed.
                    // Never persist defaults before initialization has loaded the user's state.
                    if (state.initializationStatus === 'ready') {
                        if (saveTimeout) clearTimeout(saveTimeout);
                        // The async body catches and logs its own failures.
                        saveTimeout = setTimeout(
                            () =>
                                void (async () => {
                                    saveTimeout = null;
                                    if (get().initializationStatus !== 'ready') return;
                                    try {
                                        await settingsPersistenceCoordinator.run(() => persistSettings(get().settings));
                                    } catch (e) {
                                        console.error('[SettingsStore] Failed to auto-save settings', e);
                                    }
                                })(),
                            1000
                        );
                    }

                    const privacyKeywordsChanged =
                        normalizePrivacyKeywords(getEffectiveMaskedKeywords(state.settings)) !==
                        normalizePrivacyKeywords(getEffectiveMaskedKeywords(newSettings));
                    return {
                        settings: newSettings,
                        ...(state.privacyEnabled && privacyKeywordsChanged
                            ? {
                                  privacyMaskIndexStatus: 'pending' as const,
                                  privacyMaskIndexError: null,
                              }
                            : {}),
                    };
                });

                // Rust records each added folder (silently when Settings already
                // asked, or when it lies inside a granted folder) and drops the
                // grant of each removed one.
                const oldFolders = new Set(previousSettings.monitoredFolders.map((folder) => folder.path));
                const nextFolders = new Set(nextSettings.monitoredFolders.map((folder) => folder.path));

                nextSettings.monitoredFolders.forEach((folder) => {
                    if (!isBrowserMockMode() && !oldFolders.has(folder.path)) {
                        void requestLibraryFolderGrant(folder.path, 'monitoredFolder').catch((error) =>
                            console.error('[SettingsStore] Failed to register new folder scope:', error)
                        );
                    }
                });
                oldFolders.forEach((path) => {
                    if (!isBrowserMockMode() && !nextFolders.has(path)) {
                        void revokeLibraryGrant(path, 'monitoredFolder').catch((error) =>
                            console.error('[SettingsStore] Failed to revoke removed folder scope:', error)
                        );
                    }
                });

                const oldResourceFolders = new Set(previousSettings.resourceFolders || []);
                const nextResourceFolders = new Set(nextSettings.resourceFolders || []);
                nextResourceFolders.forEach((folder) => {
                    if (!isBrowserMockMode() && !oldResourceFolders.has(folder)) {
                        void requestLibraryFolderGrant(folder, 'resourceFolder').catch((error) =>
                            console.error('[SettingsStore] Failed to register resource folder scope:', error)
                        );
                    }
                });
                oldResourceFolders.forEach((folder) => {
                    if (!isBrowserMockMode() && !nextResourceFolders.has(folder)) {
                        void revokeLibraryGrant(folder, 'resourceFolder').catch((error) =>
                            console.error('[SettingsStore] Failed to revoke removed resource folder scope:', error)
                        );
                    }
                });
                // The InvokeAI and A1111 roots are granted when the user picks or
                // confirms them, not here: these settings commit on every keystroke.
            },

            rollbackSettings: (permit, update) => {
                if (!settingsPersistenceCoordinator.ownsPermit(permit)) return null;

                let restoredSettings: AppSettings | null = null;
                set((state) => {
                    restoredSettings =
                        typeof update === 'function' ? { ...state.settings, ...update(state.settings) } : { ...state.settings, ...update };
                    restoredSettings.invokeSyncBoards = restoredSettings.invokeSyncBoards !== false;
                    restoredSettings.syncBoardsToCollections = restoredSettings.invokeSyncBoards;
                    return { settings: restoredSettings };
                });
                return restoredSettings;
            },

            setPrivacyEnabled: (enabled) =>
                set({
                    privacyEnabled: enabled,
                    privacyMaskIndexStatus: enabled ? 'pending' : 'ready',
                    privacyMaskIndexError: null,
                }),

            setPrivacyMaskIndexState: (status, error = null) =>
                set({
                    privacyMaskIndexStatus: status,
                    privacyMaskIndexError: error,
                }),

            retryPrivacyMaskIndex: () =>
                set((state) => {
                    if (!state.privacyEnabled) return state;
                    return {
                        privacyMaskIndexStatus: 'pending',
                        privacyMaskIndexError: null,
                        privacyMaskIndexRetryToken: state.privacyMaskIndexRetryToken + 1,
                    };
                }),

            flushSettings: async (settingsOverride) => {
                if (saveTimeout) {
                    clearTimeout(saveTimeout);
                    saveTimeout = null;
                }
                if (get().initializationStatus !== 'ready') return;
                await persistSettings(settingsOverride ?? get().settings);
            },

            cancelPendingSave: () => {
                if (!saveTimeout) return;
                clearTimeout(saveTimeout);
                saveTimeout = null;
            },

            updateFolderLastScanned: (id: string, timestamp: number) => {
                get().setSettings((prev) => ({
                    monitoredFolders: prev.monitoredFolders.map((f) =>
                        f.id === id ? { ...f, lastScanned: timestamp, initialScanPending: false, initialScanCancelled: false } : f
                    ),
                }));
            },

            initialize: () => {
                if (get().initializationStatus === 'ready') return Promise.resolve();
                if (initializePromise) return initializePromise;

                set({ initializationStatus: 'loading', isLoaded: false });

                initializePromise = (async () => {
                    try {
                        const state = await appRepository.load();

                        // The app shows the library once settings are loaded. Rust grants
                        // the folders the user granted before at every start; wait for it,
                        // or the first images would load before their folder is readable.
                        await waitForLibraryGrants();

                        if (state.settings) {
                            // Merge with defaults to ensure new settings have defined values
                            // even if user's saved settings file is from an older version
                            const mergedSettings = createDefaultAppSettings(state.settings);

                            // Drop retired AI settings and save, so library.json is cleaned too.
                            if (removeRetiredSettings(mergedSettings)) {
                                try {
                                    await settingsPersistenceCoordinator.run(() =>
                                        appRepository.update((currentState) => ({
                                            ...currentState,
                                            settings: mergedSettings,
                                        }))
                                    );
                                } catch (e) {
                                    console.error('[SettingsStore] Failed to remove retired AI settings from persisted settings:', e);
                                }
                            }

                            // NEW: Enable devMode by default in development environment if not already set
                            if (import.meta.env.DEV && mergedSettings.devMode === undefined) {
                                mergedSettings.devMode = true;
                            }

                            set({
                                settings: mergedSettings,
                                initializationStatus: 'ready',
                                isLoaded: true,
                            });
                        } else {
                            set({
                                initializationStatus: 'ready',
                                isLoaded: true,
                            });
                        }
                    } catch (e) {
                        console.error('[SettingsStore] Failed to load settings', e);
                        set({ initializationStatus: 'failed', isLoaded: false });
                    }
                })().finally(() => {
                    initializePromise = null;
                });

                return initializePromise;
            },
        }),
        { name: 'SettingsStore' }
    )
);
