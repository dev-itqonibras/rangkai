"use client";

import { ArrowLeft, Download, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type AppScreen =
  | "home"
  | "instant-form"
  | "instant-preview"
  | "editor"
  | "export";

interface StepHeaderProps {
  screen: AppScreen;
  collapsed?: boolean;
  disableBack?: boolean;
  disableActions?: boolean;
  onBack?: () => void;
  onExport?: () => void;
  onAdjustInEditor?: () => void;
  onContinueToExport?: () => void;
}

export function StepHeader({
  screen,
  collapsed = false,
  disableBack = false,
  disableActions = false,
  onBack,
  onExport,
  onAdjustInEditor,
  onContinueToExport,
}: StepHeaderProps) {
  const showToolbar = screen !== "home";

  return (
    <header
      aria-hidden={collapsed}
      className={cn(
        "sticky top-0 z-30 shrink-0 overflow-hidden bg-background transition-[height,opacity,border-color] duration-200 ease-out",
        collapsed
          ? "h-0 border-b-0 opacity-0 pointer-events-none"
          : showToolbar
            ? "h-[88px] border-b border-border opacity-100"
            : "h-11 border-b border-border opacity-100"
      )}
    >
      <div className="mx-auto flex w-full max-w-md flex-col px-4">
        <div className="flex h-11 items-center">
          <h1 className="font-serif text-lg font-semibold leading-none tracking-[-0.02em] text-foreground">
            rangkai<span className="text-primary">.</span>
          </h1>
        </div>

        {showToolbar && (
          <div className="flex h-11 items-center justify-between gap-3">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Kembali"
              tabIndex={collapsed ? -1 : 0}
              disabled={disableBack}
              onClick={onBack}
              className="-ml-2 text-muted-foreground hover:text-foreground active:bg-accent"
            >
              <ArrowLeft aria-hidden="true" />
            </Button>

            {screen === "instant-preview" && (
              <div className="flex items-center gap-2">
                {onAdjustInEditor && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={disableActions}
                    onClick={onAdjustInEditor}
                  >
                    <SlidersHorizontal aria-hidden="true" />
                    <span>Sesuaikan</span>
                  </Button>
                )}
                {onContinueToExport && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={disableActions}
                    onClick={onContinueToExport}
                    className="active:opacity-90"
                  >
                    <span>Lanjut</span>
                  </Button>
                )}
              </div>
            )}

            {screen === "editor" && onExport && (
              <Button
                type="button"
                size="sm"
                tabIndex={collapsed ? -1 : 0}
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
