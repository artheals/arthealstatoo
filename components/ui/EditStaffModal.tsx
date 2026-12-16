"use client";

import { motion, AnimatePresence } from "framer-motion";
import { X, Upload, Shield, Palette, Briefcase, RefreshCw, Check, Eye, EyeOff, Archive } from "lucide-react";
import { useState, useEffect } from "react";
import Image from "next/image";
import type { Artist } from "@/lib/supabase/queries";
import type { StaffMember } from "@/types/supabase";

interface EditStaffModalProps {
  isOpen: boolean;
  staff: StaffMember | null;
  onClose: () => void;
  onSave: (id: string, fd: FormData) => Promise<void>;
  artists: Artist[];
  onArchive?: (id: string, name: string) => void;
}

type StaffRole = "admin" | "artist" | "manager";
type StaffStatus = "active" | "on_leave" | "inactive";

function generateStrongPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  const bytes = new Uint32Array(12);
  if (typeof window !== "undefined" && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * chars.length);
    }
  }
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export default function EditStaffModal({
  isOpen,
  staff,
  onClose,
  onSave,
  artists,
  onArchive,
}: EditStaffModalProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<StaffRole>("artist");
  const [designation, setDesignation] = useState("");
  const [status, setStatus] = useState<StaffStatus>("active");
  const [artistId, setArtistId] = useState<string>("none");
  const [notes, setNotes] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (staff) {
      setName(staff.name || "");
      setEmail(staff.email || "");
      setPhone(staff.phone || "");
      setRole(staff.role || "artist");
      setDesignation(staff.designation || "");
      setStatus(staff.status || "active");
      setArtistId(staff.artist_id || "none");
      setNotes(staff.notes || "");
      setFile(null);
      setPreviewUrl((prev) => {
        if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
        return staff.avatar_url || null;
      });
      setPassword("");
      setShowPassword(false);
      setErrorMsg("");
    }
  }, [staff]);

  useEffect(() => {
    if (!isOpen) return;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = "unset";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected) {
      setFile(selected);
      setPreviewUrl((prev) => {
        if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
        return URL.createObjectURL(selected);
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staff) return;
    setErrorMsg("");

    if (!name.trim() || !email.trim()) {
      setErrorMsg("Name and email are required fields.");
      return;
    }

    if (password.trim() && password.trim().length < 8) {
      setErrorMsg("New password must be at least 8 characters long.");
      return;
    }

    setIsSaving(true);
    try {
      const fd = new FormData();
      fd.append("action", "update");
      fd.append("id", staff.id);
      fd.append("name", name.trim());
      fd.append("email", email.trim().toLowerCase());
      fd.append("phone", phone.trim());
      fd.append("role", role);
      fd.append("designation", designation.trim());
      fd.append("status", status);
      fd.append("artist_id", artistId);
      fd.append("notes", notes.trim());
      if (password.trim()) {
        fd.append("password", password.trim());
      }
      if (file) {
        fd.append("avatar", file);
      }

      await onSave(staff.id, fd);
      onClose();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to update staff member";
      setErrorMsg(message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && staff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/80 backdrop-blur-md cursor-pointer"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 15 }}
            transition={{ type: "spring", damping: 26, stiffness: 320 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-staff-modal-title"
            data-testid="edit-staff-modal"
            className="relative w-full max-w-2xl bg-zinc-950 border border-white/10 rounded-3xl shadow-2xl overflow-hidden z-10 my-8 flex flex-col max-h-[90vh]"
          >
            <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-[#C5A059]/60 to-transparent" />

            {/* Header */}
            <div className="flex items-center justify-between px-6 sm:px-8 py-5 border-b border-white/10">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center text-white">
                  <Shield size={18} className="text-[#C5A059]" />
                </div>
                <div>
                  <h3
                    id="edit-staff-modal-title"
                    className="font-serif text-xl text-white font-light"
                  >
                    Edit Staff Member
                  </h3>
                  <p className="text-[11px] font-sans text-white/40 uppercase tracking-wider">
                    Update profile, role permissions, and status
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="text-white/40 hover:text-white p-2.5 rounded-full hover:bg-white/5 transition-colors cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <X size={18} />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6">
              {errorMsg && (
                <div
                  role="alert"
                  className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-sans"
                >
                  {errorMsg}
                </div>
              )}

              {/* Role Selection Tabs */}
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-widest text-white/50 mb-2">
                  Studio Role & Permission Tier *
                </label>
                <div className="grid grid-cols-3 gap-3 font-sans">
                  {(
                    [
                      { id: "artist", label: "Resident Artist", desc: "Artist & Appointments", icon: Palette },
                      { id: "admin", label: "Studio Admin", desc: "Full Admin Access", icon: Shield },
                      { id: "manager", label: "Studio Manager", desc: "Front Desk & Ops", icon: Briefcase },
                    ] as const
                  ).map((r) => {
                    const Icon = r.icon;
                    const isSelected = role === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setRole(r.id)}
                        data-testid={`edit-role-select-${r.id}`}
                        className={`p-3.5 rounded-2xl border text-left flex flex-col gap-1.5 transition-all cursor-pointer ${
                          isSelected
                            ? r.id === "admin"
                              ? "bg-[#C5A059]/20 border-[#C5A059] text-white shadow-lg shadow-[#C5A059]/10"
                              : r.id === "artist"
                              ? "bg-emerald-500/20 border-emerald-400 text-white shadow-lg shadow-emerald-500/10"
                              : "bg-purple-500/20 border-purple-400 text-white shadow-lg shadow-purple-500/10"
                            : "bg-white/5 border-white/10 text-white/60 hover:bg-white/10 hover:text-white"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <Icon size={16} className={isSelected ? "text-white" : "text-white/40"} />
                          {isSelected && <span className="w-2 h-2 rounded-full bg-white" />}
                        </div>
                        <span className="text-xs font-bold uppercase tracking-wider">{r.label}</span>
                        <span className="text-[10px] text-white/40 font-mono">{r.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Name & Email Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-widest text-white/50 mb-2">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Full Name"
                    data-testid="edit-input-staff-name"
                    className="w-full bg-white/5 border border-white/15 focus:border-[#C5A059] rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/20 outline-none transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-widest text-white/50 mb-2">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email address"
                    data-testid="edit-input-staff-email"
                    className="w-full bg-white/5 border border-white/15 focus:border-[#C5A059] rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/20 outline-none transition-colors"
                  />
                </div>
              </div>

              {/* Phone & Status Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-widest text-white/50 mb-2">
                    Direct Phone / WhatsApp
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+977 9800000000"
                    data-testid="edit-input-staff-phone"
                    className="w-full bg-white/5 border border-white/15 focus:border-[#C5A059] rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/20 outline-none transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-widest text-white/50 mb-2">
                    Operational Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as StaffStatus)}
                    data-testid="edit-select-staff-status"
                    className="w-full bg-zinc-900 border border-white/15 focus:border-[#C5A059] rounded-xl px-4 py-3 text-sm text-white outline-none transition-colors cursor-pointer"
                  >
                    <option value="active">Active & In Studio</option>
                    <option value="on_leave">On Leave / Traveling</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              {/* Reset Login Password */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-[11px] font-mono uppercase tracking-widest text-white/50">
                    Reset Login Password (Optional, min 8 chars)
                  </label>
                  <button
                    type="button"
                    onClick={() => setPassword(generateStrongPassword())}
                    className="text-[10px] text-[#C5A059] hover:underline font-mono uppercase cursor-pointer"
                  >
                    Generate Random
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Leave blank to keep current password"
                    data-testid="edit-input-staff-password"
                    className="w-full bg-white/5 border border-white/15 focus:border-[#C5A059] rounded-xl px-4 py-3 pr-12 text-sm text-white placeholder:text-white/20 outline-none transition-colors font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white p-1.5 transition-colors cursor-pointer"
                    title={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                <p className="text-[10px] text-white/40 mt-1.5 font-mono">
                  Only enter a new password if you want to change this staff member&apos;s login credentials.
                </p>
              </div>

              {/* Designation */}
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-widest text-white/50 mb-2">
                  Studio Designation / Specialty Title
                </label>
                <input
                  type="text"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  placeholder="e.g. Studio Director, Tattoo Artist"
                  data-testid="edit-input-staff-designation"
                  className="w-full bg-white/5 border border-white/15 focus:border-[#C5A059] rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/20 outline-none transition-colors"
                />
              </div>

              {/* Link to Resident Artist Profile */}
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-widest text-white/50 mb-2">
                  Link to Public Artist Profile
                </label>
                <select
                  value={artistId}
                  onChange={(e) => setArtistId(e.target.value)}
                  data-testid="edit-select-staff-artist"
                  className="w-full bg-zinc-900 border border-white/15 focus:border-[#C5A059] rounded-xl px-4 py-3 text-sm text-white outline-none transition-colors cursor-pointer"
                >
                  <option value="none">— No linked public artist profile —</option>
                  {artists.map((a) => (
                    <option key={a._id} value={a._id}>
                      {a.name} ({a.specialty || "Resident Artist"})
                    </option>
                  ))}
                </select>
              </div>

              {/* Avatar */}
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-widest text-white/50 mb-2">
                  Profile Avatar Portrait
                </label>
                <div className="flex items-center gap-4">
                  {previewUrl ? (
                    <div className="relative w-16 h-16 rounded-2xl overflow-hidden border border-white/20 shrink-0">
                      <Image src={previewUrl} alt="Preview" fill className="object-cover" />
                    </div>
                  ) : (
                    <div className="w-16 h-16 rounded-2xl bg-white/5 border border-dashed border-white/20 flex items-center justify-center text-white/40 shrink-0">
                      <Upload size={20} />
                    </div>
                  )}
                  <label className="cursor-pointer bg-white/5 hover:bg-white/10 border border-white/15 px-4 py-2.5 rounded-xl text-xs font-sans uppercase tracking-wider text-white transition-colors flex items-center gap-2">
                    <Upload size={14} />
                    <span>{file ? "Change Photo" : "Upload New Photo"}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={handleFileChange}
                      data-testid="edit-input-staff-avatar"
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {/* Internal Notes */}
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-widest text-white/50 mb-2">
                  Confidential Studio Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Private operational notes..."
                  data-testid="edit-input-staff-notes"
                  className="w-full bg-white/5 border border-white/15 focus:border-[#C5A059] rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/20 outline-none transition-colors resize-none"
                />
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between gap-3 pt-4 border-t border-white/10 font-sans">
                {onArchive && staff && !staff.is_archived && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onArchive(staff.id, staff.name);
                    }}
                    data-testid="edit-modal-archive-btn"
                    className="px-4 py-2.5 min-h-[44px] text-xs font-medium tracking-wider uppercase text-[#C5A059] hover:text-white bg-[#C5A059]/10 hover:bg-[#C5A059]/20 border border-[#C5A059]/30 rounded-xl transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    <Archive size={14} />
                    <span>Archive Member</span>
                  </button>
                )}
                <div className="flex items-center gap-3 ml-auto">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-5 py-2.5 min-h-[44px] text-xs font-medium tracking-wider uppercase text-white/60 hover:text-white bg-transparent hover:bg-white/5 rounded-xl border border-white/10 transition-all cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    data-testid="submit-edit-staff"
                    className="bg-white hover:bg-zinc-200 text-black px-6 py-2.5 min-h-[44px] rounded-xl text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50 shadow-lg"
                  >
                    {isSaving ? <RefreshCw size={14} className="animate-spin" /> : <Check size={14} />}
                    <span>{isSaving ? "Saving..." : "Update Staff Member"}</span>
                  </button>
                </div>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
