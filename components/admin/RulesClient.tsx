"use client";

import { useState } from "react";
import { Plus, Pencil, Trash, GripVertical, Check, X, FlaskConical, Zap } from "lucide-react";
import type { RecommendationRule, ConfiguratorSelection } from "@/types";
import { toast } from "sonner";
import { RuleModal } from "./RuleModal";
import { getRecommendedOption } from "@/lib/recommendation-engine";

interface RulesClientProps {
  initialRules: RecommendationRule[];
}

export default function RulesClient({ initialRules }: RulesClientProps) {
  const [rules, setRules] = useState<RecommendationRule[]>(initialRules);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<RecommendationRule | null>(null);

  // ─── Test Rule State ──────────────────────────────────────────────────
  const [testMode, setTestMode] = useState(false);
  const [testParams, setTestParams] = useState({
    property_type: "home",
    technology: "IP" as const,
    camera_count: 4,
    recording_days: 15
  });

  const testResult = testMode ? getRecommendedOption(
    rules, 
    { 
      technology: testParams.technology, 
      camera_count: testParams.camera_count, 
      recording_days: testParams.recording_days,
      plan_type: "recommended",
      picture_quality: "good",
      selected_addons: []
    },
    testParams.property_type
  ) : null;

  // ─── Handlers ─────────────────────────────────────────────────────────

  const handleCreate = () => {
    setEditingRule(null);
    setIsModalOpen(true);
  };

  const handleEdit = (rule: RecommendationRule) => {
    setEditingRule(rule);
    setIsModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this rule? Leads may fall back to the default recommendation.")) return;
    try {
      const res = await fetch(`/api/admin/recommendation-rules/${id}`, { method: "DELETE" });
      if (res.ok) {
        setRules(prev => prev.filter(r => r.id !== id));
        toast.success("Rule deleted");
      } else {
        toast.error("Failed to delete rule");
      }
    } catch (err) {
      toast.error("Failed to delete rule");
    }
  };

  const handleSave = async (rule: RecommendationRule) => {
    try {
      const method = rule.id ? "PUT" : "POST";
      const url = "/api/admin/recommendation-rules";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(rule)
      });
      
      if (res.ok) {
        const savedRule = await res.json();
        if (rule.id) {
          setRules(prev => prev.map(r => r.id === rule.id ? savedRule : r));
        } else {
          setRules(prev => [...prev, savedRule].sort((a, b) => a.priority - b.priority));
        }
        setIsModalOpen(false);
        toast.success("Rule saved successfully");
      }
    } catch (err) {
      toast.error("Failed to save rule");
    }
  };

  return (
    <div className="space-y-5">
      
      {/* ─── TOOLBAR & TESTER ────────────────────────────────────────── */}
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <button 
          onClick={handleCreate}
          className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:bg-primary/90 transition-colors shadow-xs"
        >
          <Plus className="w-4 h-4" /> New Rule
        </button>

        <button 
          onClick={() => setTestMode(!testMode)}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors ${
            testMode ? "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800" : "bg-card text-foreground border-border hover:bg-muted"
          }`}
        >
          <FlaskConical className="w-3.5 h-3.5" /> {testMode ? "Close Rule Tester" : "Test Rules"}
        </button>
      </div>

      {/* ─── TEST PANEL ─────────────────────────────────────────────── */}
      {testMode && (
        <div className="bg-warning/5 border border-warning/20 rounded-2xl p-6 space-y-6 animate-in slide-in-from-top duration-300">
          <div className="flex items-center gap-2 text-warning">
            <Zap className="w-4 h-4" />
            <h3 className="font-semibold text-sm tracking-tight">Real-time Rule Evaluator</h3>
          </div>
          
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Property</label>
              <select 
                value={testParams.property_type}
                onChange={(e) => setTestParams(p => ({ ...p, property_type: e.target.value }))}
                className="w-full bg-background border border-border rounded-xl px-4 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 appearance-none"
              >
                <option value="home">Home</option>
                <option value="office">Office</option>
                <option value="warehouse">Warehouse</option>
                <option value="bungalow">Bungalow</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Tech</label>
              <select 
                value={testParams.technology}
                onChange={(e) => setTestParams(p => ({ ...p, technology: e.target.value as any }))}
                className="w-full bg-background border border-border rounded-xl px-4 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 appearance-none"
              >
                <option value="HD">HD</option>
                <option value="IP">IP</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Cameras</label>
              <input 
                type="number"
                value={testParams.camera_count}
                onChange={(e) => setTestParams(p => ({ ...p, camera_count: parseInt(e.target.value) || 0 }))}
                className="w-full bg-background border border-border rounded-xl px-4 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Days</label>
              <input 
                type="number"
                value={testParams.recording_days}
                onChange={(e) => setTestParams(p => ({ ...p, recording_days: parseInt(e.target.value) || 0 }))}
                className="w-full bg-background border border-border rounded-xl px-4 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>

          <div className="bg-background rounded-2xl p-5 border border-warning/10 flex items-center justify-between shadow-sm">
            {testResult ? (
              <>
                <div className="flex items-center gap-5">
                  <div className="w-10 h-10 rounded-xl bg-success/10 border border-success/20 flex items-center justify-center">
                    <Check className="w-5 h-5 text-success" />
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-0.5">Matching Rule Found</div>
                    <div className="text-sm font-semibold text-foreground tracking-tight">
                      Recommendation: {testResult.label} (Opt-{testResult.camera_option})
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-0.5">Rule ID</div>
                  <div className="text-[11px] font-mono font-medium text-warning">{testResult.rule_id}</div>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-5 w-full">
                <div className="w-10 h-10 rounded-xl bg-secondary border border-border flex items-center justify-center">
                  <X className="w-5 h-5 text-muted-foreground" />
                </div>
                <div>
                  <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-0.5">No Specific Match</div>
                  <div className="text-sm font-medium text-muted-foreground tracking-tight">System will use default fallback recommendation</div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── RULES LIST ─────────────────────────────────────────────── */}
      {rules.length === 0 ? (
        <div className="bg-card rounded-xl border border-border p-10 text-center space-y-2">
          <p className="font-semibold text-foreground text-sm">No Recommendation Rules Configured</p>
          <p className="text-xs text-muted-foreground">Create your first rule to highlight matching hardware specifications automatically.</p>
        </div>
      ) : (
        <>
          {/* Mobile Cards (< md) */}
          <div className="space-y-2.5 md:hidden">
            {rules.map((rule) => (
              <div key={rule.id} className="bg-card rounded-xl border border-border p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sm text-foreground">{rule.recommendation.label}</div>
                    <div className="text-xs text-muted-foreground">Priority #{rule.priority} • Spec-{rule.recommendation.camera_option}</div>
                  </div>
                  <span className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                    rule.is_active
                      ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                      : "bg-secondary text-muted-foreground border-border"
                  }`}>
                    {rule.is_active ? "Active" : "Disabled"}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {rule.conditions.property_types?.map(t => (
                    <span key={t} className="px-2 py-0.5 bg-primary/10 text-primary rounded text-[10px] font-semibold uppercase border border-primary/20">{t}</span>
                  ))}
                  {rule.conditions.technology && (
                    <span className="px-2 py-0.5 bg-secondary text-foreground rounded text-[10px] font-semibold uppercase border border-border">{rule.conditions.technology}</span>
                  )}
                </div>
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                  <button onClick={() => handleEdit(rule)} className="h-9 px-3 rounded-lg border border-border text-xs font-semibold text-foreground hover:bg-muted inline-flex items-center gap-1.5">
                    <Pencil className="w-3.5 h-3.5" /> Edit
                  </button>
                  <button onClick={() => rule.id && handleDelete(rule.id)} className="h-9 px-3 rounded-lg border border-border text-xs font-semibold text-destructive hover:bg-destructive/10 inline-flex items-center gap-1.5">
                    <Trash className="w-3.5 h-3.5" /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table (>= md) */}
          <div className="hidden md:block bg-card rounded-xl border border-border shadow-xs overflow-hidden">
            <div className="overflow-x-auto w-full">
              <table className="w-full text-left text-sm">
                <thead className="bg-muted/50 border-b border-border text-muted-foreground uppercase text-[11px] tracking-wider font-semibold">
                  <tr>
                    <th className="px-4 py-3 w-20">Prio</th>
                    <th className="px-4 py-3">Conditions</th>
                    <th className="px-4 py-3">Recommendation</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rules.map((rule) => (
                    <tr key={rule.id} className="hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <GripVertical className="w-4 h-4 text-muted-foreground" />
                          <span className="font-semibold text-foreground tabular-nums">{rule.priority}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap gap-1.5">
                          {rule.conditions.property_types?.map(t => (
                            <span key={t} className="px-2 py-0.5 bg-primary/10 text-primary rounded text-[10px] font-semibold uppercase border border-primary/20">{t}</span>
                          ))}
                          {rule.conditions.technology && (
                            <span className="px-2 py-0.5 bg-secondary text-foreground rounded text-[10px] font-semibold uppercase border border-border">{rule.conditions.technology}</span>
                          )}
                          {(rule.conditions.camera_count_min != null || rule.conditions.camera_count_max != null) && (
                            <span className="px-2 py-0.5 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 rounded text-[10px] font-semibold border border-amber-200 dark:border-amber-800">
                              {rule.conditions.camera_count_min || 0}-{rule.conditions.camera_count_max || "∞"} Cams
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-foreground">{rule.recommendation.label}</div>
                        <div className="text-[11px] text-muted-foreground mt-0.5">Pre-select Spec-{rule.recommendation.camera_option}</div>
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        {rule.is_active ? (
                          <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 font-semibold text-xs">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-muted-foreground font-semibold text-xs">
                            <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground" /> Disabled
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button 
                            onClick={() => handleEdit(rule)}
                            className="p-2 hover:bg-secondary rounded-lg border border-border text-muted-foreground hover:text-primary transition-colors"
                            title="Edit Rule"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button 
                            onClick={() => rule.id && handleDelete(rule.id)}
                            className="p-2 hover:bg-destructive/10 rounded-lg border border-border text-muted-foreground hover:text-destructive transition-colors"
                            title="Delete Rule"
                          >
                            <Trash className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <RuleModal 
        key={editingRule?.id || 'new'}
        isOpen={isModalOpen} 
        onClose={() => setIsModalOpen(false)}
        onSave={handleSave}
        initialData={editingRule}
      />
    </div>
  );
}
