"use client";

import { CheckCircle2, XCircle } from "lucide-react";

export default function WaterfallVisualizer({ currentRules }: { currentRules: any }) {
  // A visual representation of how rules cascade
  return (
    <div className="bg-card p-5 rounded-xl border border-border shadow-xs">
      <h2 className="font-bold text-base mb-1.5 text-foreground">Waterfall Engine Flow</h2>
      <p className="text-xs text-muted-foreground mb-5 pb-3 border-b border-border">Priority order used to resolve pricing markup for any catalog SKU.</p>

      <div className="space-y-4 relative before:absolute before:inset-0 before:ml-5 before:-translate-x-px md:before:mx-auto md:before:translate-x-0 before:h-full before:w-0.5 before:bg-border">
        
        {/* Step 1 */}
        <div className="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group is-active">
          <div className="flex items-center justify-center w-9 h-9 rounded-full border border-border bg-primary/10 text-primary text-xs font-bold shadow-xs shrink-0 md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2">
            1
          </div>
          <div className="w-[calc(100%-3.5rem)] md:w-[calc(50%-2.25rem)] bg-secondary/40 p-3.5 rounded-xl border border-border">
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-sm font-bold text-foreground">Product Override</h3>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">If a specific SKU has a custom markup, it applies immediately and stops lower rules.</p>
          </div>
        </div>

        {/* Step 2 */}
        <div className="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group is-active">
          <div className="flex items-center justify-center w-9 h-9 rounded-full border border-border bg-primary/10 text-primary text-xs font-bold shadow-xs shrink-0 md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2">
            2
          </div>
          <div className="w-[calc(100%-3.5rem)] md:w-[calc(50%-2.25rem)] bg-secondary/40 p-3.5 rounded-xl border border-border">
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-sm font-bold text-foreground">Brand Rule</h3>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">If no product override exists, checks the product brand markup (e.g., CP Plus = 20%).</p>
          </div>
        </div>

        {/* Step 3 */}
        <div className="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group is-active">
          <div className="flex items-center justify-center w-9 h-9 rounded-full border border-border bg-primary/10 text-primary text-xs font-bold shadow-xs shrink-0 md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2">
            3
          </div>
          <div className="w-[calc(100%-3.5rem)] md:w-[calc(50%-2.25rem)] bg-secondary/40 p-3.5 rounded-xl border border-border">
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-sm font-bold text-foreground">Category Rule</h3>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">If no brand rule matches, applies the hardware category markup (e.g., Storage = 10%).</p>
          </div>
        </div>

        {/* Step 4 */}
        <div className="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group is-active">
          <div className="flex items-center justify-center w-9 h-9 rounded-full border border-primary/30 bg-primary text-primary-foreground text-xs font-bold shadow-xs shrink-0 md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2">
            4
          </div>
          <div className="w-[calc(100%-3.5rem)] md:w-[calc(50%-2.25rem)] bg-primary/5 p-3.5 rounded-xl border border-primary/25">
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-sm font-bold text-primary">Global Default</h3>
            </div>
            <p className="text-xs text-foreground/80 leading-relaxed">Ultimate fallback margin. Currently set to {currentRules?.GLOBAL_DEFAULT || 20}%.</p>
          </div>
        </div>

      </div>
    </div>
  );
}
