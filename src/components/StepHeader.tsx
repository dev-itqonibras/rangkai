"use client";

import { ArrowLeft, Download } from "lucide-react";
import { Button } from "@/components/ui/button";

export type EditorStep = 1 | 2 | 3;

interface StepHeaderProps {
  step: EditorStep;
  disableBack?: boolean;
  onBack?: () => void;
  onExport?: () => void;
}

export function StepHeader({
  step,
  disableBack = false,
  onBack,
  onExport,
}: StepHeaderProps) {
  const showToolbar = step === 2 || step === 3;

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background">
      <div className="mx-auto flex w-full max-w-md flex-col px-4">
        <div className="flex h-11 items-center">
          <h1 className="font-serif text-lg font-semibold leading-none tracking-[-0.02em] text-foreground">
            rangkai<span className="text-primary">.</span>
          </h1>
        </div>

        {showToolbar && (
          <div className="flex items-center justify-between gap-3 pb-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Kembali"
              disabled={disableBack}
              onClick={onBack}
              className="-ml-2 text-muted-foreground hover:text-foreground active:bg-accent"
            >
              <ArrowLeft aria-hidden="true" />
            </Button>

            {step === 2 && onExport && (
              <Button
                type="button"
                size="sm"
                onClick={onExport}
                className="active:opacity-90"
              >
                <Download aria-hidden="true" />
                <span>Export</span>
              </Button>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
