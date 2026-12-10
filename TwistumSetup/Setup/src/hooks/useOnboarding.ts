import { useState } from 'react';

export function useOnboarding() {
    const [step, setStep] = useState(0);

    const next = () => {
        setStep(current => current + 1);
    };

    const back = () => {
        setStep(current => Math.max(0, current - 1));
    };

    const reset = () => {
        setStep(0);
    };

    return {
        step,
        next,
        back,
        reset,
    };
}