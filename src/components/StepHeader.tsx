"use client";

export type EditorStep = 1 | 2 | 3;

export function StepHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background">
      <div className="mx-auto flex h-13 w-full max-w-md items-center px-4">
        <h1 className="font-serif text-lg font-semibold leading-none tracking-[-0.02em] text-foreground">
          rangkai<span className="text-primary">.</span>
        </h1>
      </div>
    </header>
  );
}
