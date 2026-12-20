"use client";

import { useState, useEffect } from "react";
import { Plus, Image as ImageIcon, Trash2, Power, PowerOff, Loader2 } from "lucide-react";
import { toast } from "sonner";

export function MarketingClient() {
  const [templates, setTemplates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [formData, setFormData] = useState({
    name: "",
    badge: "Seasonal",
    textColor: "#ffffff",
    accentColor: "#fbbf24",
    title: "",
    subtitle: "",
    offerText: "",
    imageBase64: "",
  });

  const fetchTemplates = async () => {
    try {
      const res = await fetch("/api/admin/marketing");
      const data = await res.json();
      if (data.templates) setTemplates(data.templates);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTemplates();
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      toast.error("Image must be smaller than 2MB");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      setFormData(prev => ({ ...prev, imageBase64: event.target?.result as string }));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.imageBase64) {
      toast.error("Name and Image are required.");
      return;
    }
    
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/admin/marketing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      
      toast.success("Template created successfully");
      setIsModalOpen(false);
      setFormData({
        name: "", badge: "Seasonal", textColor: "#ffffff", accentColor: "#fbbf24", 
        title: "", subtitle: "", offerText: "", imageBase64: ""
      });
      fetchTemplates();
    } catch (error: any) {
      toast.error(error.message || "Failed to create template");
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleStatus = async (id: string, currentStatus: boolean) => {
    try {
      const res = await fetch("/api/admin/marketing", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, is_active: !currentStatus }),
      });
      if (res.ok) fetchTemplates();
    } catch (error) {
      toast.error("Failed to update status");
    }
  };

  const deleteTemplate = async (id: string) => {
    if (!confirm("Are you sure you want to delete this template?")) return;
    try {
      const res = await fetch(`/api/admin/marketing?id=${id}`, { method: "DELETE" });
      if (res.ok) {
        toast.success("Deleted successfully");
        fetchTemplates();
      }
    } catch (error) {
      toast.error("Failed to delete");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground tracking-tight">Marketing Hub</h1>
          <p className="text-sm text-muted-foreground mt-1">Manage EDM poster templates for channel partners.</p>
        </div>
        <button
          onClick={() => setIsModalOpen(true)}
          className="bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2 rounded-lg text-xs font-semibold shadow-xs flex items-center gap-2 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" /> New Template
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-muted-foreground" /></div>
      ) : templates.length === 0 ? (
        <div className="bg-card border border-dashed border-border rounded-xl p-12 text-center space-y-3">
          <ImageIcon className="w-10 h-10 text-muted-foreground mx-auto opacity-60" />
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-foreground">No Partner Poster Templates Yet</h2>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Create festival, commercial, or residential poster templates so partners can auto-brand and share via WhatsApp.
            </p>
          </div>
          <button
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2 rounded-lg text-xs font-semibold shadow-xs mt-2"
          >
            <Plus className="w-4 h-4" /> Create First Template
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {templates.map(tpl => (
            <div key={tpl.id} className={`bg-card rounded-xl border ${tpl.is_active ? 'border-border' : 'border-destructive/40 opacity-75'} overflow-hidden shadow-xs`}>
              <div className="aspect-[4/5] w-full bg-muted relative">
                {tpl.imageUrl ? (
                  <img src={tpl.imageUrl} alt={tpl.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-muted-foreground"><ImageIcon className="w-12 h-12" /></div>
                )}
                {!tpl.is_active && (
                  <div className="absolute inset-0 bg-background/60 backdrop-blur-[2px] flex items-center justify-center">
                    <span className="bg-destructive/10 text-destructive px-3 py-1 rounded-full text-xs font-semibold border border-destructive/30">Inactive</span>
                  </div>
                )}
              </div>
              <div className="p-4 border-t border-border">
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <h3 className="font-semibold text-foreground">{tpl.name}</h3>
                    <p className="text-xs text-muted-foreground mt-0.5 font-medium">{tpl.badge}</p>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground mb-4 line-clamp-1">{tpl.title}</p>
                
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => toggleStatus(tpl.id, tpl.is_active)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 border transition-colors ${
                      tpl.is_active 
                        ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30 hover:bg-amber-500/20' 
                        : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20'
                    }`}
                  >
                    {tpl.is_active ? <><PowerOff className="w-3.5 h-3.5" /> Deactivate</> : <><Power className="w-3.5 h-3.5" /> Activate</>}
                  </button>
                  <button
                    onClick={() => deleteTemplate(tpl.id)}
                    className="p-1.5 rounded-lg bg-destructive/10 text-destructive hover:bg-destructive/20 border border-destructive/20 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-card border border-border rounded-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="p-5 border-b border-border flex items-center justify-between sticky top-0 bg-card z-10">
              <h2 className="text-lg font-bold text-foreground">Create New Template</h2>
              <button onClick={() => setIsModalOpen(false)} className="text-muted-foreground hover:text-foreground font-bold text-xl">&times;</button>
            </div>
            
            <form onSubmit={handleSubmit} className="p-5 space-y-5">
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Template Name</label>
                  <input required type="text" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary/30 outline-none" placeholder="e.g. Diwali Mega Sale" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Badge/Category</label>
                  <select required value={formData.badge} onChange={e => setFormData({...formData, badge: e.target.value})} className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm focus:ring-2 focus:ring-primary/30 outline-none">
                    <option value="Seasonal">Seasonal (Festivals)</option>
                    <option value="General">General (Evergreen)</option>
                    <option value="B2B">B2B (Business)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Background Image</label>
                <input required type="file" accept="image/jpeg, image/png, image/webp" onChange={handleFileChange} className="w-full text-sm text-muted-foreground file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-primary/10 file:text-primary hover:file:bg-primary/20" />
                <p className="text-[11px] text-muted-foreground mt-1">Recommended size: 1080x1350 px (Vertical). Max 2MB.</p>
              </div>

              {formData.imageBase64 && (
                <div className="w-32 aspect-[4/5] rounded-lg overflow-hidden border border-border">
                  <img src={formData.imageBase64} alt="Preview" className="w-full h-full object-cover" />
                </div>
              )}

              <div className="space-y-4 pt-4 border-t border-border">
                <h3 className="text-sm font-semibold text-foreground">Text Overlays</h3>
                
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Main Title</label>
                  <input required type="text" value={formData.title} onChange={e => setFormData({...formData, title: e.target.value})} className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm" placeholder="e.g. UPGRADE YOUR HOME SECURITY" />
                </div>
                
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Subtitle</label>
                  <input required type="text" value={formData.subtitle} onChange={e => setFormData({...formData, subtitle: e.target.value})} className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm" placeholder="e.g. Get professional CCTV installation." />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Offer Highlight Text</label>
                  <input required type="text" value={formData.offerText} onChange={e => setFormData({...formData, offerText: e.target.value})} className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm" placeholder="e.g. FLAT ₹500 OFF" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Text Color</label>
                  <div className="flex gap-2">
                    <input type="color" value={formData.textColor} onChange={e => setFormData({...formData, textColor: e.target.value})} className="w-10 h-10 rounded cursor-pointer" />
                    <input type="text" value={formData.textColor} onChange={e => setFormData({...formData, textColor: e.target.value})} className="flex-1 px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm uppercase" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Accent Color</label>
                  <div className="flex gap-2">
                    <input type="color" value={formData.accentColor} onChange={e => setFormData({...formData, accentColor: e.target.value})} className="w-10 h-10 rounded cursor-pointer" />
                    <input type="text" value={formData.accentColor} onChange={e => setFormData({...formData, accentColor: e.target.value})} className="flex-1 px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm uppercase" />
                  </div>
                </div>
              </div>

              <div className="pt-4 flex items-center justify-end gap-3 sticky bottom-0 bg-card pb-2 border-t border-border">
                <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 rounded-lg text-sm font-semibold text-muted-foreground hover:bg-muted">Cancel</button>
                <button type="submit" disabled={isSubmitting} className="bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground px-5 py-2 rounded-lg text-sm font-semibold shadow-xs flex items-center gap-2">
                  {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : "Publish Template"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
