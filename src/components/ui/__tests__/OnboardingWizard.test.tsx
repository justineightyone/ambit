import * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '../../../test/testUtils';
import { DEFAULT_APP_SETTINGS } from '../../../constants/defaultSettings';
import type { AppSettings } from '../../../types';
import { OnboardingWizard } from '../OnboardingWizard';

const mocks = vi.hoisted(() => ({
    addToast: vi.fn(),
    state: {
        settings: null as unknown as AppSettings,
    },
}));

vi.mock('framer-motion', () => {
    type MotionDivProps = React.HTMLAttributes<HTMLDivElement> & {
        initial?: unknown;
        animate?: unknown;
        exit?: unknown;
        transition?: unknown;
        onAnimationComplete?: () => void;
    };
    type MotionButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
        whileHover?: unknown;
    };
    type MotionSpanProps = React.HTMLAttributes<HTMLSpanElement> & {
        animate?: unknown;
    };

    const MotionDiv = ({
        initial,
        animate: _animate,
        exit: _exit,
        transition: _transition,
        onAnimationComplete,
        ...props
    }: MotionDivProps) => {
        const initialY = typeof initial === 'object' && initial !== null && 'y' in initial ? (initial as { y?: unknown }).y : undefined;

        React.useEffect(() => {
            onAnimationComplete?.();
        }, [onAnimationComplete]);

        return <div data-motion-initial-y={typeof initialY === 'number' ? initialY : undefined} {...props} />;
    };
    const MotionButton = ({ whileHover: _whileHover, ...props }: MotionButtonProps) => <button {...props} />;
    const MotionSpan = ({ animate: _animate, ...props }: MotionSpanProps) => <span {...props} />;

    return {
        AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
        motion: {
            button: MotionButton,
            div: MotionDiv,
            span: MotionSpan,
        },
    };
});

vi.mock('../../../hooks/useToast', () => ({
    useToast: () => ({ addToast: mocks.addToast }),
}));

vi.mock('../../../stores/settingsStore', () => ({
    useSettingsStore: (selector: (state: { settings: AppSettings }) => unknown) => selector({ ...mocks.state }),
}));

const renderWizard = (mode: 'firstRun' | 'replay' = 'firstRun') => {
    const onComplete = vi.fn();
    const onOpenSettings = vi.fn();
    const onClose = vi.fn();

    const result = render(
        <OnboardingWizard
            isOpen={true}
            mode={mode}
            onComplete={onComplete}
            onClose={mode === 'replay' ? onClose : undefined}
            onOpenSettings={onOpenSettings}
        />
    );

    return { onComplete, onOpenSettings, onClose, unmount: result.unmount };
};

const continueToIntelligence = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
};

describe('OnboardingWizard', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.unstubAllEnvs();
        mocks.state.settings = { ...DEFAULT_APP_SETTINGS };
    });

    it('renders a labelled modal with announced progress and focuses the current heading', () => {
        renderWizard();

        expect(screen.getByRole('dialog').getAttribute('aria-modal')).toBe('true');
        expect(screen.getByRole('list', { name: 'Onboarding progress' })).not.toBeNull();

        const heading = screen.getByRole('heading', { name: 'Organize your AI image library' });
        expect(document.activeElement).toBe(heading);
        expect(screen.getByText('Welcome').closest('li')?.getAttribute('aria-current')).toBe('step');
    });

    it('clips animated step overflow while retaining vertical scrolling', () => {
        renderWizard();

        const scrollRegion = screen.getByTestId('onboarding-step-scroll-region');
        expect(scrollRegion.className).toContain('overflow-x-hidden');
        expect(scrollRegion.className).toContain('overflow-y-auto');
    });

    it('keeps forward and reverse tab navigation inside the dialog', () => {
        renderWizard();
        fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

        const heading = screen.getByRole('heading', { name: 'Connect your generators' });
        const firstControl = screen.getByText('InvokeAI').closest('button');
        const lastControl = screen.getByRole('button', { name: 'Continue' });
        expect(firstControl).not.toBeNull();
        if (!firstControl) throw new Error('InvokeAI setup button not found');

        heading.focus();
        fireEvent.keyDown(heading, { key: 'Tab' });
        expect(document.activeElement).toBe(firstControl);

        heading.focus();
        fireEvent.keyDown(heading, { key: 'Tab', shiftKey: true });
        expect(document.activeElement).toBe(lastControl);

        lastControl.focus();
        fireEvent.keyDown(lastControl, { key: 'Tab' });
        expect(document.activeElement).toBe(firstControl);

        firstControl.focus();
        fireEvent.keyDown(firstControl, { key: 'Tab', shiftKey: true });
        expect(document.activeElement).toBe(lastControl);
    });

    it('exposes visible generator actions and routes generic folders to Connections', () => {
        const { onOpenSettings } = renderWizard();
        fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

        expect(screen.getAllByText('Set up →')).toHaveLength(3);
        fireEvent.click(screen.getByRole('button', { name: 'Add another image folder' }));

        expect(onOpenSettings).toHaveBeenCalledWith('folders');
    });

    it('routes each generator action and remains safe without a Settings callback', () => {
        const { onOpenSettings, unmount } = renderWizard();
        fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
        fireEvent.click(screen.getByText('InvokeAI').closest('button')!);
        fireEvent.click(screen.getByText('ComfyUI').closest('button')!);
        fireEvent.click(screen.getByText('SD WebUI').closest('button')!);
        expect(onOpenSettings.mock.calls).toEqual([['invokeai'], ['comfyui'], ['a1111']]);

        unmount();
        render(<OnboardingWizard isOpen={true} mode="firstRun" onComplete={vi.fn()} />);
        fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
        fireEvent.click(screen.getByText('InvokeAI').closest('button')!);
        fireEvent.click(screen.getByText('ComfyUI').closest('button')!);
        fireEvent.click(screen.getByText('SD WebUI').closest('button')!);
        fireEvent.click(screen.getByRole('button', { name: 'Add another image folder' }));
    });

    it('uses the first-run backdrop during Settings handoff but not during replay', () => {
        const view = render(<OnboardingWizard isOpen={false} mode="replay" onClose={vi.fn()} onComplete={vi.fn()} />);
        expect(screen.queryByTestId('onboarding-backdrop')).toBeNull();

        view.rerender(<OnboardingWizard isOpen={false} mode="firstRun" onComplete={vi.fn()} />);
        expect(screen.getByTestId('onboarding-backdrop').getAttribute('aria-hidden')).toBe('true');
    });

    it('lets replay close through its control or Escape without treating the backdrop as dismissal', () => {
        const priorControl = document.createElement('button');
        document.body.append(priorControl);
        priorControl.focus();
        const { onClose, unmount } = renderWizard('replay');
        const dialog = screen.getByRole('dialog');

        fireEvent.click(dialog.parentElement!);
        expect(onClose).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole('button', { name: 'Close setup guide' }));
        expect(onClose).toHaveBeenCalledOnce();

        fireEvent.keyDown(dialog, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledTimes(2);

        unmount();
        expect(document.activeElement).toBe(priorControl);
        priorControl.remove();
    });

    it('keeps first-run non-dismissible', () => {
        renderWizard();
        const dialog = screen.getByRole('dialog');

        expect(screen.queryByRole('button', { name: 'Close setup guide' })).toBeNull();
        fireEvent.keyDown(dialog, { key: 'Escape' });
        expect(screen.getByRole('heading', { name: 'Organize your AI image library' })).not.toBeNull();
    });

    it('keeps focus on the dialog when no focusable descendants are available', () => {
        renderWizard();
        const dialog = screen.getByRole('dialog');
        const emptyNodes = document.createDocumentFragment().querySelectorAll<HTMLElement>('button');
        vi.spyOn(dialog, 'querySelectorAll').mockReturnValue(emptyNodes);

        fireEvent.keyDown(dialog, { key: 'Escape' });
        fireEvent.keyDown(dialog, { key: 'Tab' });

        expect(document.activeElement).toBe(dialog);
    });

    it('handles non-HTML prior focus and middle-control tab navigation', () => {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        const priorFocusSpy = vi.spyOn(document, 'activeElement', 'get').mockReturnValue(svg);
        const { unmount } = renderWizard();
        priorFocusSpy.mockRestore();
        fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
        const middleControl = screen.getByText('ComfyUI').closest('button');
        if (!middleControl) throw new Error('ComfyUI setup button not found');
        middleControl.focus();

        fireEvent.keyDown(middleControl, { key: 'Tab' });
        expect(document.activeElement).toBe(middleControl);

        fireEvent.click(screen.getByRole('button', { name: 'Back' }));
        expect(screen.getByRole('heading', { name: 'Organize your AI image library' })).not.toBeNull();

        const activeElementSpy = vi.spyOn(document, 'activeElement', 'get').mockReturnValue(svg);
        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Tab' });
        activeElementSpy.mockRestore();
        unmount();
    });

    it('shows AI as enabled when it is already on', () => {
        mocks.state.settings = { ...DEFAULT_APP_SETTINGS, enableAI: true };
        renderWizard();
        continueToIntelligence();

        expect(screen.getByRole('switch', { name: 'Enable AI features' }).getAttribute('aria-checked')).toBe('true');
    });

    it('preserves the current step while Settings temporarily hides the wizard', () => {
        const props = {
            mode: 'firstRun' as const,
            onComplete: vi.fn(),
            onOpenSettings: vi.fn(),
        };
        const { rerender } = render(<OnboardingWizard isOpen={true} {...props} />);
        fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
        expect(screen.getByRole('heading', { name: 'Connect your generators' })).not.toBeNull();

        rerender(<OnboardingWizard isOpen={false} {...props} />);
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
        expect(screen.getByTestId('onboarding-backdrop').getAttribute('aria-hidden')).toBe('true');

        rerender(<OnboardingWizard isOpen={true} {...props} />);
        const heading = screen.getByRole('heading', { name: 'Connect your generators' });
        expect(screen.queryByTestId('onboarding-backdrop')).toBeNull();
        expect(document.activeElement).toBe(heading);
    });

    it('does not translate the AI step vertically inside the scroll region', () => {
        renderWizard();
        continueToIntelligence();

        fireEvent.click(screen.getByRole('switch', { name: 'Enable AI features' }));

        expect(document.querySelector('[data-motion-initial-y="10"]')).toBeNull();
    });

    it('does not emit untouched settings when first-run completes', () => {
        const { onComplete } = renderWizard();
        continueToIntelligence();
        fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
        fireEvent.click(screen.getByRole('button', { name: 'Finish setup' }));

        expect(onComplete).toHaveBeenCalledWith({});
    });

    // Fork (local-ai): AI needs no key, so enabling it never blocks the wizard.
    it('enables local AI and continues without asking for any key', () => {
        const { onComplete } = renderWizard();
        continueToIntelligence();

        expect(screen.getByRole('heading', { name: 'Optional local AI features' })).not.toBeNull();
        fireEvent.click(screen.getByRole('switch', { name: 'Enable AI features' }));
        expect(screen.queryByRole('textbox')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Set up later' })).toBeNull();

        const continueButton = screen.getByRole('button', { name: 'Continue' }) as HTMLButtonElement;
        expect(continueButton.disabled).toBe(false);
        fireEvent.click(continueButton);
        expect(screen.getByRole('heading', { name: 'Privacy & control' })).not.toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Finish setup' }));
        expect(onComplete).toHaveBeenCalledWith({ enableAI: true });
    });

    it('describes AI and privacy without any cloud provider wording', () => {
        renderWizard();
        continueToIntelligence();
        fireEvent.click(screen.getByRole('switch', { name: 'Enable AI features' }));
        expect(screen.getByRole('dialog').textContent).not.toMatch(/gemini|google|api key|cloud/i);

        fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
        expect(screen.getByRole('dialog').textContent).not.toMatch(/gemini|google|api key|cloud/i);
        expect(screen.getByText('Local AI requests')).not.toBeNull();
    });

    it('does not restore focus behind the next modal after completion', async () => {
        const previousControl = document.createElement('button');
        document.body.append(previousControl);
        previousControl.focus();
        const { unmount } = renderWizard();
        continueToIntelligence();
        fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
        fireEvent.click(screen.getByRole('button', { name: 'Finish setup' }));
        await Promise.resolve();

        unmount();

        expect(document.activeElement).not.toBe(previousControl);
    });

    it('exposes prompt keywords as a named switch', () => {
        const { onComplete } = renderWizard();
        continueToIntelligence();
        fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

        const maskingSwitch = screen.getByRole('switch', { name: 'Use prompt keywords' });
        const thumb = maskingSwitch.querySelector('[aria-hidden="true"]');
        expect(maskingSwitch.getAttribute('aria-checked')).toBe('true');
        expect(thumb?.className).toContain('left-1');
        expect(thumb?.className).toContain('translate-x-7');

        fireEvent.click(maskingSwitch);
        expect(maskingSwitch.getAttribute('aria-checked')).toBe('false');
        expect(thumb?.className).toContain('translate-x-0');
        fireEvent.click(screen.getByRole('button', { name: 'Finish setup' }));
        expect(onComplete).toHaveBeenCalledWith(expect.objectContaining({ promptMaskingEnabled: false }));
        expect(onComplete.mock.calls[0][0]).not.toHaveProperty('maskedKeywords');
    });

    it('preserves custom masking keywords when the setup guide is replayed untouched', () => {
        mocks.state.settings = { ...DEFAULT_APP_SETTINGS, maskedKeywords: ['custom', 'private'] };
        const { onComplete } = renderWizard('replay');
        continueToIntelligence();
        fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

        expect(screen.getByRole('switch', { name: 'Use prompt keywords' }).getAttribute('aria-checked')).toBe('true');
        fireEvent.click(screen.getByRole('button', { name: 'Done' }));

        expect(onComplete).toHaveBeenCalledWith({});
        expect(mocks.state.settings.maskedKeywords).toEqual(['custom', 'private']);
    });

    it('enables an empty keyword list without seeding defaults', () => {
        mocks.state.settings = { ...DEFAULT_APP_SETTINGS, promptMaskingEnabled: false, maskedKeywords: [] };
        const { onComplete } = renderWizard();
        continueToIntelligence();
        fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

        const maskingSwitch = screen.getByRole('switch', { name: 'Use prompt keywords' });
        expect(maskingSwitch.getAttribute('aria-checked')).toBe('false');
        fireEvent.click(maskingSwitch);
        fireEvent.click(screen.getByRole('button', { name: 'Finish setup' }));

        expect(onComplete).toHaveBeenCalledWith(expect.objectContaining({ promptMaskingEnabled: true }));
        expect(onComplete.mock.calls[0][0]).not.toHaveProperty('maskedKeywords');
        expect(mocks.state.settings.maskedKeywords).toEqual([]);
    });
});
