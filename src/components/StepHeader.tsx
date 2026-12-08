"use client";

import { Check, Film } from "lucide-react";

export type EditorStep = 1 | 2 | 3;

interface StepHeaderProps {
  currentStep: EditorStep;
  hasVideo: boolean;
  onSelectStep: (step: EditorStep) => void;
}

const STEPS: { step: EditorStep; label: string }[] = [
  { step: 1, label: "1. Video" },
  { step: 2, label: "2. Gaya & Kata" },
  { step: 3, label: "3. Simpan" },
];

export function StepHeader({
  currentStep,
  hasVideo,
  onSelectStep,
}: StepHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0C0C0E]/95 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-md flex-col gap-3 px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E6A96B]/15 text-[#E6A96B] ring-1 ring-[#E6A96B]/30">
              <Film className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-[#F6F5F2]">
                Rangkai
              </h1>
              <p className="text-xs text-[#B4B2AC]">Video Quote Reels</p>
            </div>
          </div>
          <span className="rounded-full bg-white/5 px-3 py-1 text-xs font-medium text-[#B4B2AC]">
            Langkah {currentStep} dari 3
          </span>
        </div>

        <nav aria-label="Langkah pembuatan video" className="grid grid-cols-3 gap-2">
          {STEPS.map(({ step, label }) => {
            const isActive = currentStep === step;
            const isCompleted = currentStep > step;
            const canClick = step === 1 || (hasVideo && step <= currentStep);

            return (
              <button
                key={step}
                type="button"
                disabled={!canClick}
                onClick={() => canClick && onSelectStep(step)}
                className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-semibold transition-colors ${
                  isActive
                    ? "bg-[#E6A96B] text-[#14100C]"
                    : isCompleted
                      ? "bg-[#202026] text-[#F6F5F2] ring-1 ring-white/10"
                      : "bg-[#16161A] text-[#7D7B75]"
                } ${canClick ? "cursor-pointer" : "cursor-default"}`}
              >
                {isCompleted && <Check className="h-3.5 w-3.5 shrink-0" />}
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
