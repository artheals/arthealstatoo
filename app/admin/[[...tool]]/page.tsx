"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Settings,
  Image as ImageIcon,
  Inbox,
  Users,
  Plus,
  Trash2,
  CheckCircle2,
  ExternalLink,
  Upload,
  RefreshCw,
  LogOut,
  ShieldCheck,
  Clock,
  CalendarCheck,
  CalendarOff,
  Lock,
  Mail,
  Eye,
  EyeOff,
  AlertCircle,
  X,
  Edit2,
  Edit3,
  HeartHandshake,
  BookOpen,
  Sparkles,
  Archive,
  RotateCcw,
  UserPlus,
  PhoneCall,
  Palette,
  Trophy,
  TrendingUp,
  ArrowRight,
  Receipt,
} from "lucide-react";
import {
  getSiteSettings,
  getAllCategories,
  getAllArtwork,
  getAllArtists,
  getAllAftercare,
  getAllHealingProjects,
  imageUrl,
  type Artwork,
  type Artist,
  type Aftercare,
  type HealingProject,
  type Booking,
  type SiteSettings,
} from "@/lib/supabase/queries";
import { supabase } from "@/lib/supabase/client";
import { normalizeSelectedWorksLimit } from "@/lib/selected-works";
import ConfirmationModal, { type ConfirmationVariant } from "@/components/ui/ConfirmationModal";
import MediaGalleryHub from "@/components/admin/MediaGalleryHub";
import BookingsEngine from "@/components/admin/BookingsEngine";
import StudioBookingCalendar from "@/components/admin/StudioBookingCalendar";
import StudioSettlementView from "@/components/admin/StudioSettlementView";
import EmailAutomationCard from "@/components/admin/EmailAutomationCard";
import { formatNpr } from "@/lib/finance";
import { getStudioDateString } from "@/lib/slots";
import {
  AdminCardHubGrid,
  AdminSectionBreadcrumb,
  type AdminTabId,
  type AdminSectionCardItem,
} from "@/components/admin/AdminNavigation";
import EditArtistModal from "@/components/ui/EditArtistModal";
import EditAftercareModal from "@/components/ui/EditAftercareModal";
import EditHealingProjectModal from "@/components/ui/EditHealingProjectModal";
import AddStaffModal from "@/components/ui/AddStaffModal";
import EditStaffModal from "@/components/ui/EditStaffModal";
import NotificationPreviewModal from "@/components/ui/NotificationPreviewModal";
import ManualBookingModal, { type ManualBookingPrefill } from "@/components/ui/ManualBookingModal";
import CalendarBlockModal from "@/components/ui/CalendarBlockModal";
import EditBookingModal from "@/components/ui/EditBookingModal";
import CompleteSessionModal, {
  type CompleteSessionPayload,
} from "@/components/ui/CompleteSessionModal";
import type {
  CalendarBlock,
  SettlementEntry,
  SettlementEntryType,
} from "@/types/supabase";
import ConfirmBookingModal, {
  type ConfirmBookingSchedulePayload,
} from "@/components/ui/ConfirmBookingModal";
import { extractHealingParagraphs } from "@/lib/healing-content";
import {
  optimizeImageForUpload,
  validateClientImageFile,
  MAX_SERVER_IMAGE_BYTES,
} from "@/lib/image-optimize";
import type { StaffMember } from "@/types/supabase";

const ALL_ADMIN_TABS: readonly AdminTabId[] = [
  "overview",
  "analytics",
  "bookings",
  "settlement",
  "staff",
  "portfolio",
  "artists",
  "aftercare",
  "healingProjects",
  "settings",
];

function sanitizeTabForRole(
  raw: string | null | undefined,
  role?: string | null
): AdminTabId {
  const candidate = (raw || "").trim() as AdminTabId;
  if (!ALL_ADMIN_TABS.includes(candidate)) return "overview";
  if (role === "artist") {
    return candidate === "bookings" || candidate === "settlement"
      ? candidate
      : "overview";
  }
  if (role !== "admin" && (candidate === "staff" || candidate === "settings")) {
    return "overview";
  }
  return candidate;
}

export default function CustomAdminDashboard() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [currentUser, setCurrentUser] = useState<{
    id?: string;
    name: string;
    email: string;
    role: "admin" | "artist" | "manager";
    designation?: string;
    avatarUrl?: string;
  } | null>(null);

  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [authError, setAuthError] = useState("");

  // Hub & Spoke Active Section (URL-synced via ?section=...)
  const [activeTab, setActiveTab] = useState<AdminTabId>("overview");

  // Analytics & Leaderboard State
  const [analyticsData, setAnalyticsData] = useState<{
    summary: {
      totalBookings: number;
      totalAttributed: number;
      directStudioCount: number;
      totalConfirmed: number;
      totalCompleted: number;
      totalPending: number;
    };
    leaderboard: {
      id?: string;
      name: string;
      email: string;
      role: string;
      designation: string;
      avatarUrl: string;
      isArchived?: boolean;
      totalReferred: number;
      confirmedCount: number;
      completedCount: number;
      pendingCount: number;
      cancelledCount: number;
      conversionRate: number;
      recentBookings: {
        ref: string;
        clientName: string;
        date: string;
        status: string;
        source: string;
      }[];
    }[];
  } | null>(null);
  const [isLoadingAnalytics, setIsLoadingAnalytics] = useState(false);

  // Studio Settings State
  const [settings, setSettings] = useState({
    studioName: "Art Heals Tattoo Studio",
    tagline: "Tattoo Studio & Gallery — Kathmandu, Nepal. Walk-ins & Appointments.",
    phone: "+977 9800000000",
    email: "Artheals.111@gmail.com",
    address: "Thamel, Kathmandu, Nepal",
    hours: "10:00 – 20:00 DAILY",
    openTime: "10:00",
    closeTime: "20:00",
    isTemporarilyClosed: false,
    closureReason: "",
    closedDays: [] as string[],
    slotDuration: 120,
    bufferMinutes: 30,
    maxBookingsPerSlot: 2,
    blockedDates: [] as string[],
    instagram: "https://www.instagram.com/artheals_tattooandgallery/",
    googleMapsUrl: "https://www.google.com/maps/place/Art+Heals.+Tattoo+and+Gallery/",
  });

  const [siteMediaSettings, setSiteMediaSettings] = useState<SiteSettings | null>(null);
  const [categories, setCategories] = useState<string[]>([]);

  const [artworks, setArtworks] = useState<Artwork[]>([]);
  const [artists, setArtists] = useState<Artist[]>([]);
  const [aftercareList, setAftercareList] = useState<Aftercare[]>([]);
  const [healingProjects, setHealingProjects] = useState<HealingProject[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [calendarBlocks, setCalendarBlocks] = useState<CalendarBlock[]>([]);
  const [calendarArtistFocus, setCalendarArtistFocus] = useState<string | undefined>(undefined);
  const [settlementEntries, setSettlementEntries] = useState<SettlementEntry[]>([]);
  const [completingBooking, setCompletingBooking] = useState<Booking | null>(null);
  const [isBlockModalOpen, setIsBlockModalOpen] = useState(false);
  const [blockModalPrefill, setBlockModalPrefill] = useState<{
    date?: string;
    artistName?: string;
  } | null>(null);
  const [isManualBookingOpen, setIsManualBookingOpen] = useState(false);
  const [manualBookingPrefill, setManualBookingPrefill] =
    useState<ManualBookingPrefill | null>(null);
  const [editingBooking, setEditingBooking] = useState<Booking | null>(null);
  const [isEditBookingOpen, setIsEditBookingOpen] = useState(false);
  const [confirmingBooking, setConfirmingBooking] = useState<Booking | null>(null);
  const [previewBooking, setPreviewBooking] = useState<Booking | null>(null);
  const [newBlockedDateInput, setNewBlockedDateInput] = useState("");
  const [isUpdatingBooking, setIsUpdatingBooking] = useState<string | null>(null);
  const [expandedImage, setExpandedImage] = useState<string | null>(null);

  // Form State for Adding Artist
  const [newArtistName, setNewArtistName] = useState("");
  const [newArtistSpecialty, setNewArtistSpecialty] = useState("");
  const [newArtistBio, setNewArtistBio] = useState("");
  const [newArtistInstagram, setNewArtistInstagram] = useState("");
  const [selectedArtistFile, setSelectedArtistFile] = useState<File | null>(null);
  const [editingArtist, setEditingArtist] = useState<Artist | null>(null);

  // Staff Management State
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [isAddStaffOpen, setIsAddStaffOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [staffRoleFilter, setStaffRoleFilter] = useState<"all" | "admin" | "artist" | "manager">("all");
  const [staffStatusFilter, setStaffStatusFilter] = useState<"all" | "active" | "on_leave" | "inactive">("all");
  const [staffRosterView, setStaffRosterView] = useState<"active" | "archived">("active");

  // Form State for Adding Aftercare
  const [newAftercareTitle, setNewAftercareTitle] = useState("");
  const [newAftercareStage, setNewAftercareStage] = useState("");
  const [newAftercareInstructions, setNewAftercareInstructions] = useState("");
  const [newAftercareWarning, setNewAftercareWarning] = useState("");
  const [isSavingAftercare, setIsSavingAftercare] = useState(false);
  const [editingAftercare, setEditingAftercare] = useState<Aftercare | null>(null);

  // Form State for Adding Healing Project
  const [newProjectTitle, setNewProjectTitle] = useState("");
  const [newProjectSubtitle, setNewProjectSubtitle] = useState("");
  const [newProjectExcerpt, setNewProjectExcerpt] = useState("");
  const [newProjectContent, setNewProjectContent] = useState("");
  const [selectedProjectFile, setSelectedProjectFile] = useState<File | null>(null);
  const [isSavingProject, setIsSavingProject] = useState(false);
  const [editingProject, setEditingProject] = useState<HealingProject | null>(null);

  // Confirmation Modal State (Matches luxury studio aesthetics)
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title?: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    variant?: ConfirmationVariant;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: "",
    message: "",
    confirmText: "Confirm",
    cancelText: "Cancel",
    variant: "default",
    onConfirm: () => {},
  });


  // Loading & Toast States
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isSavingCategories, setIsSavingCategories] = useState(false);
  const [isUploadingArtist, setIsUploadingArtist] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [settingsSavedFlash, setSettingsSavedFlash] = useState(false);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentUserRoleRef = useRef<"admin" | "artist" | "manager" | null>(null);

  useEffect(() => {
    currentUserRoleRef.current = currentUser?.role ?? null;
  }, [currentUser]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage("");
      toastTimerRef.current = null;
    }, 4000);
  }, []);

  // Hub & Spoke URL-synced navigation (supports browser Back/Forward & refresh)
  const navigateToTab = useCallback(
    (nextTab: AdminTabId, options?: { replace?: boolean }) => {
      const safeTab = sanitizeTabForRole(nextTab, currentUserRoleRef.current);
      if (safeTab !== "bookings") {
        setCalendarArtistFocus(undefined);
      }
      setActiveTab(safeTab);
      if (typeof window !== "undefined") {
        const nextUrl =
          safeTab === "overview"
            ? "/admin"
            : `/admin?section=${encodeURIComponent(safeTab)}`;
        if (options?.replace) {
          window.history.replaceState({ section: safeTab }, "", nextUrl);
        } else if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
          window.history.pushState({ section: safeTab }, "", nextUrl);
        }
        window.scrollTo({ top: 0, behavior: "auto" });
      }
    },
    []
  );

  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      setActiveTab(sanitizeTabForRole(params.get("section"), currentUserRoleRef.current));
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const loadAnalytics = useCallback(async () => {
    try {
      setIsLoadingAnalytics(true);
      const res = await fetch("/api/admin/analytics");
      if (res.ok) {
        const data = await res.json();
        setAnalyticsData(data);
      }
    } catch (err) {
      console.warn("Error loading analytics:", err);
    } finally {
      setIsLoadingAnalytics(false);
    }
  }, []);

  // Load live data from Supabase in parallel, scoped to the user's role
  const loadData = useCallback(async (roleOverride?: "admin" | "artist" | "manager") => {
    const role = roleOverride ?? currentUserRoleRef.current;
    try {
      const [
        siteData,
        catData,
        artData,
        artistData,
        aftercareData,
        projectData,
        bookRes,
        blocksRes,
        settlementsRes,
        staffRes,
      ] = await Promise.all([
        getSiteSettings(false),
        role === "artist" ? Promise.resolve(null) : getAllCategories(false),
        role === "artist" ? Promise.resolve(null) : getAllArtwork(false),
        getAllArtists(false),
        role === "artist" ? Promise.resolve(null) : getAllAftercare(false),
        role === "artist" ? Promise.resolve(null) : getAllHealingProjects(false),
        fetch("/api/admin/bookings"),
        fetch("/api/admin/calendar-blocks"),
        fetch("/api/admin/settlements"),
        role === "admin" ? fetch("/api/admin/staff") : Promise.resolve(null),
      ]);

      if (siteData) {
        setSiteMediaSettings(siteData);
        setSettings((prev) => ({
          ...prev,
          studioName: siteData.studioName || prev.studioName,
          tagline: siteData.tagline || prev.tagline,
          phone: siteData.phone || prev.phone,
          email: siteData.email || prev.email,
          address: siteData.address || prev.address,
          hours: siteData.hours || prev.hours,
          openTime: siteData.openTime || prev.openTime,
          closeTime: siteData.closeTime || prev.closeTime,
          isTemporarilyClosed: Boolean(siteData.isTemporarilyClosed),
          closureReason: siteData.closureReason || prev.closureReason,
          closedDays: Array.isArray(siteData.closedDays) ? siteData.closedDays : [],
          slotDuration: typeof siteData.slotDuration === "number" ? siteData.slotDuration : prev.slotDuration,
          bufferMinutes: typeof siteData.bufferMinutes === "number" ? siteData.bufferMinutes : prev.bufferMinutes,
          maxBookingsPerSlot: typeof siteData.maxBookingsPerSlot === "number" ? siteData.maxBookingsPerSlot : prev.maxBookingsPerSlot,
          blockedDates: Array.isArray(siteData.blockedDates) ? siteData.blockedDates : [],
          instagram: siteData.instagram || prev.instagram,
          googleMapsUrl: siteData.googleMapsUrl || prev.googleMapsUrl,
        }));
      }

      if (catData && catData.length > 0) {
        setCategories(catData.map((c) => c.title));
      }
      if (artData) setArtworks(artData);
      if (artistData) setArtists(artistData);
      if (aftercareData) setAftercareList(aftercareData);
      if (projectData) setHealingProjects(projectData);

      if (bookRes && bookRes.ok) {
        const bookJson = await bookRes.json();
        setBookings(bookJson.bookings || []);
      }

      if (blocksRes && blocksRes.ok) {
        const blocksJson = await blocksRes.json();
        setCalendarBlocks(blocksJson.blocks || []);
      }

      if (settlementsRes && settlementsRes.ok) {
        const settlementJson = await settlementsRes.json();
        setSettlementEntries(settlementJson.entries || []);
      }

      if (staffRes && staffRes.ok) {
        const staffJson = await staffRes.json();
        setStaffList(staffJson.staff || []);
      }

      if (role === "admin" || role === "manager") {
        await loadAnalytics();
      }
    } catch (e) {
      console.error("Error loading Supabase data:", e);
    }
  }, [loadAnalytics]);

  // Check Supabase SSR Cookie Session on Mount
  useEffect(() => {
    const checkSession = async () => {
      try {
        const res = await fetch("/api/admin/auth");
        if (res.ok) {
          const data = await res.json();
          if (data.authenticated) {
            setIsAuthenticated(true);
            if (data.user) {
              currentUserRoleRef.current = data.user.role;
              setCurrentUser(data.user);
            }
            if (typeof window !== "undefined") {
              const params = new URLSearchParams(window.location.search);
              const restoredTab = sanitizeTabForRole(params.get("section"), data.user?.role);
              setActiveTab(restoredTab);
            }
            await loadData(data.user?.role);
          }
        }
      } catch (err) {
        console.error("Session check error:", err);
      } finally {
        setIsCheckingSession(false);
      }
    };
    checkSession();
  }, [loadData]);

  // Supabase Realtime Channel: Listen for new incoming bookings (Admin/Manager only)
  useEffect(() => {
    if (!isAuthenticated || currentUser?.role === "artist") return;

    const channel = supabase
      .channel("atelier-live-bookings")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "bookings" },
        (payload: { new?: { booking_ref?: string; client_name?: string } }) => {
          const ref = payload.new?.booking_ref || "New Booking";
          const client = payload.new?.client_name || "Client";
          showToast(`Live Booking: ${ref} — ${client}`);
          loadData();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [isAuthenticated, currentUser?.role, loadData, showToast]);

  // Handle Email & Password Submission via Supabase Auth
  const handleLogin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!emailInput.trim() || !passwordInput) {
      setAuthError("Please provide both email and password.");
      return;
    }

    setIsAuthenticating(true);
    setAuthError("");

    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: emailInput.trim(), password: passwordInput }),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        setIsAuthenticated(true);
        if (data.user) {
          currentUserRoleRef.current = data.user.role;
          setCurrentUser(data.user);
        }
        if (typeof window !== "undefined") {
          const params = new URLSearchParams(window.location.search);
          const restoredTab = sanitizeTabForRole(params.get("section"), data.user?.role);
          setActiveTab(restoredTab);
        }
        setPasswordInput("");
        await loadData(data.user?.role);
        showToast(`Welcome back, ${data.user?.name || "Studio Admin"}.`);
      } else {
        setAuthError(data.error || "Invalid email or password. Please try again.");
      }
    } catch {
      setAuthError("Authentication server error. Please try again.");
    } finally {
      setIsAuthenticating(false);
    }
  };

  // Handle Logout
  const handleLogout = async () => {
    try {
      await fetch("/api/admin/auth", { method: "DELETE" });
    } catch {}
    currentUserRoleRef.current = null;
    setIsAuthenticated(false);
    setCurrentUser(null);
    setBookings([]);
    setCalendarBlocks([]);
    setCalendarArtistFocus(undefined);
    setSettlementEntries([]);
    setCompletingBooking(null);
    setStaffList([]);
    setAnalyticsData(null);
    setActiveTab("overview");
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", "/admin");
    }
    showToast("Signed out of Studio Dashboard.");
  };

  // 1. Save Studio Settings
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingSettings(true);
    setSettingsSavedFlash(false);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      if (res.ok) {
        showToast("Studio Settings updated successfully in Supabase!");
        setSettingsSavedFlash(true);
        window.scrollTo({ top: 0, behavior: "smooth" });
        setTimeout(() => setSettingsSavedFlash(false), 5000);
      } else {
        const errData = await res.json().catch(() => null);
        showToast(errData?.error || "Failed to save settings");
      }
    } catch {
      showToast("Error updating settings");
    } finally {
      setIsSavingSettings(false);
    }
  };

  // 2. Media & Gallery Category / Artwork / Site Visual Helpers
  const handleRemoveCategory = (index: number, usageCount: number) => {
    const targetTag = categories[index];
    if (usageCount > 0) {
      showToast(
        `Cannot remove "${targetTag}" while ${usageCount} artwork${usageCount === 1 ? "" : "s"} use it — edit those artworks first.`
      );
      return;
    }
    setConfirmModal({
      isOpen: true,
      title: "Remove Style Tab",
      message: `Are you sure you want to remove the "${targetTag}" style tab from the Gallery Sub-Header?`,
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        const updated = categories.filter((_, i) => i !== index);
        setCategories(updated);
        await saveCategoriesToBackend(updated);
      },
    });
  };

  const saveCategoriesToBackend = async (list: string[]) => {
    setCategories(list);
    setIsSavingCategories(true);
    try {
      const res = await fetch("/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ categoriesList: list }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok) {
        if (Array.isArray(data?.skippedInUse) && data.skippedInUse.length > 0) {
          showToast(
            `Kept "${data.skippedInUse.join(", ")}" because artworks still use it.`
          );
          await loadData();
        } else {
          showToast("Gallery style tabs updated!");
        }
      } else {
        showToast(data?.error || "Failed to save categories");
        await loadData();
      }
    } catch {
      showToast("Error saving categories");
      await loadData();
    } finally {
      setIsSavingCategories(false);
    }
  };

  const handleRenameCategory = async (oldTitle: string, newTitle: string) => {
    setIsSavingCategories(true);
    try {
      const res = await fetch("/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "rename", oldTitle, newTitle }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        showToast(`Renamed "${oldTitle}" to "${newTitle}"!`);
        await loadData();
      } else {
        showToast(data?.error || "Failed to rename style tab");
      }
    } catch {
      showToast("Error renaming style tab");
    } finally {
      setIsSavingCategories(false);
    }
  };

  const selectedWorksLimit = normalizeSelectedWorksLimit(
    siteMediaSettings?.selectedWorksLimit
  );

  const handleChangeFeaturedLimit = async (nextLimit: number) => {
    const previousLimit = selectedWorksLimit;
    setSiteMediaSettings((prev) => ({
      ...(prev || {}),
      selectedWorksLimit: nextLimit,
    }));
    try {
      const fd = new FormData();
      fd.append("action", "set_featured_limit");
      fd.append("limit", String(nextLimit));
      const res = await fetch("/api/admin/artwork", { method: "POST", body: fd });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        showToast(`Homepage Selected Works limit updated to ${nextLimit} pieces.`);
      } else {
        setSiteMediaSettings((prev) => ({
          ...(prev || {}),
          selectedWorksLimit: previousLimit,
        }));
        showToast(data?.error || "Failed to update Homepage Selected Works limit");
      }
    } catch {
      setSiteMediaSettings((prev) => ({
        ...(prev || {}),
        selectedWorksLimit: previousLimit,
      }));
      showToast("Error updating Homepage Selected Works limit");
    }
  };

  const handleToggleFeaturedArtwork = async (item: Artwork) => {
    const nextFeatured = !item.featured;
    if (nextFeatured && artworks.filter((a) => a.featured).length >= selectedWorksLimit) {
      showToast(
        `All ${selectedWorksLimit} Homepage featured slots are filled — increase the Homepage limit or unstar one piece first.`
      );
      return;
    }
    setArtworks((prev) =>
      prev.map((a) => (a._id === item._id ? { ...a, featured: nextFeatured } : a))
    );
    try {
      const fd = new FormData();
      fd.append("action", "toggle_featured");
      fd.append("id", item._id);
      fd.append("featured", String(nextFeatured));
      const res = await fetch("/api/admin/artwork", { method: "POST", body: fd });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        showToast(
          nextFeatured
            ? `"${item.title}" featured on Homepage!`
            : `"${item.title}" removed from Homepage Selected Works.`
        );
      } else {
        showToast(data?.error || "Failed to update featured status");
        await loadData();
      }
    } catch {
      showToast("Error updating featured status");
      await loadData();
    }
  };

  const handleSiteMediaUpdated = (
    slot: "hero" | "studioHome" | "studioInterior" | "studioWorkstation",
    nextUrl: string,
    message: string
  ) => {
    const fieldMap: Record<
      "hero" | "studioHome" | "studioInterior" | "studioWorkstation",
      keyof SiteSettings
    > = {
      hero: "hero_image_url",
      studioHome: "studio_image_url",
      studioInterior: "studio_page_interior_image_url",
      studioWorkstation: "studio_page_workstation_image_url",
    };
    const field = fieldMap[slot];
    setSiteMediaSettings((prev) => ({ ...(prev || {}), [field]: nextUrl }));
    showToast(message);
  };

  // 4. Delete Artwork
  const handleDeleteArtwork = (id: string) => {
    setConfirmModal({
      isOpen: true,
      title: "Delete Artwork",
      message: "Are you sure you want to delete this tattoo artwork?",
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        try {
          // Optimistic update
          setArtworks((prev) => prev.filter((a) => a._id !== id));
          
          const fd = new FormData();
          fd.append("action", "delete");
          fd.append("id", id);
          const res = await fetch("/api/admin/artwork", { method: "POST", body: fd });
          
          if (res.ok) {
            showToast("Artwork deleted from Supabase!");
            await loadData();
          } else {
            const data = await res.json();
            showToast(data.error || "Failed to delete artwork");
            await loadData(); // Revert optimistic update
          }
        } catch {
          showToast("Error deleting artwork");
          await loadData(); // Revert optimistic update
        }
      },
    });
  };

  // 5. Upload / Add Resident Artist
  const handleAddArtist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newArtistName || !newArtistSpecialty) return;
    setIsUploadingArtist(true);

    try {
      const fd = new FormData();
      fd.append("name", newArtistName);
      fd.append("specialty", newArtistSpecialty);
      fd.append("bio", newArtistBio);
      fd.append("instagram", newArtistInstagram);
      if (selectedArtistFile) {
        const check = validateClientImageFile(selectedArtistFile);
        if (!check.ok) {
          showToast(check.error);
          return;
        }
        const optimized = await optimizeImageForUpload(selectedArtistFile, {
          maxDimension: 1200,
          quality: 0.86,
        });
        if (optimized.file.size > MAX_SERVER_IMAGE_BYTES) {
          showToast("Portrait photo exceeds 10 MB even after optimization. Please choose a smaller image.");
          return;
        }
        fd.append("avatar", optimized.file);
      }

      const res = await fetch("/api/admin/artists", {
        method: "POST",
        body: fd,
      });

      if (res.ok) {
        showToast("Artist added successfully to Supabase!");
        setNewArtistName("");
        setNewArtistSpecialty("");
        setNewArtistBio("");
        setNewArtistInstagram("");
        setSelectedArtistFile(null);
        await loadData();
      } else {
        const err = await res.json().catch(() => null);
        showToast(err?.error || "Failed to add artist");
      }
    } catch {
      showToast("Error adding artist");
    } finally {
      setIsUploadingArtist(false);
    }
  };

  const handleUpdateArtist = async (id: string, fd: FormData) => {
    try {
      const res = await fetch("/api/admin/artists", {
        method: "POST",
        body: fd,
      });

      if (res.ok) {
        showToast("Artist updated successfully in Supabase!");
        await loadData();
      } else {
        const data = await res.json();
        showToast(data.error || "Failed to update artist");
      }
    } catch {
      showToast("Error updating artist");
    }
  };

  // 6. Delete Artist
  const handleDeleteArtist = (id: string) => {
    setConfirmModal({
      isOpen: true,
      title: "Remove Artist",
      message: "Are you sure you want to remove this resident artist?",
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        try {
          // Optimistic update
          setArtists((prev) => prev.filter((a) => a._id !== id));

          const fd = new FormData();
          fd.append("action", "delete");
          fd.append("id", id);
          const res = await fetch("/api/admin/artists", { method: "POST", body: fd });
          
          if (res.ok) {
            showToast("Artist removed from Supabase!");
            await loadData();
          } else {
            const data = await res.json();
            showToast(data.error || "Failed to delete artist");
            await loadData();
          }
        } catch {
          showToast("Error removing artist");
          await loadData();
        }
      },
    });
  };

  // Staff Management Handlers
  const handleAddStaff = async (fd: FormData) => {
    try {
      const res = await fetch("/api/admin/staff", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(`Staff member "${data.staff.name}" onboarded successfully!`);
        await loadData();
      } else {
        throw new Error(data.error || "Failed to add staff member");
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Error onboarding staff member");
      throw err;
    }
  };

  const handleUpdateStaff = async (id: string, fd: FormData) => {
    try {
      const res = await fetch("/api/admin/staff", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(`Staff member "${data.staff.name}" updated successfully!`);
        await loadData();
      } else {
        throw new Error(data.error || "Failed to update staff member");
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Error updating staff member");
      throw err;
    }
  };

  const handleArchiveStaff = (id: string, name: string) => {
    setConfirmModal({
      isOpen: true,
      title: "Archive Staff Member",
      message: `Are you sure you want to archive "${name}"? Their past client bookings, referral commissions, and studio analytics will remain permanently preserved, but their active login will be disabled and they will be removed from the active studio roster.`,
      variant: "archive",
      confirmText: "Archive Staff Member",
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        try {
          setStaffList((prev) =>
            prev.map((s) =>
              s.id === id
                ? { ...s, is_archived: true, archived_at: new Date().toISOString() }
                : s
            )
          );
          const fd = new FormData();
          fd.append("action", "archive");
          fd.append("id", id);
          const res = await fetch("/api/admin/staff", { method: "POST", body: fd });
          if (res.ok) {
            showToast(`Staff member "${name}" moved to archive`);
            await loadData();
          } else {
            const data = await res.json();
            showToast(data.error || "Failed to archive staff member");
            await loadData();
          }
        } catch {
          showToast("Error archiving staff member");
          await loadData();
        }
      },
    });
  };

  const handleRestoreStaff = (id: string, name: string) => {
    setConfirmModal({
      isOpen: true,
      title: "Restore Staff Member",
      message: `Restore "${name}" back to the active studio staff roster? They will be able to log in to their workstation and accept studio appointments again.`,
      variant: "restore",
      confirmText: "Restore to Active",
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        try {
          setStaffList((prev) =>
            prev.map((s) =>
              s.id === id
                ? { ...s, is_archived: false, archived_at: null }
                : s
            )
          );
          const fd = new FormData();
          fd.append("action", "restore");
          fd.append("id", id);
          const res = await fetch("/api/admin/staff", { method: "POST", body: fd });
          if (res.ok) {
            showToast(`Staff member "${name}" restored to active roster`);
            await loadData();
          } else {
            const data = await res.json();
            showToast(data.error || "Failed to restore staff member");
            await loadData();
          }
        } catch {
          showToast("Error restoring staff member");
          await loadData();
        }
      },
    });
  };

  const handleDeleteStaff = (id: string, name: string) => {
    setConfirmModal({
      isOpen: true,
      title: "Permanently Delete Staff Member",
      message: `PERMANENT ACTION: Are you sure you want to permanently delete "${name}"? This action completely erases their profile and credentials from the database and authentication system. (If this person was an artist or staff who recently departed, consider Archiving them instead to preserve analytics).`,
      variant: "danger",
      confirmText: "Delete Permanently",
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        try {
          setStaffList((prev) => prev.filter((s) => s.id !== id));
          const fd = new FormData();
          fd.append("action", "delete");
          fd.append("id", id);
          const res = await fetch("/api/admin/staff", { method: "POST", body: fd });
          if (res.ok) {
            showToast("Staff member permanently removed from studio roster");
            await loadData();
          } else {
            const data = await res.json();
            showToast(data.error || "Failed to remove staff member");
            await loadData();
          }
        } catch {
          showToast("Error deleting staff member");
          await loadData();
        }
      },
    });
  };



  // 7. Add Aftercare Stage
  const handleAddAftercare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAftercareTitle || !newAftercareStage) return;
    setIsSavingAftercare(true);

    try {
      const instructions = newAftercareInstructions
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch("/api/admin/aftercare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newAftercareTitle,
          stage: newAftercareStage,
          instructions,
          warningNote: newAftercareWarning,
        }),
      });

      if (res.ok) {
        showToast("Aftercare phase added to Supabase!");
        setNewAftercareTitle("");
        setNewAftercareStage("");
        setNewAftercareInstructions("");
        setNewAftercareWarning("");
        await loadData();
      } else {
        const err = await res.json().catch(() => null);
        showToast(err?.error || "Failed to add aftercare phase");
      }
    } catch {
      showToast("Error adding aftercare phase");
    } finally {
      setIsSavingAftercare(false);
    }
  };

  // 8. Update Aftercare Stage
  const handleUpdateAftercare = async (
    id: string,
    data: { title: string; stage: string; instructions: string[]; warningNote: string }
  ) => {
    try {
      const res = await fetch("/api/admin/aftercare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update", id, ...data }),
      });

      if (res.ok) {
        showToast("Aftercare phase updated!");
        await loadData();
      } else {
        const err = await res.json().catch(() => null);
        showToast(err?.error || "Failed to update aftercare");
      }
    } catch {
      showToast("Error updating aftercare");
    }
  };

  // 9. Delete Aftercare Stage
  const handleDeleteAftercare = (id: string) => {
    setConfirmModal({
      isOpen: true,
      title: "Delete Aftercare Phase",
      message: "Are you sure you want to delete this aftercare recovery phase?",
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        try {
          const res = await fetch("/api/admin/aftercare", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "delete", id }),
          });

          if (res.ok) {
            showToast("Aftercare phase deleted!");
            await loadData();
          } else {
            const data = await res.json();
            showToast(data.error || "Failed to delete aftercare");
            await loadData();
          }
        } catch {
          showToast("Error deleting aftercare");
          await loadData();
        }
      },
    });
  };

  // 10. Add Healing Project
  const handleAddHealingProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectTitle || !newProjectSubtitle || !newProjectExcerpt) {
      showToast("Please provide title, subtitle, and excerpt");
      return;
    }
    setIsSavingProject(true);

    try {
      const fd = new FormData();
      fd.append("title", newProjectTitle);
      fd.append("subtitle", newProjectSubtitle);
      fd.append("excerpt", newProjectExcerpt);
      fd.append("content", newProjectContent);
      if (selectedProjectFile) {
        const check = validateClientImageFile(selectedProjectFile);
        if (!check.ok) {
          showToast(check.error);
          return;
        }
        const optimized = await optimizeImageForUpload(selectedProjectFile, {
          maxDimension: 1600,
          quality: 0.86,
        });
        if (optimized.file.size > MAX_SERVER_IMAGE_BYTES) {
          showToast("Cover photo exceeds 10 MB even after optimization. Please pick a smaller image.");
          return;
        }
        fd.append("coverImage", optimized.file);
      }

      const res = await fetch("/api/admin/healing-projects", {
        method: "POST",
        body: fd,
      });

      if (res.ok) {
        showToast("Healing project published to Supabase!");
        setNewProjectTitle("");
        setNewProjectSubtitle("");
        setNewProjectExcerpt("");
        setNewProjectContent("");
        setSelectedProjectFile(null);
        await loadData();
      } else {
        const err = await res.json().catch(() => null);
        showToast(err?.error || "Failed to publish healing project");
      }
    } catch {
      showToast("Error publishing healing project");
    } finally {
      setIsSavingProject(false);
    }
  };

  // 11. Update Healing Project
  const handleUpdateHealingProject = async (id: string, fd: FormData) => {
    try {
      const res = await fetch("/api/admin/healing-projects", {
        method: "POST",
        body: fd,
      });

      if (res.ok) {
        showToast("Healing project updated!");
        await loadData();
      } else {
        const err = await res.json().catch(() => null);
        showToast(err?.error || "Failed to update project");
      }
    } catch {
      showToast("Error updating healing project");
    }
  };

  // 12. Delete Healing Project
  const handleDeleteHealingProject = (id: string) => {
    setConfirmModal({
      isOpen: true,
      title: "Delete Healing Project",
      message: "Are you sure you want to permanently delete this story from the journal?",
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        try {
          const fd = new FormData();
          fd.append("action", "delete");
          fd.append("id", id);

          const res = await fetch("/api/admin/healing-projects", {
            method: "POST",
            body: fd,
          });

          if (res.ok) {
            showToast("Healing project deleted!");
            await loadData();
          } else {
            const data = await res.json();
            showToast(data.error || "Failed to delete project");
            await loadData();
          }
        } catch {
          showToast("Error deleting project");
          await loadData();
        }
      },
    });
  };

  // 13. Booking Engine Handlers
  const handleUpdateBookingStatus = async (id: string, status: Booking["status"]) => {
    setIsUpdatingBooking(id);
    try {
      const res = await fetch("/api/admin/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const syncedBooking: Booking | undefined = data.booking;
        setBookings((prev) =>
          prev.map((b) =>
            b._id === id
              ? syncedBooking
                ? { ...b, ...syncedBooking }
                : { ...b, status }
              : b
          )
        );
        const liveSent = Boolean(data.notification?.deliveredLive);
        if (status === "completed" && liveSent) {
          showToast("Session marked completed — Aftercare & Review email sent!");
        } else if (status === "confirmed" && liveSent) {
          showToast("Booking confirmed — Confirmation email sent to client!");
        } else {
          showToast(`Booking marked as ${status}!`);
        }
        if (currentUserRoleRef.current !== "artist") {
          loadAnalytics();
        }
        if (status === "confirmed") {
          const target = syncedBooking || bookings.find((b) => b._id === id);
          if (target) {
            setPreviewBooking({ ...target, status: "confirmed" });
          }
        }
      } else {
        showToast(data.error || "Failed to update booking");
      }
    } catch {
      showToast("Network error updating booking");
    } finally {
      setIsUpdatingBooking(null);
    }
  };

  const handleConfirmBookingWithSchedule = async (
    payload: ConfirmBookingSchedulePayload
  ) => {
    setIsUpdatingBooking(payload.id);
    try {
      const res = await fetch("/api/admin/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: payload.id,
          status: "confirmed",
          requestedDate: payload.requestedDate,
          requestedTimeSlot: payload.requestedTimeSlot,
          preferredArtist: payload.preferredArtist,
          adminNotes: payload.adminNotes,
          ...(payload.depositAmount !== undefined
            ? {
                depositAmount: payload.depositAmount,
                depositStatus: payload.depositStatus,
                paymentMethod: payload.paymentMethod,
              }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to confirm booking");
      }

      const syncedBooking: Booking | undefined = data.booking;
      setBookings((prev) =>
        prev.map((b) =>
          b._id === payload.id
            ? syncedBooking
              ? { ...b, ...syncedBooking }
              : {
                  ...b,
                  status: "confirmed",
                  requestedDate: payload.requestedDate,
                  requestedTimeSlot: payload.requestedTimeSlot,
                  preferredArtist: payload.preferredArtist,
                  adminNotes: payload.adminNotes,
                  ...(payload.depositAmount !== undefined
                    ? {
                        depositAmount: payload.depositAmount,
                        depositStatus: payload.depositStatus,
                        paymentMethod: payload.paymentMethod,
                      }
                    : {}),
                }
            : b
        )
      );

      const liveSent = Boolean(data.notification?.deliveredLive);
      showToast(
        liveSent
          ? `Confirmed (${payload.requestedTimeSlot}) — Confirmation email sent!`
          : `Confirmed for ${payload.requestedTimeSlot}!`
      );
      if (currentUserRoleRef.current !== "artist") {
        loadAnalytics();
      }

      const target = syncedBooking || bookings.find((b) => b._id === payload.id);
      if (target) {
        setPreviewBooking({
          ...target,
          status: "confirmed",
          requestedDate: payload.requestedDate,
          requestedTimeSlot: payload.requestedTimeSlot,
          preferredArtist: payload.preferredArtist,
        });
      }
    } finally {
      setIsUpdatingBooking(null);
    }
  };

  const handleCompleteBookingWithPayment = async (
    payload: CompleteSessionPayload
  ) => {
    setIsUpdatingBooking(payload.id);
    try {
      const res = await fetch("/api/admin/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: payload.id,
          status: "completed",
          depositAmount: payload.depositAmount,
          depositStatus: payload.depositStatus,
          finalPayment: payload.finalPayment,
          tipAmount: payload.tipAmount,
          paymentMethod: payload.paymentMethod,
          adminNotes: payload.adminNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to complete session");
      }

      const syncedBooking: Booking | undefined = data.booking;
      setBookings((prev) =>
        prev.map((b) =>
          b._id === payload.id
            ? syncedBooking
              ? { ...b, ...syncedBooking }
              : {
                  ...b,
                  status: "completed",
                  depositAmount: payload.depositAmount,
                  depositStatus: payload.depositStatus,
                  finalPayment: payload.finalPayment,
                  tipAmount: payload.tipAmount,
                  paymentMethod: payload.paymentMethod,
                  adminNotes: payload.adminNotes,
                }
            : b
        )
      );

      const liveSent = Boolean(data.notification?.deliveredLive);
      const totalCollected = payload.finalPayment + payload.tipAmount;
      const amountLabel =
        totalCollected > 0
          ? ` (Rs. ${totalCollected.toLocaleString("en-US")})`
          : "";
      showToast(
        liveSent
          ? `Session completed${amountLabel} — Aftercare email sent!`
          : `Session completed${amountLabel} and logged to settlement!`
      );
      if (currentUserRoleRef.current !== "artist") {
        loadAnalytics();
      }
    } finally {
      setIsUpdatingBooking(null);
    }
  };

  const handleAddSettlementEntry = async (entry: {
    entryMonth: string;
    artistName: string;
    entryType: SettlementEntryType;
    label: string;
    amount: number;
    entryDate: string;
    notes: string;
  }): Promise<boolean> => {
    try {
      const res = await fetch("/api/admin/settlements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create", ...entry }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success && data.entry) {
        setSettlementEntries((prev) => [data.entry, ...prev]);
        showToast(
          `Recorded ${entry.label} (Rs. ${entry.amount.toLocaleString("en-US")}) for ${entry.artistName}.`
        );
        return true;
      }
      showToast(data?.error || "Could not save settlement entry");
      return false;
    } catch {
      showToast("Network error saving settlement entry");
      return false;
    }
  };

  const handleDeleteSettlementEntry = async (id: string) => {
    try {
      const res = await fetch("/api/admin/settlements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        setSettlementEntries((prev) => prev.filter((e) => e.id !== id));
        showToast("Settlement entry removed.");
      } else {
        showToast(data?.error || "Could not remove settlement entry");
      }
    } catch {
      showToast("Network error removing settlement entry");
    }
  };

  const handleArchiveBooking = (id: string) => {
    const target = bookings.find((b) => b._id === id);
    setConfirmModal({
      isOpen: true,
      title: "Archive Booking",
      message: `Move booking ${target?.bookingRef ? `(${target.bookingRef})` : ""} for "${target?.clientName || "Client"}" to the studio archives? This will free up the appointment time slot on the booking calendar. You can restore it anytime or delete it permanently.`,
      variant: "archive",
      confirmText: "Archive Booking",
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        try {
          const res = await fetch("/api/admin/bookings", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "archive", id }),
          });
          if (res.ok) {
            setBookings((prev) =>
              prev.map((b) =>
                b._id === id
                  ? { ...b, isArchived: true, archivedAt: new Date().toISOString() }
                  : b
              )
            );
            if (currentUserRoleRef.current !== "artist") loadAnalytics();
            showToast("Booking moved to archives");
          } else {
            const err = await res.json().catch(() => null);
            showToast(err?.error || "Failed to archive booking");
          }
        } catch {
          showToast("Error archiving booking");
        }
      },
    });
  };

  const handleRestoreBooking = (id: string) => {
    const target = bookings.find((b) => b._id === id);
    setConfirmModal({
      isOpen: true,
      title: "Restore Booking (Redo)",
      message: `Restore booking ${target?.bookingRef ? `(${target.bookingRef})` : ""} for "${target?.clientName || "Client"}" back to the active schedule? It will reappear under status "${target?.status || "pending"}".`,
      variant: "restore",
      confirmText: "Restore Booking",
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        try {
          const res = await fetch("/api/admin/bookings", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "restore", id }),
          });
          if (res.ok) {
            setBookings((prev) =>
              prev.map((b) =>
                b._id === id ? { ...b, isArchived: false, archivedAt: undefined } : b
              )
            );
            if (currentUserRoleRef.current !== "artist") loadAnalytics();
            showToast("Booking restored to active schedule");
          } else {
            const err = await res.json().catch(() => null);
            showToast(err?.error || "Failed to restore booking");
          }
        } catch {
          showToast("Error restoring booking");
        }
      },
    });
  };

  const handleDeleteBooking = (id: string) => {
    const target = bookings.find((b) => b._id === id);
    setConfirmModal({
      isOpen: true,
      title: "Permanently Delete Booking",
      message: `Are you sure you want to permanently erase booking ${target?.bookingRef ? `(${target.bookingRef})` : ""} for "${target?.clientName || "Client"}" from the database? This action cannot be undone.`,
      variant: "danger",
      confirmText: "Delete Permanently",
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        try {
          const res = await fetch("/api/admin/bookings", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "delete", id }),
          });
          if (res.ok) {
            setBookings((prev) => prev.filter((b) => b._id !== id));
            if (currentUserRoleRef.current !== "artist") loadAnalytics();
            showToast("Booking permanently deleted");
          } else {
            const err = await res.json().catch(() => null);
            showToast(err?.error || "Failed to delete booking");
          }
        } catch {
          showToast("Error deleting booking");
        }
      },
    });
  };

  const handleAddBlockedDate = () => {
    if (!newBlockedDateInput || !/^\d{4}-\d{2}-\d{2}$/.test(newBlockedDateInput)) {
      showToast("Please select a valid date (YYYY-MM-DD)");
      return;
    }
    if (settings.blockedDates.includes(newBlockedDateInput)) {
      showToast("This date is already blocked");
      return;
    }
    setSettings((prev) => ({
      ...prev,
      blockedDates: [...prev.blockedDates, newBlockedDateInput].sort(),
    }));
    setNewBlockedDateInput("");
    showToast("Blocked date added. Remember to click 'Save Studio Info'!");
  };

  const handleRemoveBlockedDate = (targetDate: string) => {
    setSettings((prev) => ({
      ...prev,
      blockedDates: prev.blockedDates.filter((d) => d !== targetDate),
    }));
  };

  const handleBookingUpdated = (
    updatedBooking: Booking,
    rescheduleEmailSent?: boolean
  ) => {
    setBookings((prev) =>
      prev.map((b) => (b._id === updatedBooking._id ? { ...b, ...updatedBooking } : b))
    );
    showToast(
      rescheduleEmailSent
        ? `Booking updated — Rescheduled email sent to ${updatedBooking.clientName}!`
        : `Booking details updated for ${updatedBooking.clientName}`
    );
  };

  // Derived Booking Engine & Pipeline Metrics (Scoped by Role)
  const isAdmin = currentUser?.role === "admin";
  const isArtist = currentUser?.role === "artist";

  const scopedBookings = isArtist
    ? bookings.filter((b) => {
        const uId = currentUser?.id || "";
        const uEmail = currentUser?.email?.trim().toLowerCase() || "";
        const uName = currentUser?.name?.trim().toLowerCase() || "";
        const refEmail = b.referredByEmail?.trim().toLowerCase() || "";
        const refName = b.referredByName?.trim().toLowerCase() || "";
        const prefArtist = b.preferredArtist?.trim().toLowerCase() || "";
        return (
          (Boolean(uId) && b.referredByStaffId === uId) ||
          (Boolean(uEmail) && refEmail === uEmail) ||
          (Boolean(uName) && (refName === uName || prefArtist === uName))
        );
      })
    : bookings;

  const activeStaff = staffList.filter((s) => s.is_archived !== true);
  const archivedStaff = staffList.filter((s) => s.is_archived === true);
  const activeBookings = scopedBookings.filter((b) => b.isArchived !== true);
  const pendingBookingsCount = activeBookings.filter((b) => b.status === "pending" || !b.status).length;
  const confirmedBookingsCount = activeBookings.filter((b) => b.status === "confirmed").length;
  const completedBookingsCount = activeBookings.filter((b) => b.status === "completed").length;

  const openManualBooking = useCallback((prefill?: ManualBookingPrefill) => {
    setManualBookingPrefill(prefill ?? null);
    setIsManualBookingOpen(true);
  }, []);

  const openBlockModal = useCallback(
    (prefill?: { date?: string; artistName?: string }) => {
      setBlockModalPrefill(prefill ?? null);
      setIsBlockModalOpen(true);
    },
    []
  );

  const pendingLeaveCount = calendarBlocks.filter(
    (blk) => blk.scope === "artist" && blk.approvalStatus === "pending"
  ).length;

  const handleDeleteCalendarBlocks = useCallback(
    async (blockIds: string[]) => {
      if (blockIds.length === 0) return;
      const idSet = new Set(blockIds);
      const previous = calendarBlocks;
      setCalendarBlocks((prev) => prev.filter((blk) => !idSet.has(blk.id)));
      try {
        const res = await fetch("/api/admin/calendar-blocks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "delete", ids: blockIds }),
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data?.success) {
          showToast(
            blockIds.length > 1
              ? `Removed ${blockIds.length}-day leave entry.`
              : "Removed calendar block."
          );
        } else {
          setCalendarBlocks(previous);
          showToast(data?.error || "Failed to remove calendar block");
        }
      } catch {
        setCalendarBlocks(previous);
        showToast("Error removing calendar block");
      }
    },
    [calendarBlocks, showToast]
  );

  const handleDeleteCalendarBlock = useCallback(
    async (blockId: string) => {
      await handleDeleteCalendarBlocks([blockId]);
    },
    [handleDeleteCalendarBlocks]
  );

  const handleReviewCalendarBlocks = useCallback(
    async (
      blockIds: string[],
      decision: "approved" | "declined",
      reviewNote?: string
    ) => {
      if (blockIds.length === 0) return;
      try {
        const res = await fetch("/api/admin/calendar-blocks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "review",
            ids: blockIds,
            decision,
            reviewNote: reviewNote || "",
          }),
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data?.success && Array.isArray(data.blocks)) {
          const updatedMap = new Map<string, CalendarBlock>(
            data.blocks.map((b: CalendarBlock) => [b.id, b])
          );
          setCalendarBlocks((prev) =>
            prev.map((blk) => updatedMap.get(blk.id) ?? blk)
          );
          showToast(
            decision === "approved"
              ? `Leave approved (${blockIds.length} ${blockIds.length === 1 ? "day" : "days"}) — public calendar synced.`
              : `Leave request declined.`
          );
        } else {
          showToast(data?.error || "Failed to update leave request");
        }
      } catch {
        showToast("Network error updating leave request");
      }
    },
    [showToast]
  );

  // Restrict tabs by role (Artist: overview/bookings/settlement; Manager: no staff/settings)
  useEffect(() => {
    if (
      isArtist &&
      activeTab !== "overview" &&
      activeTab !== "bookings" &&
      activeTab !== "settlement"
    ) {
      navigateToTab("overview", { replace: true });
    } else if (!isAdmin && (activeTab === "staff" || activeTab === "settings")) {
      navigateToTab("overview", { replace: true });
    }
  }, [isArtist, isAdmin, activeTab, navigateToTab]);

  // 🔄 Initial Session Loading Spinner
  if (isCheckingSession) {
    return (
      <div className="min-h-screen bg-black text-white flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <RefreshCw size={24} className="animate-spin text-white/40" />
          <span className="font-sans text-xs tracking-widest uppercase text-white/30">
            Checking Studio Access...
          </span>
        </div>
      </div>
    );
  }

  // 🔒 STUDIO PASSCODE LOCK SCREEN
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-black text-white flex items-center justify-center p-6 font-sans relative overflow-hidden">
        {/* Ambient Background Glow */}
        <div className="absolute inset-0 bg-radial from-zinc-900/60 via-black to-black" />
        <div className="absolute top-1/4 -left-32 w-96 h-96 bg-zinc-800/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-1/4 -right-32 w-96 h-96 bg-zinc-800/10 rounded-full blur-3xl pointer-events-none" />

        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className="relative z-10 w-full max-w-md bg-zinc-950/90 border border-white/10 p-8 md:p-10 rounded-3xl flex flex-col gap-8 shadow-2xl backdrop-blur-xl"
        >
          {/* Studio Brand Header */}
          <div className="flex flex-col items-center gap-3 text-center">
            <div className="w-16 h-16 relative mb-2 flex items-center justify-center rounded-2xl bg-white/[0.03] border border-white/10 p-3">
              <Image src="/images/branding/logo-mark.png" alt="Art Heals" fill sizes="64px" className="object-contain p-2.5" />
            </div>
            <span className="font-sans text-[9px] tracking-[0.5em] uppercase text-white/40">
              Art Heals Tattoo Studio
            </span>
            <h1 className="font-serif text-3xl font-normal">
              Studio <span className="italic">Dashboard.</span>
            </h1>
            <p className="font-sans text-xs text-white/40 leading-relaxed max-w-xs">
              Sign in with your studio or resident artist credentials to manage bookings, clients, and portfolio.
            </p>
          </div>

          {/* Email & Password Form */}
          <form onSubmit={handleLogin} className="flex flex-col gap-4">
            {/* Email Input */}
            <div className="flex flex-col gap-1.5">
              <label className="font-sans text-[10px] uppercase tracking-widest text-white/40">Email Address</label>
              <div className="relative">
                <div className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30">
                  <Mail size={16} />
                </div>
                <input
                  type="email"
                  required
                  placeholder="Enter your studio email"
                  value={emailInput}
                  onChange={(e) => {
                    setEmailInput(e.target.value);
                    if (authError) setAuthError("");
                  }}
                  className={`w-full bg-black/80 border ${
                    authError ? "border-red-500/60 focus:border-red-400" : "border-white/15 focus:border-white/50"
                  } rounded-xl pl-11 pr-4 py-3.5 font-sans text-sm outline-none transition-all placeholder:text-white/20 text-white`}
                />
              </div>
            </div>

            {/* Password Input */}
            <div className="flex flex-col gap-1.5">
              <label className="font-sans text-[10px] uppercase tracking-widest text-white/40">Password</label>
              <div className="relative">
                <div className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30">
                  <Lock size={16} />
                </div>
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  placeholder="Enter your account password"
                  value={passwordInput}
                  onChange={(e) => {
                    setPasswordInput(e.target.value);
                    if (authError) setAuthError("");
                  }}
                  className={`w-full bg-black/80 border ${
                    authError ? "border-red-500/60 focus:border-red-400" : "border-white/15 focus:border-white/50"
                  } rounded-xl pl-11 pr-11 py-3.5 font-sans text-sm outline-none transition-all placeholder:text-white/20 text-white`}
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-white/30 hover:text-white transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Error Message */}
            <AnimatePresence>
              {authError && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="flex items-center gap-2 text-red-400 text-xs font-sans px-1 pt-1"
                >
                  <AlertCircle size={14} className="shrink-0" />
                  <span>{authError}</span>
                </motion.div>
              )}
            </AnimatePresence>

            <button
              type="submit"
              disabled={isAuthenticating || !emailInput.trim() || !passwordInput}
              className="bg-white text-black mt-2 py-4 px-6 rounded-xl font-sans text-xs tracking-widest uppercase font-bold hover:bg-zinc-200 transition-all flex items-center justify-center gap-3 cursor-pointer shadow-lg hover:scale-[1.01] active:scale-[0.99] disabled:opacity-40 disabled:hover:scale-100"
            >
              {isAuthenticating ? (
                <>
                  <RefreshCw size={16} className="animate-spin" />
                  <span>Authenticating...</span>
                </>
              ) : (
                <>
                  <Lock size={15} />
                  <span>Sign In to Studio</span>
                </>
              )}
            </button>
          </form>

          {/* Footer Security Badges */}
          <div className="border-t border-white/10 pt-5 flex flex-col gap-1.5 text-center">
            <span className="font-sans text-[9px] tracking-widest uppercase text-white/30 flex items-center justify-center gap-1.5">
              <ShieldCheck size={13} className="text-emerald-400/70" /> Encrypted Studio Role-Based Session
            </span>
            <span className="font-mono text-[9px] text-white/20">Art Heals CMS & Supabase Cloud Sync</span>
          </div>
        </motion.div>
      </div>
    );
  }

  const currentMonthPrefix = getStudioDateString(0).slice(0, 7);
  const currentMonthGrossNpr = scopedBookings.reduce((sum, b) => {
    if (b.isArchived === true || !b.requestedDate?.startsWith(currentMonthPrefix)) {
      return sum;
    }
    if (b.status === "cancelled") {
      return sum + (b.depositStatus === "forfeited" ? b.depositAmount || 0 : 0);
    }
    return sum + (b.finalPayment || 0);
  }, 0);

  const adminSections: AdminSectionCardItem[] = isArtist
    ? [
        {
          id: "bookings",
          label: "My Bookings",
          description: "View your upcoming tattoo sessions, check client details, and log direct bookings.",
          ctaLabel: "Open My Bookings",
          group: "operations",
          icon: CalendarCheck,
          badgeText:
            pendingBookingsCount > 0
              ? `${pendingBookingsCount} Pending`
              : `${activeBookings.length} Active`,
          badgeTone: pendingBookingsCount > 0 ? "amber" : "emerald",
          accentTone: "emerald",
          highlight: pendingBookingsCount > 0,
        },
        {
          id: "settlement",
          label: "My Payouts",
          description:
            "Review your monthly session ledger, commission split, tips, advances, and Excel export.",
          ctaLabel: "Open My Payouts",
          group: "operations",
          icon: Receipt,
          badgeText:
            currentMonthGrossNpr > 0 ? formatNpr(currentMonthGrossNpr) : "Monthly Ledger",
          badgeTone: "gold",
          accentTone: "gold",
        },
      ]
    : [
        {
          id: "bookings",
          label: "Bookings Engine",
          description:
            "Review client requests, assign start times & durations, and send email confirmations.",
          ctaLabel: "Open Bookings",
          group: "operations",
          icon: CalendarCheck,
          badgeText:
            pendingBookingsCount > 0 && pendingLeaveCount > 0
              ? `${pendingBookingsCount} Pending · ${pendingLeaveCount} Leave`
              : pendingLeaveCount > 0
              ? `${pendingLeaveCount} Leave Req`
              : pendingBookingsCount > 0
              ? `${pendingBookingsCount} Pending`
              : `${confirmedBookingsCount} Confirmed`,
          badgeTone:
            pendingBookingsCount > 0 || pendingLeaveCount > 0 ? "amber" : "emerald",
          accentTone: "emerald",
          highlight: pendingBookingsCount > 0 || pendingLeaveCount > 0,
        },
        {
          id: "settlement",
          label: "Settlement & Payouts",
          description:
            "Track NPR session payments, 50% artist commission splits, advances, cafe bills, and Excel export.",
          ctaLabel: "Open Settlement",
          group: "operations",
          icon: Receipt,
          badgeText:
            currentMonthGrossNpr > 0 ? formatNpr(currentMonthGrossNpr) : "Monthly Ledger",
          badgeTone: "gold",
          accentTone: "gold",
        },
        {
          id: "analytics",
          label: "Analytics & Leaderboard",
          description:
            "Track studio booking volume, conversion rates, and artist referral performance.",
          ctaLabel: "View Analytics",
          group: "operations",
          icon: Trophy,
          badgeText: `${bookings.length} Total`,
          badgeTone: "gold",
          accentTone: "gold",
        },
        ...(isAdmin
          ? [
              {
                id: "staff" as const,
                label: "Staff & Team",
                description:
                  "Add resident artists or managers, reset passwords, and control dashboard roles.",
                ctaLabel: "Manage Team",
                group: "operations" as const,
                icon: ShieldCheck,
                badgeText: `${activeStaff.length} Active`,
                badgeTone: "neutral" as const,
                accentTone: "sky" as const,
              },
            ]
          : []),
        {
          id: "portfolio",
          label: "Media & Gallery",
          description:
            "Upload tattoo portfolio pieces, arrange style tabs, and replace homepage photographs.",
          ctaLabel: "Open Gallery",
          group: "content",
          icon: ImageIcon,
          badgeText: `${artworks.length} Photos`,
          badgeTone: "neutral",
          accentTone: "neutral",
        },
        {
          id: "artists",
          label: "The Artists",
          description:
            "Add, edit, and showcase resident and guest tattoo artists on your public website.",
          ctaLabel: "Manage Artists",
          group: "content",
          icon: Users,
          badgeText: `${artists.length} Artists`,
          badgeTone: "neutral",
          accentTone: "neutral",
        },
        {
          id: "healingProjects",
          label: "Healing Projects",
          description:
            "Publish scar cover-ups and client healing stories featured on the homepage & archive.",
          ctaLabel: "Manage Stories",
          group: "content",
          icon: BookOpen,
          badgeText: `${healingProjects.length} Stories`,
          badgeTone: "neutral",
          accentTone: "neutral",
        },
        {
          id: "aftercare",
          label: "Aftercare",
          description:
            "Edit stage-by-stage tattoo healing instructions and care tips shown to clients.",
          ctaLabel: "Edit Aftercare",
          group: "content",
          icon: HeartHandshake,
          badgeText: `${aftercareList.length} Guides`,
          badgeTone: "neutral",
          accentTone: "neutral",
        },
        ...(isAdmin
          ? [
              {
                id: "settings" as const,
                label: "Studio Info",
                description:
                  "Set opening hours, weekly closed days, holiday dates, contact details & email alerts.",
                ctaLabel: "Open Settings",
                group: "content" as const,
                icon: Settings,
                badgeText: settings.isTemporarilyClosed ? "Closed" : "Open",
                badgeTone: settings.isTemporarilyClosed ? ("rose" as const) : ("emerald" as const),
                accentTone: "neutral" as const,
              },
            ]
          : []),
      ];

  // 📊 DASHBOARD WHEN AUTHENTICATED
  return (
    <div className="min-h-screen bg-black text-white flex flex-col font-sans">

      {/* Toast Banner */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-6 right-6 z-50 bg-white text-black px-6 py-4 rounded-xl shadow-2xl flex items-center gap-3 font-sans text-xs uppercase tracking-widest font-bold border border-black/10"
          >
            <CheckCircle2 size={18} className="text-emerald-600" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <header className="border-b border-white/10 bg-zinc-950/85 backdrop-blur-md px-4 sm:px-6 lg:px-10 py-3.5 sticky top-0 z-40">
        <div className="max-w-[1440px] mx-auto flex flex-wrap justify-between items-center gap-3">
          <button
            type="button"
            onClick={() => navigateToTab("overview")}
            title={activeTab !== "overview" ? "Back to All Sections" : "Art Heals Studio Hub"}
            className="flex items-center gap-3.5 text-left group cursor-pointer rounded-xl pr-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70"
          >
            <div className="w-9 h-9 sm:w-10 sm:h-10 relative shrink-0">
              <Image src="/images/branding/logo-mark.png" alt="Art Heals" fill sizes="40px" className="object-contain" />
            </div>
            <div className="flex flex-col">
              <span className="font-serif text-base sm:text-lg tracking-wider font-light text-white group-hover:text-emerald-300 transition-colors">
                {isArtist ? `Artist Workstation — ${currentUser?.name}` : "Art Heals Studio"}
              </span>
              <span className="text-[9px] tracking-[0.32em] uppercase text-emerald-400 font-mono flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                {isArtist
                  ? `Resident Artist (${currentUser?.email})`
                  : isAdmin
                  ? "Authenticated Studio Admin"
                  : `Studio Manager (${currentUser?.email})`}
              </span>
            </div>
          </button>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <button
              type="button"
              data-testid="header-manual-booking-btn"
              onClick={() => setIsManualBookingOpen(true)}
              className="min-h-[40px] flex items-center gap-2 bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-sans tracking-wider uppercase font-bold px-4 py-2 rounded-full transition-all shadow-md shadow-emerald-500/20 cursor-pointer"
            >
              <Plus size={14} strokeWidth={2.5} />
              <span>{isArtist ? "Book Client" : "Manual Entry"}</span>
            </button>

            <Link
              href="/"
              target="_blank"
              className="min-h-[40px] flex items-center gap-2 text-white/65 hover:text-white text-xs font-sans tracking-widest uppercase transition-colors px-3.5 sm:px-4 py-2 border border-white/10 rounded-full bg-white/5"
            >
              <span className="hidden sm:inline">View Live Site</span>
              <span className="sm:hidden">Live Site</span>
              <ExternalLink size={12} />
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[40px] flex items-center gap-2 text-red-400 hover:text-red-300 text-xs font-sans tracking-widest uppercase transition-colors px-3.5 sm:px-4 py-2 border border-red-500/20 rounded-full bg-red-500/10 cursor-pointer"
            >
              <LogOut size={14} />
              <span className="hidden sm:inline">Lock Studio</span>
              <span className="sm:hidden">Lock</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Full-Width Hub & Spoke Workspace (Zero Sidebar Clutter) */}
      <div className="flex-1 w-full">
        <main className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-10 py-5 lg:py-6">
          {/* Persistent Back-to-Hub Breadcrumb + Quick Switcher inside any sub-section */}
          {activeTab !== "overview" && (
            <AdminSectionBreadcrumb
              activeTab={activeTab}
              sections={adminSections}
              onNavigate={(tab) => navigateToTab(tab)}
            />
          )}
          {/* TAB 1: OVERVIEW — ROLE SPECIFIC */}
          {activeTab === "overview" && isArtist && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-10">
              {/* Artist Welcome Header */}
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-6 p-8 md:p-10 rounded-3xl bg-gradient-to-r from-emerald-950/40 via-zinc-950 to-zinc-950 border border-emerald-500/20 shadow-xl">
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-3 py-1 rounded-full text-[10px] font-mono uppercase tracking-widest bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      Resident Artist Workstation
                    </span>
                    <span className="text-white/40 text-xs font-mono">• {currentUser?.designation || "Resident Artist"}</span>
                  </div>
                  <h1 className="text-3xl md:text-5xl font-serif text-white">
                    Welcome, <span className="italic text-emerald-300">{currentUser?.name}</span>
                  </h1>
                  <p className="text-white/50 font-sans text-sm font-light max-w-xl">
                    Log your direct clients and referrals, track your upcoming tattoo sessions, and review your personal client ledger for commission & loyalty rewards.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <button
                    type="button"
                    data-testid="artist-workstation-leave-btn"
                    onClick={() => openBlockModal()}
                    className="min-h-[48px] bg-white/5 hover:bg-white/10 text-white border border-white/15 px-5 py-3 rounded-2xl font-sans text-xs tracking-wider uppercase font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <CalendarOff size={15} className="text-rose-300" />
                    <span>Apply Off / Holiday</span>
                  </button>
                  <button
                    type="button"
                    data-testid="artist-workstation-book-btn"
                    onClick={() => setIsManualBookingOpen(true)}
                    className="min-h-[48px] bg-emerald-500 hover:bg-emerald-400 text-black px-7 py-3.5 rounded-2xl font-sans text-xs tracking-wider uppercase font-bold flex items-center gap-2.5 transition-all shadow-lg shadow-emerald-500/25 cursor-pointer hover:scale-[1.02] active:scale-[0.98]"
                  >
                    <Sparkles size={16} strokeWidth={2.5} />
                    <span>Book Client</span>
                  </button>
                </div>
              </div>

              {/* Personal Performance Bento */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {/* 1. Total Attributed / Booked */}
                <div className="bg-white/5 border border-white/10 p-6 md:p-8 rounded-2xl flex flex-col justify-between gap-4">
                  <div className="flex justify-between items-center text-white/60">
                    <span className="font-sans text-[10px] tracking-widest uppercase font-bold">My Total Clients</span>
                    <Users size={18} />
                  </div>
                  <span className="font-serif text-4xl md:text-5xl font-light text-white">{activeBookings.length}</span>
                  <span className="text-[11px] text-white/40 font-sans">Active attributed or assigned appointments</span>
                </div>

                {/* 2. Confirmed Sessions */}
                <div className="bg-emerald-500/10 border border-emerald-500/20 p-6 md:p-8 rounded-2xl flex flex-col justify-between gap-4">
                  <div className="flex justify-between items-center text-emerald-400">
                    <span className="font-sans text-[10px] tracking-widest uppercase font-bold">Confirmed Sessions</span>
                    <CalendarCheck size={18} />
                  </div>
                  <span className="font-serif text-4xl md:text-5xl font-light text-emerald-300">{confirmedBookingsCount}</span>
                  <span className="text-[11px] text-emerald-200/60 font-sans">Scheduled on your calendar</span>
                </div>

                {/* 3. Completed Tattoos */}
                <div className="bg-blue-500/10 border border-blue-500/20 p-6 md:p-8 rounded-2xl flex flex-col justify-between gap-4">
                  <div className="flex justify-between items-center text-blue-400">
                    <span className="font-sans text-[10px] tracking-widest uppercase font-bold">Completed Works</span>
                    <CheckCircle2 size={18} />
                  </div>
                  <span className="font-serif text-4xl md:text-5xl font-light text-blue-300">{completedBookingsCount}</span>
                  <span className="text-[11px] text-blue-200/60 font-sans">Inked client sessions</span>
                </div>

                {/* 4. Conversion Rate */}
                <div className="bg-amber-500/10 border border-amber-500/20 p-6 md:p-8 rounded-2xl flex flex-col justify-between gap-4">
                  <div className="flex justify-between items-center text-amber-400">
                    <span className="font-sans text-[10px] tracking-widest uppercase font-bold">Conversion Rate</span>
                    <TrendingUp size={18} />
                  </div>
                  <span className="font-serif text-4xl md:text-5xl font-light text-amber-300">
                    {activeBookings.length > 0
                      ? `${Math.round(((confirmedBookingsCount + completedBookingsCount) / activeBookings.length) * 100)}%`
                      : "0%"}
                  </span>
                  <span className="text-[11px] text-amber-200/60 font-sans">Active sessions to booked ratio</span>
                </div>
              </div>

              {/* Personal Month Calendar & Leave Tracker (Front-and-Center for Resident Artists) */}
              <div className="flex flex-col gap-4">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                  <div>
                    <h2 className="font-serif text-2xl md:text-3xl text-white">
                      My Studio <span className="italic">Calendar &amp; Leave.</span>
                    </h2>
                    <p className="text-white/45 text-xs font-sans">
                      View your monthly schedule (AD + Nepali BS), log clients, and apply for off-days, holidays, or conventions.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      data-testid="hub-card-settlement"
                      onClick={() => navigateToTab("settlement")}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-[#C5A059]/15 hover:bg-[#C5A059]/25 border border-[#C5A059]/35 text-xs font-mono uppercase tracking-wider text-[#F3DA9A] font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Receipt size={14} />
                      <span>My Payouts</span>
                    </button>
                    <button
                      type="button"
                      data-testid="hub-card-bookings"
                      onClick={() => navigateToTab("bookings")}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-xs font-mono uppercase tracking-wider text-emerald-300 font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <CalendarCheck size={14} />
                      <span>Day Schedule &amp; List ({activeBookings.length})</span>
                      <ArrowRight size={13} />
                    </button>
                  </div>
                </div>

                <StudioBookingCalendar
                  bookings={scopedBookings}
                  artists={artists}
                  calendarBlocks={calendarBlocks}
                  closedDays={settings.closedDays}
                  blockedDates={settings.blockedDates}
                  isAdmin={false}
                  isArtist={true}
                  currentArtistName={currentUser?.name}
                  onSelectDaySchedule={() => navigateToTab("bookings")}
                  onOpenManualBooking={openManualBooking}
                  onOpenBlockModal={openBlockModal}
                  onDeleteBlock={handleDeleteCalendarBlock}
                  onDeleteBlocks={handleDeleteCalendarBlocks}
                  onRequestConfirm={setConfirmingBooking}
                  onCompleteSession={setCompletingBooking}
                  onEditBooking={(b) => {
                    setEditingBooking(b);
                    setIsEditBookingOpen(true);
                  }}
                />
              </div>

              {/* Personal Client Booking Ledger */}
              <div className="bg-white/[0.02] border border-white/10 rounded-3xl p-6 md:p-8 flex flex-col gap-6">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                  <div>
                    <h3 className="font-serif text-2xl text-white">Recent Client Appointments</h3>
                    <p className="text-white/40 text-xs font-sans">
                      Appointments attributed to your referral identity ({currentUser?.email})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateToTab("bookings")}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-mono uppercase tracking-wider text-white/80 hover:text-white flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <span>View All ({activeBookings.length})</span>
                    <ArrowRight size={13} />
                  </button>
                </div>

                {activeBookings.length === 0 ? (
                  <div className="p-12 text-center border border-dashed border-white/10 rounded-2xl flex flex-col items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-white/5 flex items-center justify-center text-white/40">
                      <Users size={20} />
                    </div>
                    <span className="text-white/60 font-serif text-lg">No Client Bookings Yet</span>
                    <p className="text-white/40 text-xs font-sans max-w-sm">
                      Whenever you take a direct reservation or client reference, click &ldquo;Book Client&rdquo; to automatically attribute it to your profile for commission and loyalty tracking.
                    </p>
                    <button
                      type="button"
                      onClick={() => setIsManualBookingOpen(true)}
                      className="mt-2 bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold uppercase tracking-wider px-5 py-2.5 rounded-xl cursor-pointer"
                    >
                      + Book First Client
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs font-sans">
                      <thead>
                        <tr className="border-b border-white/10 text-white/40 uppercase tracking-widest text-[10px]">
                          <th className="py-3 px-4">Ref</th>
                          <th className="py-3 px-4">Client</th>
                          <th className="py-3 px-4">Session Date</th>
                          <th className="py-3 px-4">Slot</th>
                          <th className="py-3 px-4">Placement & Concept</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {activeBookings.slice(0, 8).map((b) => (
                          <tr key={b._id} className="hover:bg-white/[0.02] transition-colors">
                            <td className="py-3.5 px-4 font-mono text-white/50">{b.bookingRef || "—"}</td>
                            <td className="py-3.5 px-4 font-medium text-white">{b.clientName}</td>
                            <td className="py-3.5 px-4 text-white/70">{b.requestedDate}</td>
                            <td className="py-3.5 px-4 text-white/60">{b.requestedTimeSlot}</td>
                            <td className="py-3.5 px-4 text-white/50 max-w-xs truncate">
                              {b.placement ? `${b.placement} • ` : ""}{b.concept || "Tattoo Session"}
                            </td>
                            <td className="py-3.5 px-4">
                              <span
                                className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                  b.status === "confirmed"
                                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                                    : b.status === "completed"
                                    ? "bg-white/10 text-white border border-white/20"
                                    : b.status === "cancelled"
                                    ? "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                                    : "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                                }`}
                              >
                                {b.status || "pending"}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingBooking(b);
                                  setIsEditBookingOpen(true);
                                }}
                                className="bg-white/5 hover:bg-white/10 text-white/80 hover:text-white border border-white/10 px-2.5 py-1 rounded-lg text-xs font-mono uppercase tracking-wider transition-all cursor-pointer inline-flex items-center gap-1.5"
                                title="Edit client details & session specifications"
                                data-testid={`workstation-edit-booking-${b._id}`}
                              >
                                <Edit3 size={11} className="text-emerald-400" />
                                <span>Edit</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* TAB 1: OVERVIEW — MASTER ADMIN / MANAGER COMPACT CARD HUB */}
          {activeTab === "overview" && !isArtist && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-5">
              {/* Single-Row Welcome + Compact Clickable KPI Strip (Fits Above Fold — Zero Scroll) */}
              <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-4 border-b border-white/10">
                <div className="flex flex-col gap-0.5">
                  <h1 className="text-2xl md:text-3xl font-serif leading-tight">
                    Welcome back, <span className="italic">Studio Admin.</span>
                  </h1>
                  <p className="text-white/45 font-sans text-xs">
                    Select any studio card below to open it full screen.
                  </p>
                </div>

                {/* Compact Inline KPI Pills */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => navigateToTab("bookings")}
                    className="min-h-[48px] text-left bg-amber-500/10 hover:bg-amber-500/15 border border-amber-500/25 hover:border-amber-400/45 px-3.5 py-2 rounded-xl flex items-center gap-3 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70"
                  >
                    <Clock size={15} className="text-amber-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-serif text-xl leading-none text-amber-300">{pendingBookingsCount}</div>
                      <div className="text-[10px] uppercase tracking-wider text-amber-200/70 font-mono mt-0.5">Pending</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateToTab("bookings")}
                    className="min-h-[48px] text-left bg-emerald-500/10 hover:bg-emerald-500/15 border border-emerald-500/25 hover:border-emerald-400/45 px-3.5 py-2 rounded-xl flex items-center gap-3 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70"
                  >
                    <CalendarCheck size={15} className="text-emerald-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-serif text-xl leading-none text-emerald-300">{confirmedBookingsCount}</div>
                      <div className="text-[10px] uppercase tracking-wider text-emerald-200/70 font-mono mt-0.5">Confirmed</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateToTab("bookings")}
                    className="min-h-[48px] text-left bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 hover:border-white/25 px-3.5 py-2 rounded-xl flex items-center gap-3 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
                  >
                    <CheckCircle2 size={15} className="text-white/60 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-serif text-xl leading-none text-white/90">{completedBookingsCount}</div>
                      <div className="text-[10px] uppercase tracking-wider text-white/45 font-mono mt-0.5">Completed</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateToTab("analytics")}
                    className="min-h-[48px] text-left bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 hover:border-white/25 px-3.5 py-2 rounded-xl flex items-center gap-3 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
                  >
                    <Inbox size={15} className="text-white/60 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-serif text-xl leading-none text-white/90">{bookings.length}</div>
                      <div className="text-[10px] uppercase tracking-wider text-white/45 font-mono mt-0.5">Total</div>
                    </div>
                  </button>
                </div>
              </div>

              {/* 3-Cards-Per-Row Compact Hub Grid */}
              <AdminCardHubGrid
                sections={adminSections}
                onSelect={(sectionId) => navigateToTab(sectionId)}
              />
            </motion.div>
          )}

          {/* TAB: ANALYTICS & LEADERBOARD (ADMIN ONLY) */}
          {activeTab === "analytics" && !isArtist && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-10">
              {/* Analytics Header */}
              <div className="flex flex-col sm:flex-row justify-between sm:items-end gap-4">
                <div className="flex flex-col gap-2">
                  <span className="font-sans text-[10px] uppercase tracking-[0.3em] text-[#C5A059] font-semibold flex items-center gap-2">
                    <Trophy size={14} /> Artist Attribution & Studio Intelligence
                  </span>
                  <h1 className="text-3xl md:text-5xl font-serif">
                    Artist Analytics <span className="italic">& Leaderboard.</span>
                  </h1>
                  <p className="text-white/50 font-sans text-sm font-light max-w-2xl">
                    Performance metrics, referral commission tracking, and walk-in client attribution across all resident artists and staff.
                  </p>
                </div>

                <button
                  type="button"
                  data-testid="refresh-analytics-btn"
                  onClick={loadAnalytics}
                  disabled={isLoadingAnalytics}
                  className="bg-white/10 hover:bg-white/20 text-white text-xs px-4 py-2.5 rounded-xl font-sans uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw size={13} className={isLoadingAnalytics ? "animate-spin" : ""} />
                  <span>Refresh Analytics</span>
                </button>
              </div>

              {/* Studio Attribution Totals */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                <div className="bg-white/5 border border-white/10 p-6 md:p-8 rounded-2xl flex flex-col justify-between gap-4">
                  <div className="flex justify-between items-center text-white/60">
                    <span className="font-sans text-[10px] tracking-widest uppercase font-bold">Total Bookings</span>
                    <Inbox size={18} />
                  </div>
                  <span className="font-serif text-4xl md:text-5xl font-light text-white">
                    {analyticsData?.summary?.totalBookings ?? bookings.length}
                  </span>
                  <span className="text-[11px] text-white/40 font-sans">Total studio reservations</span>
                </div>

                <div className="bg-amber-500/10 border border-amber-500/20 p-6 md:p-8 rounded-2xl flex flex-col justify-between gap-4">
                  <div className="flex justify-between items-center text-amber-400">
                    <span className="font-sans text-[10px] tracking-widest uppercase font-bold">Staff Referrals</span>
                    <Trophy size={18} />
                  </div>
                  <span className="font-serif text-4xl md:text-5xl font-light text-amber-300">
                    {analyticsData?.summary?.totalAttributed ?? 0}
                  </span>
                  <span className="text-[11px] text-amber-200/60 font-sans">Attributed to resident artists</span>
                </div>

                <div className="bg-blue-500/10 border border-blue-500/20 p-6 md:p-8 rounded-2xl flex flex-col justify-between gap-4">
                  <div className="flex justify-between items-center text-blue-400">
                    <span className="font-sans text-[10px] tracking-widest uppercase font-bold">Direct Studio / Web</span>
                    <CalendarCheck size={18} />
                  </div>
                  <span className="font-serif text-4xl md:text-5xl font-light text-blue-300">
                    {analyticsData?.summary?.directStudioCount ?? 0}
                  </span>
                  <span className="text-[11px] text-blue-200/60 font-sans">Direct online or organic walk-ins</span>
                </div>

                <div className="bg-emerald-500/10 border border-emerald-500/20 p-6 md:p-8 rounded-2xl flex flex-col justify-between gap-4">
                  <div className="flex justify-between items-center text-emerald-400">
                    <span className="font-sans text-[10px] tracking-widest uppercase font-bold">Confirmed Sessions</span>
                    <CheckCircle2 size={18} />
                  </div>
                  <span className="font-serif text-4xl md:text-5xl font-light text-emerald-300">
                    {analyticsData?.summary?.totalConfirmed ?? confirmedBookingsCount}
                  </span>
                  <span className="text-[11px] text-emerald-200/60 font-sans">Active on studio books</span>
                </div>
              </div>

              {/* Artist Performance Leaderboard */}
              <div className="bg-white/[0.02] border border-white/10 rounded-3xl p-6 md:p-8 flex flex-col gap-6">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                  <div>
                    <h3 className="font-serif text-2xl text-white">Resident Artist Leaderboard</h3>
                    <p className="text-white/40 text-xs font-sans">
                      Rankings based on total walk-in referrals, client bookings, and session conversions.
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-[#C5A059] bg-[#C5A059]/10 border border-[#C5A059]/20 px-3 py-1 rounded-full">
                    Payroll & Attribution Ready
                  </span>
                </div>

                {/* Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs font-sans">
                    <thead>
                      <tr className="border-b border-white/10 text-white/40 uppercase tracking-widest text-[10px]">
                        <th className="py-3 px-4">Rank</th>
                        <th className="py-3 px-4">Artist / Staff Member</th>
                        <th className="py-3 px-4 text-center">Total Referrals</th>
                        <th className="py-3 px-4 text-center">Confirmed</th>
                        <th className="py-3 px-4 text-center">Completed</th>
                        <th className="py-3 px-4">Conversion Rate</th>
                        <th className="py-3 px-4">Recent Referrals</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {(analyticsData?.leaderboard || []).map((entry, idx) => {
                        const rankBadge =
                          idx === 0
                            ? "🥇 #1 Gold"
                            : idx === 1
                            ? "🥈 #2 Silver"
                            : idx === 2
                            ? "🥉 #3 Bronze"
                            : `#${idx + 1}`;

                        return (
                          <tr
                            key={entry.email || entry.name}
                            data-testid={`leaderboard-row-${entry.name.toLowerCase().replace(/\s+/g, "-")}`}
                            className="hover:bg-white/[0.02] transition-colors"
                          >
                            <td className="py-4 px-4">
                              <span
                                className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold ${
                                  idx === 0
                                    ? "bg-amber-400/20 text-amber-300 border border-amber-400/30"
                                    : idx === 1
                                    ? "bg-zinc-300/20 text-zinc-200 border border-zinc-300/30"
                                    : idx === 2
                                    ? "bg-amber-700/20 text-amber-500 border border-amber-700/30"
                                    : "text-white/40"
                                }`}
                              >
                                {rankBadge}
                              </span>
                            </td>
                            <td className="py-4 px-4">
                              <div className="flex items-center gap-3">
                                <div className="w-9 h-9 rounded-xl relative overflow-hidden bg-white/5 border border-white/10 shrink-0">
                                  <Image
                                    src={entry.avatarUrl || "/images/artists/artist-1.png"}
                                    alt={entry.name}
                                    fill
                                    className="object-cover"
                                  />
                                </div>
                                <div className="flex flex-col">
                                  <div className="flex items-center gap-2">
                                    <span className="font-medium text-white text-sm">{entry.name}</span>
                                    {entry.isArchived && (
                                      <span className="px-2 py-0.5 rounded-full text-[9px] font-mono uppercase bg-[#C5A059]/15 text-[#C5A059] border border-[#C5A059]/30">
                                        Archived
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-[11px] text-white/40 font-mono">{entry.email}</span>
                                  <span className="text-[10px] text-emerald-400/80">{entry.designation}</span>
                                </div>
                              </div>
                            </td>
                            <td className="py-4 px-4 text-center font-mono font-bold text-base text-white">
                              {entry.totalReferred}
                            </td>
                            <td className="py-4 px-4 text-center font-mono text-emerald-400">
                              {entry.confirmedCount}
                            </td>
                            <td className="py-4 px-4 text-center font-mono text-white/80">
                              {entry.completedCount}
                            </td>
                            <td className="py-4 px-4 min-w-[150px]">
                              <div className="flex flex-col gap-1.5">
                                <div className="flex justify-between text-[10px] font-mono">
                                  <span className="text-white/40">Rate</span>
                                  <span className="text-white font-bold">{entry.conversionRate}%</span>
                                </div>
                                <div className="w-full bg-white/10 h-1.5 rounded-full overflow-hidden">
                                  <div
                                    className="bg-emerald-400 h-full rounded-full transition-all"
                                    style={{ width: `${entry.conversionRate}%` }}
                                  />
                                </div>
                              </div>
                            </td>
                            <td className="py-4 px-4">
                              {entry.recentBookings && entry.recentBookings.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {entry.recentBookings.map((rb, rbi) => (
                                    <span
                                      key={rbi}
                                      className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[9px] font-mono text-white/60"
                                    >
                                      {rb.ref} ({rb.clientName.split(" ")[0]})
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-white/20 text-[11px] italic">No referrals yet</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {/* TAB 2: STUDIO SETTINGS (ADMIN ONLY) */}
          {activeTab === "settings" && isAdmin && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-10 max-w-3xl">
              <div className="flex flex-col gap-2">
                <h1 className="text-3xl md:text-5xl font-serif">Studio <span className="italic">Information.</span></h1>
                <p className="text-white/50 font-sans text-sm font-light">Update your physical address, phone, email, opening hours, and brand tagline across the site.</p>
              </div>

              <form onSubmit={handleSaveSettings} className="flex flex-col gap-8 bg-white/5 border border-white/10 p-8 md:p-10 rounded-2xl">
                <div className="flex flex-col gap-3">
                  <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">Studio Name</label>
                  <input
                    type="text"
                    value={settings.studioName}
                    onChange={(e) => setSettings({ ...settings, studioName: e.target.value })}
                    className="bg-black/60 border border-white/10 rounded-xl px-5 py-4 font-serif text-xl outline-none focus:border-white/40 transition-colors"
                  />
                </div>

                <div className="flex flex-col gap-3">
                  <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">Brand Tagline (Shown in Footer & Metadata)</label>
                  <input
                    type="text"
                    value={settings.tagline}
                    onChange={(e) => setSettings({ ...settings, tagline: e.target.value })}
                    className="bg-black/60 border border-white/10 rounded-xl px-5 py-4 font-sans text-sm outline-none focus:border-white/40 transition-colors"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="flex flex-col gap-3">
                    <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">Official Studio Email</label>
                    <input
                      type="email"
                      value={settings.email}
                      onChange={(e) => setSettings({ ...settings, email: e.target.value })}
                      className="bg-black/60 border border-white/10 rounded-xl px-5 py-4 font-sans text-base outline-none focus:border-white/40 transition-colors"
                    />
                  </div>

                  <div className="flex flex-col gap-3">
                    <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">Phone / WhatsApp</label>
                    <input
                      type="text"
                      value={settings.phone}
                      onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                      className="bg-black/60 border border-white/10 rounded-xl px-5 py-4 font-sans text-base outline-none focus:border-white/40 transition-colors"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-3">
                  <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">Physical Address</label>
                  <input
                    type="text"
                    value={settings.address}
                    onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                    className="bg-black/60 border border-white/10 rounded-xl px-5 py-4 font-sans text-base outline-none focus:border-white/40 transition-colors"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="flex flex-col gap-3">
                    <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">Daily Opening Time (Kathmandu Local)</label>
                    <input
                      type="time"
                      value={settings.openTime}
                      onChange={(e) => setSettings({ ...settings, openTime: e.target.value })}
                      className="bg-black/60 border border-white/10 rounded-xl px-5 py-4 font-sans text-base outline-none focus:border-white/40 transition-colors text-white"
                    />
                  </div>

                  <div className="flex flex-col gap-3">
                    <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">Daily Closing Time (Kathmandu Local)</label>
                    <input
                      type="time"
                      value={settings.closeTime}
                      onChange={(e) => setSettings({ ...settings, closeTime: e.target.value })}
                      className="bg-black/60 border border-white/10 rounded-xl px-5 py-4 font-sans text-base outline-none focus:border-white/40 transition-colors text-white"
                    />
                  </div>
                </div>

                {/* Weekly Closed Days Multi-Select */}
                <div className="flex flex-col gap-3 bg-black/40 p-6 rounded-xl border border-white/5">
                  <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">
                    Weekly Closed Days (Check any days studio is closed)
                  </label>
                  <div className="flex flex-wrap gap-4 pt-2">
                    {["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((day) => {
                      const isChecked = settings.closedDays.includes(day);
                      return (
                        <label
                          key={day}
                          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg border font-sans text-xs uppercase tracking-wider cursor-pointer transition-colors ${
                            isChecked
                              ? "bg-rose-500/20 text-rose-300 border-rose-500/40 font-bold"
                              : "bg-white/5 text-white/60 border-white/10 hover:text-white"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSettings({ ...settings, closedDays: [...settings.closedDays, day] });
                              } else {
                                setSettings({
                                  ...settings,
                                  closedDays: settings.closedDays.filter((d) => d !== day),
                                });
                              }
                            }}
                            className="hidden"
                          />
                          <span>{day}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Temporary Festival / Holiday Override Toggle */}
                <div className="flex flex-col gap-4 bg-rose-950/20 p-6 rounded-xl border border-rose-500/20">
                  <div className="flex items-center justify-between">
                    <div className="flex flex-col gap-1">
                      <span className="font-sans text-xs uppercase tracking-widest font-bold text-rose-400">
                        Temporary Festival / Emergency Closure
                      </span>
                      <span className="font-sans text-[10px] text-white/40">
                        Toggle ON to temporarily mark studio as CLOSED across the website during Dashain, Tihar, or holidays.
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.isTemporarilyClosed}
                      onChange={(e) => setSettings({ ...settings, isTemporarilyClosed: e.target.checked })}
                      className="w-6 h-6 accent-rose-500 rounded cursor-pointer"
                    />
                  </div>

                  {settings.isTemporarilyClosed && (
                    <div className="flex flex-col gap-2 pt-2">
                      <label className="font-sans text-[10px] tracking-widest uppercase text-rose-300">
                        Closure Reason Note (Shown on Website Badge)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Closed for Dashain Festival — Reopening Oct 28"
                        value={settings.closureReason}
                        onChange={(e) => setSettings({ ...settings, closureReason: e.target.value })}
                        className="bg-black/80 border border-rose-500/30 rounded-xl px-5 py-4 font-sans text-xs text-white outline-none focus:border-rose-400 transition-colors"
                      />
                    </div>
                  )}
                </div>

                {/* Holiday & Blocked Calendar Dates */}
                <div className="flex flex-col gap-5 bg-white/[0.02] p-6 md:p-8 rounded-2xl border border-white/10">
                  <div className="flex flex-col gap-1">
                    <span className="font-sans text-xs uppercase tracking-widest font-bold text-white flex items-center gap-2">
                      <CalendarCheck size={16} className="text-emerald-400" /> Holiday &amp; Blocked Dates
                    </span>
                    <span className="font-sans text-[11px] text-white/45">
                      Block specific dates like Dashain, Tihar, or private events so clients cannot request them on the website.
                    </span>
                  </div>

                  {/* Blocked Calendar Dates */}
                  <div className="flex flex-col gap-3">
                    <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">
                      Add a Holiday or Closed Date
                    </label>
                    <div className="flex flex-wrap gap-3">
                      <input
                        type="date"
                        value={newBlockedDateInput}
                        onChange={(e) => setNewBlockedDateInput(e.target.value)}
                        className="min-h-[44px] bg-black/60 border border-white/10 rounded-xl px-4 py-2.5 font-sans text-xs outline-none focus:border-white/40 transition-colors text-white flex-1 max-w-xs [color-scheme:dark]"
                      />
                      <button
                        type="button"
                        onClick={handleAddBlockedDate}
                        className="min-h-[44px] bg-white/10 hover:bg-white/20 text-white text-xs px-5 py-2.5 rounded-xl font-sans uppercase tracking-wider font-semibold transition-colors cursor-pointer"
                      >
                        Block Date
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-2 mt-2">
                      {settings.blockedDates && settings.blockedDates.length > 0 ? (
                        settings.blockedDates.map((d) => (
                          <span
                            key={d}
                            className="bg-rose-500/10 border border-rose-500/25 text-rose-300 px-3 py-1.5 rounded-lg text-xs font-mono flex items-center gap-2"
                          >
                            <span>{d}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveBlockedDate(d)}
                              className="text-rose-400 hover:text-white cursor-pointer"
                              title="Unblock date"
                            >
                              <X size={13} />
                            </button>
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-white/35 italic">No holiday or blocked dates added yet.</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-3">
                  <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">Opening Hours Text Note</label>
                  <input
                    type="text"
                    value={settings.hours}
                    onChange={(e) => setSettings({ ...settings, hours: e.target.value })}
                    className="bg-black/60 border border-white/10 rounded-xl px-5 py-4 font-sans text-base outline-none focus:border-white/40 transition-colors"
                  />
                </div>

                <div className="flex flex-col gap-3">
                  <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">Instagram URL</label>
                  <input
                    type="text"
                    value={settings.instagram}
                    onChange={(e) => setSettings({ ...settings, instagram: e.target.value })}
                    className="bg-black/60 border border-white/10 rounded-xl px-5 py-4 font-sans text-base outline-none focus:border-white/40 transition-colors"
                  />
                </div>

                <div className="flex flex-col gap-3">
                  <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">Google Maps URL</label>
                  <input
                    type="text"
                    value={settings.googleMapsUrl}
                    onChange={(e) => setSettings({ ...settings, googleMapsUrl: e.target.value })}
                    className="bg-black/60 border border-white/10 rounded-xl px-5 py-4 font-sans text-base outline-none focus:border-white/40 transition-colors"
                  />
                </div>

                <div className="flex items-center gap-4 mt-4">
                  <button
                    type="submit"
                    disabled={isSavingSettings}
                    className="bg-white text-black px-8 py-5 rounded-xl font-sans text-xs tracking-widest uppercase font-bold hover:bg-zinc-200 transition-colors flex items-center justify-center gap-3 self-start cursor-pointer"
                  >
                    {isSavingSettings ? <RefreshCw size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                    <span>{isSavingSettings ? "Saving to Supabase..." : "Save Studio Info"}</span>
                  </button>
                  {settingsSavedFlash && (
                    <motion.span
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="text-emerald-400 font-sans text-xs tracking-widest uppercase font-bold flex items-center gap-2"
                    >
                      <CheckCircle2 size={16} /> Saved to Supabase!
                    </motion.span>
                  )}
                </div>
              </form>

              <EmailAutomationCard studioEmail={settings.email} />
            </motion.div>
          )}

          {/* TAB: STAFF & TEAM MANAGEMENT (ADMIN ONLY) */}
          {activeTab === "staff" && isAdmin && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-10">
              {/* Header & Primary CTAs */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-col gap-1.5">
                  <h1 className="text-3xl md:text-5xl font-serif">
                    Studio Staff & <span className="italic text-[#C5A059]">Team.</span>
                  </h1>
                  <p className="text-white/50 font-sans text-sm font-light">
                    Manage studio directors, resident artists, and operational leads. Configured for role-based access.
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  {/* Active vs Archived Roster View Switcher */}
                  <div className="flex items-center gap-1.5 bg-white/5 p-1.5 rounded-2xl border border-white/10">
                    <button
                      type="button"
                      onClick={() => setStaffRosterView("active")}
                      data-testid="staff-view-active"
                      className={`px-4 py-2 rounded-xl font-sans text-xs tracking-wider uppercase font-semibold transition-all cursor-pointer flex items-center gap-2 ${
                        staffRosterView === "active"
                          ? "bg-white text-black shadow-md font-bold"
                          : "text-white/60 hover:text-white"
                      }`}
                    >
                      <Users size={14} />
                      <span>Active Team</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
                        staffRosterView === "active" ? "bg-black/15 text-black font-bold" : "bg-white/10 text-white/60"
                      }`}>
                        {activeStaff.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setStaffRosterView("archived")}
                      data-testid="staff-view-archived"
                      data-testid-alt="staff-tab-archived"
                      className={`px-4 py-2 rounded-xl font-sans text-xs tracking-wider uppercase font-semibold transition-all cursor-pointer flex items-center gap-2 ${
                        staffRosterView === "archived"
                          ? "bg-gradient-to-r from-[#C5A059] to-[#D4AF37] text-black shadow-md shadow-[#C5A059]/20 font-bold"
                          : "text-white/60 hover:text-[#C5A059]"
                      }`}
                    >
                      <Archive size={14} className={staffRosterView === "archived" ? "text-black" : "text-[#C5A059]"} />
                      <span>📦 Archived</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
                        staffRosterView === "archived" ? "bg-black/20 text-black font-extrabold" : "bg-[#C5A059]/20 text-[#C5A059]"
                      }`}>
                        {archivedStaff.length}
                      </span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsAddStaffOpen(true)}
                    data-testid="open-add-staff-modal"
                    className="bg-gradient-to-r from-[#C5A059] to-[#D4AF37] hover:brightness-110 text-black px-6 py-3.5 rounded-xl font-sans text-xs tracking-widest uppercase font-bold transition-all shadow-lg shadow-[#C5A059]/20 flex items-center gap-2 cursor-pointer"
                  >
                    <UserPlus size={16} />
                    <span>+ Onboard Staff Member</span>
                  </button>
                </div>
              </div>

              {/* Bento KPI Summary Grid */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-5 flex flex-col justify-between">
                  <span className="text-[11px] font-mono text-white/40 uppercase tracking-wider">Active Staff</span>
                  <div className="flex items-baseline gap-2 mt-3">
                    <span className="text-3xl font-serif text-white">{activeStaff.length}</span>
                    <span className="text-xs text-white/40 font-mono">Members</span>
                  </div>
                </div>

                <div className="bg-[#C5A059]/10 border border-[#C5A059]/20 rounded-2xl p-5 flex flex-col justify-between">
                  <span className="text-[11px] font-mono text-[#C5A059] uppercase tracking-wider flex items-center gap-1.5">
                    <ShieldCheck size={14} /> Studio Admins
                  </span>
                  <div className="flex items-baseline gap-2 mt-3">
                    <span className="text-3xl font-serif text-white">
                      {activeStaff.filter((s) => s.role === "admin").length}
                    </span>
                    <span className="text-xs text-[#C5A059] font-mono">Directors</span>
                  </div>
                </div>

                <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-2xl p-5 flex flex-col justify-between">
                  <span className="text-[11px] font-mono text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Palette size={14} /> Resident Artists
                  </span>
                  <div className="flex items-baseline gap-2 mt-3">
                    <span className="text-3xl font-serif text-white">
                      {activeStaff.filter((s) => s.role === "artist").length}
                    </span>
                    <span className="text-xs text-emerald-400 font-mono">Artists</span>
                  </div>
                </div>

                <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-5 flex flex-col justify-between">
                  <span className="text-[11px] font-mono text-white/40 uppercase tracking-wider">Active in Studio</span>
                  <div className="flex items-baseline gap-2 mt-3">
                    <span className="text-3xl font-serif text-emerald-400">
                      {activeStaff.filter((s) => s.status === "active").length}
                    </span>
                    <span className="text-xs text-white/40 font-mono">
                      / {activeStaff.length} Active
                    </span>
                  </div>
                </div>
              </div>

              {/* ─── ACTIVE STAFF VIEW ───────────────────────────────────────── */}
              {staffRosterView === "active" && (
                <>
                  {/* Role & Status Filter Rail */}
                  <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/10">
                    <div className="flex flex-wrap items-center gap-2">
                      {([
                        { id: "all", label: "All Staff", count: activeStaff.length },
                        { id: "admin", label: "🛡️ Admins & Directors", count: activeStaff.filter((s) => s.role === "admin").length },
                        { id: "artist", label: "🎨 Resident Artists", count: activeStaff.filter((s) => s.role === "artist").length },
                        { id: "manager", label: "💼 Studio Managers", count: activeStaff.filter((s) => s.role === "manager").length },
                      ] as const).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setStaffRoleFilter(tab.id)}
                          data-testid={`staff-filter-${tab.id}`}
                          className={`px-4 py-2 rounded-xl text-xs font-medium tracking-wider uppercase transition-all cursor-pointer flex items-center gap-2 ${
                            staffRoleFilter === tab.id
                              ? "bg-white text-black font-bold shadow-md"
                              : "bg-white/5 text-white/60 hover:text-white hover:bg-white/10"
                          }`}
                        >
                          <span>{tab.label}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] ${staffRoleFilter === tab.id ? "bg-black/20 text-black font-extrabold" : "bg-white/10 text-white/60"}`}>
                            {tab.count}
                          </span>
                        </button>
                      ))}
                    </div>

                    {/* Status Filter */}
                    <div className="flex items-center gap-2 text-xs font-sans">
                      <span className="text-white/40 text-[10px] uppercase tracking-widest font-mono">Status:</span>
                      {([
                        { id: "all", label: "All" },
                        { id: "active", label: "🟢 Active" },
                        { id: "on_leave", label: "🟡 On Leave" },
                        { id: "inactive", label: "⚪ Inactive" },
                      ] as const).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setStaffStatusFilter(st.id)}
                          data-testid={`staff-status-filter-${st.id}`}
                          className={`px-3 py-1 rounded-lg text-xs transition-all cursor-pointer ${
                            staffStatusFilter === st.id
                              ? "bg-white/20 text-white font-semibold border border-white/30"
                              : "bg-white/5 text-white/40 border border-white/5 hover:text-white"
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Active Staff Cards Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {activeStaff
                      .filter((s) => (staffRoleFilter === "all" ? true : s.role === staffRoleFilter))
                      .filter((s) => (staffStatusFilter === "all" ? true : s.status === staffStatusFilter))
                      .map((s) => {
                        const roleColor =
                          s.role === "admin"
                            ? "border-[#C5A059]/40 bg-[#C5A059]/10 text-[#C5A059]"
                            : s.role === "artist"
                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                            : "border-purple-500/40 bg-purple-500/10 text-purple-300";

                        const roleBadge =
                          s.role === "admin" ? "🛡️ Studio Admin" : s.role === "artist" ? "🎨 Resident Artist" : "💼 Studio Manager";

                        return (
                          <div
                            key={s.id}
                            data-testid={`staff-card-${s.id}`}
                            data-staff-name={s.name}
                            className="bg-zinc-950/80 border border-white/10 hover:border-white/20 rounded-3xl p-6 flex flex-col justify-between gap-6 transition-all relative overflow-hidden group shadow-xl"
                          >
                            {/* Top Hairline accent */}
                            <div
                              className={`absolute top-0 inset-x-0 h-1 ${
                                s.role === "admin"
                                  ? "bg-gradient-to-r from-[#C5A059] to-amber-200"
                                  : s.role === "artist"
                                  ? "bg-gradient-to-r from-emerald-500 to-teal-300"
                                  : "bg-gradient-to-r from-purple-500 to-indigo-400"
                              }`}
                            />

                            {/* Card Header: Avatar, Name & Status */}
                            <div className="flex flex-col gap-4">
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex items-center gap-3.5">
                                  <div
                                    className={`w-14 h-14 rounded-2xl relative overflow-hidden shrink-0 border-2 ${
                                      s.role === "admin"
                                        ? "border-[#C5A059]/60"
                                        : s.role === "artist"
                                        ? "border-emerald-400/60"
                                        : "border-purple-400/60"
                                    } bg-white/5`}
                                  >
                                    {s.avatar_url ? (
                                      <Image
                                        src={s.avatar_url}
                                        alt={s.name}
                                        fill
                                        className="object-cover"
                                      />
                                    ) : (
                                      <div className="w-full h-full flex items-center justify-center text-white/40 font-serif text-lg font-bold">
                                        {s.name.charAt(0)}
                                      </div>
                                    )}
                                  </div>

                                  <div className="flex flex-col">
                                    <span className="font-serif text-xl font-light text-white leading-tight">
                                      {s.name}
                                    </span>
                                    <span className="text-xs text-white/60 font-sans mt-0.5">
                                      {s.designation || (s.role === "admin" ? "Studio Lead" : "Resident Artist")}
                                    </span>
                                  </div>
                                </div>

                                {/* Status Pill */}
                                <span
                                  className={`px-2.5 py-1 rounded-full text-[10px] font-mono uppercase tracking-wider flex items-center gap-1.5 shrink-0 ${
                                    s.status === "active"
                                      ? "bg-emerald-500/10 text-emerald-300 border border-emerald-500/20"
                                      : s.status === "on_leave"
                                      ? "bg-amber-500/10 text-amber-300 border border-amber-500/20"
                                      : "bg-white/5 text-white/40 border border-white/10"
                                  }`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                      s.status === "active"
                                        ? "bg-emerald-400 animate-pulse"
                                        : s.status === "on_leave"
                                        ? "bg-amber-400"
                                        : "bg-white/40"
                                    }`}
                                  />
                                  {s.status === "active" ? "Active" : s.status === "on_leave" ? "On Leave" : "Inactive"}
                                </span>
                              </div>

                              {/* Role Tag & Artist Link Pill */}
                              <div className="flex flex-wrap items-center gap-2 pt-2">
                                <span className={`px-2.5 py-1 rounded-lg text-[10px] font-mono uppercase tracking-wider border font-bold ${roleColor}`}>
                                  {roleBadge}
                                </span>

                                {s.artist && (
                                  <span className="px-2.5 py-1 rounded-lg text-[10px] font-sans text-white/70 bg-white/5 border border-white/10 flex items-center gap-1">
                                    <span>🎨 Linked:</span>
                                    <strong className="text-white">{s.artist.name}</strong>
                                  </span>
                                )}
                              </div>

                              {/* Contact Info */}
                              <div className="flex flex-col gap-1.5 pt-2 text-xs font-sans text-white/60">
                                <a
                                  href={`mailto:${s.email}`}
                                  className="hover:text-white transition-colors flex items-center gap-2 truncate"
                                >
                                  <Mail size={13} className="text-[#C5A059] shrink-0" />
                                  <span className="truncate">{s.email}</span>
                                </a>
                                {s.phone && (
                                  <a
                                    href={`tel:${s.phone}`}
                                    className="hover:text-white transition-colors flex items-center gap-2"
                                  >
                                    <PhoneCall size={13} className="text-emerald-400 shrink-0" />
                                    <span>{s.phone}</span>
                                  </a>
                                )}
                              </div>

                              {/* Confidential Notes (if any) */}
                              {s.notes && (
                                <p className="text-[11px] font-sans text-white/40 italic bg-white/[0.02] p-3 rounded-xl border border-white/5 leading-relaxed">
                                  &ldquo;{s.notes}&rdquo;
                                </p>
                              )}
                            </div>

                            {/* Card Actions Toolbar */}
                            <div className="flex items-center justify-between gap-2 pt-4 border-t border-white/10 font-sans text-xs">
                              <button
                                type="button"
                                onClick={() => setEditingStaff(s)}
                                data-testid={`edit-staff-btn-${s.id}`}
                                className="bg-white/5 hover:bg-white/10 text-white/80 hover:text-white border border-white/15 px-3.5 py-2 rounded-xl text-xs font-medium tracking-wider uppercase transition-colors cursor-pointer flex items-center gap-1.5"
                              >
                                <Edit2 size={13} />
                                <span>Edit Profile</span>
                              </button>

                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleArchiveStaff(s.id, s.name)}
                                  data-testid={`archive-staff-btn-${s.id}`}
                                  className="text-white/40 hover:text-[#C5A059] p-2 rounded-lg hover:bg-[#C5A059]/10 transition-colors cursor-pointer"
                                  title="Move staff member to archive"
                                >
                                  <Archive size={15} />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleDeleteStaff(s.id, s.name)}
                                  data-testid={`delete-staff-btn-${s.id}`}
                                  className="text-white/30 hover:text-rose-400 p-2 rounded-lg hover:bg-rose-500/10 transition-colors cursor-pointer"
                                  title="Remove staff member permanently"
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                  </div>

                  {/* Empty state for Active */}
                  {activeStaff
                    .filter((s) => (staffRoleFilter === "all" ? true : s.role === staffRoleFilter))
                    .filter((s) => (staffStatusFilter === "all" ? true : s.status === staffStatusFilter)).length === 0 && (
                    <div className="text-center py-20 text-white/30 font-sans text-xs uppercase tracking-widest border border-dashed border-white/10 rounded-2xl flex flex-col items-center gap-4">
                      <Users size={32} className="text-white/20" />
                      <span>No active staff members match the selected role and status filters</span>
                      <button
                        type="button"
                        onClick={() => {
                          setStaffRoleFilter("all");
                          setStaffStatusFilter("all");
                        }}
                        className="text-[#C5A059] underline hover:text-white cursor-pointer"
                      >
                        Reset Filters
                      </button>
                    </div>
                  )}
                </>
              )}

              {/* ─── ARCHIVED STAFF VIEW ─────────────────────────────────────── */}
              {staffRosterView === "archived" && (
                <div className="flex flex-col gap-6">
                  {/* Studio Archival Notice */}
                  <div className="bg-[#C5A059]/10 border border-[#C5A059]/30 rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-2xl bg-[#C5A059]/20 border border-[#C5A059]/40 flex items-center justify-center shrink-0">
                        <Archive size={22} className="text-[#C5A059]" />
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <h4 className="font-serif text-lg text-white font-medium">Archived Studio Team Directory</h4>
                        <p className="font-sans text-xs text-white/60 leading-relaxed max-w-3xl">
                          Staff members on hiatus or former resident artists. Historical bookings, referral commission tracking, and studio analytics remain 100% preserved in the database.
                        </p>
                      </div>
                    </div>
                    <span className="px-3 py-1 rounded-full text-xs font-mono bg-[#C5A059]/20 text-[#C5A059] border border-[#C5A059]/30 shrink-0">
                      {archivedStaff.length} {archivedStaff.length === 1 ? "Member Archived" : "Members Archived"}
                    </span>
                  </div>

                  {/* Archived Staff Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {archivedStaff.map((s) => (
                      <div
                        key={s.id}
                        data-testid={`staff-card-${s.id}`}
                        data-testid-archived={`archived-staff-card-${s.id}`}
                        data-staff-name={s.name}
                        className="bg-zinc-950/90 border border-[#C5A059]/30 hover:border-[#C5A059]/50 rounded-3xl p-6 flex flex-col justify-between gap-6 transition-all relative overflow-hidden group shadow-xl"
                      >
                        {/* Top Gold Hairline accent */}
                        <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-[#C5A059] to-amber-400" />

                        {/* Card Header: Avatar, Name, Archived Badge */}
                        <div className="flex flex-col gap-4">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3.5">
                              <div className="w-14 h-14 rounded-2xl relative overflow-hidden shrink-0 border-2 border-[#C5A059]/40 bg-white/5">
                                {s.avatar_url ? (
                                  <Image
                                    src={s.avatar_url}
                                    alt={s.name}
                                    fill
                                    className="object-cover grayscale opacity-75 group-hover:grayscale-0 group-hover:opacity-100 transition-all duration-300"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-white/40 font-serif text-lg font-bold">
                                    {s.name.charAt(0)}
                                  </div>
                                )}
                              </div>

                              <div className="flex flex-col">
                                <span className="font-serif text-xl font-light text-white leading-tight">
                                  {s.name}
                                </span>
                                <span className="text-xs text-white/60 font-sans mt-0.5">
                                  {s.designation || (s.role === "admin" ? "Studio Lead" : "Resident Artist")}
                                </span>
                              </div>
                            </div>

                            {/* Archived Badge */}
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-mono uppercase tracking-wider flex items-center gap-1.5 shrink-0 bg-[#C5A059]/15 text-[#C5A059] border border-[#C5A059]/30">
                              <Archive size={11} />
                              <span>Archived</span>
                            </span>
                          </div>

                          {/* Role Tag & Archive Date */}
                          <div className="flex flex-wrap items-center gap-2 pt-2">
                            <span className="px-2.5 py-1 rounded-lg text-[10px] font-mono uppercase tracking-wider border font-bold border-white/20 bg-white/5 text-white/70">
                              {s.role === "admin" ? "Director" : s.role === "artist" ? "Artist" : "Manager"}
                            </span>

                            {s.archived_at && (
                              <span className="px-2.5 py-1 rounded-lg text-[10px] font-mono text-white/40 bg-white/[0.02] border border-white/5">
                                Archived on {new Date(s.archived_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                              </span>
                            )}
                          </div>

                          {/* Contact Info */}
                          <div className="flex flex-col gap-1.5 pt-2 text-xs font-sans text-white/50">
                            <span className="flex items-center gap-2 truncate">
                              <Mail size={13} className="text-[#C5A059]/60 shrink-0" />
                              <span className="truncate">{s.email}</span>
                            </span>
                            {s.phone && (
                              <span className="flex items-center gap-2">
                                <PhoneCall size={13} className="text-white/40 shrink-0" />
                                <span>{s.phone}</span>
                              </span>
                            )}
                          </div>

                          {/* Notes */}
                          {s.notes && (
                            <p className="text-[11px] font-sans text-white/40 italic bg-white/[0.02] p-3 rounded-xl border border-white/5 leading-relaxed">
                              &ldquo;{s.notes}&rdquo;
                            </p>
                          )}
                        </div>

                        {/* Card Actions Toolbar */}
                        <div className="flex items-center justify-between gap-2 pt-4 border-t border-white/10 font-sans text-xs">
                          <button
                            type="button"
                            onClick={() => handleRestoreStaff(s.id, s.name)}
                            data-testid={`restore-staff-btn-${s.id}`}
                            className="bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 px-4 py-2 rounded-xl text-xs font-medium tracking-wider uppercase transition-all cursor-pointer flex items-center gap-1.5 shadow-sm"
                          >
                            <RotateCcw size={13} />
                            <span>Restore to Active</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteStaff(s.id, s.name)}
                            data-testid={`delete-permanent-staff-btn-${s.id}`}
                            className="text-white/30 hover:text-rose-400 p-2 rounded-lg hover:bg-rose-500/10 transition-colors cursor-pointer"
                            title="Permanently erase from database"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Empty state for Archived */}
                  {archivedStaff.length === 0 && (
                    <div className="text-center py-20 text-white/30 font-sans text-xs uppercase tracking-widest border border-dashed border-white/10 rounded-2xl flex flex-col items-center gap-4">
                      <Archive size={32} className="text-[#C5A059]/40" />
                      <span>No staff members in archive</span>
                      <p className="text-[11px] text-white/40 normal-case max-w-sm">
                        When resident artists or staff members take hiatus or depart, archiving them here preserves all their client history and commissions.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          )}

          {/* TAB 3: MEDIA & GALLERY HUB (PORTFOLIO GALLERY + SITE VISUALS) */}
          {activeTab === "portfolio" && (
            <MediaGalleryHub
              isAdmin={isAdmin}
              artworks={artworks}
              categories={categories}
              artists={artists}
              siteSettings={siteMediaSettings}
              featuredLimit={selectedWorksLimit}
              isSavingCategories={isSavingCategories}
              onSaveCategories={saveCategoriesToBackend}
              onRenameCategory={handleRenameCategory}
              onRequestRemoveCategory={handleRemoveCategory}
              onDeleteArtwork={handleDeleteArtwork}
              onToggleFeatured={handleToggleFeaturedArtwork}
              onChangeFeaturedLimit={handleChangeFeaturedLimit}
              onRefresh={async (msg) => {
                showToast(msg);
                await loadData();
              }}
              onSiteMediaUpdated={handleSiteMediaUpdated}
              onRequestConfirm={({ title, message, confirmText, onConfirm }) => {
                setConfirmModal({
                  isOpen: true,
                  title,
                  message,
                  confirmText,
                  variant: "default",
                  onConfirm: async () => {
                    setConfirmModal((prev) => ({ ...prev, isOpen: false }));
                    await onConfirm();
                  },
                });
              }}
              onToast={showToast}
            />
          )}

          {/* TAB 4: THE ARTISTS */}
          {activeTab === "artists" && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-12">
              <div className="flex flex-col gap-2">
                <h1 className="text-3xl md:text-5xl font-serif">The Resident <span className="italic">Artists.</span></h1>
                <p className="text-white/50 font-sans text-sm font-light">Manage your resident artists, specializations, portraits, and booking status.</p>
              </div>

              {/* Add New Artist Form */}
              <form onSubmit={handleAddArtist} className="bg-white/5 border border-white/10 p-8 md:p-10 rounded-2xl flex flex-col gap-8 max-w-3xl">
                <h3 className="font-serif text-2xl flex items-center gap-3">
                  <Users size={20} /> Add Resident Artist
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="flex flex-col gap-3">
                    <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">Artist Name</label>
                    <input
                      required
                      type="text"
                      placeholder="e.g. Valentina"
                      value={newArtistName}
                      onChange={(e) => setNewArtistName(e.target.value)}
                      className="bg-black/60 border border-white/10 rounded-xl px-5 py-4 font-sans text-sm outline-none focus:border-white/40 transition-colors"
                    />
                  </div>

                  <div className="flex flex-col gap-3">
                    <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">Specialty / Style</label>
                    <input
                      required
                      type="text"
                      placeholder="e.g. High-Contrast Blackwork"
                      value={newArtistSpecialty}
                      onChange={(e) => setNewArtistSpecialty(e.target.value)}
                      className="bg-black/60 border border-white/10 rounded-xl px-5 py-4 font-sans text-sm outline-none focus:border-white/40 transition-colors"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-3">
                  <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">Instagram Handle</label>
                  <input
                    type="text"
                    placeholder="e.g. @valentina_ink"
                    value={newArtistInstagram}
                    onChange={(e) => setNewArtistInstagram(e.target.value)}
                    className="bg-black/60 border border-white/10 rounded-xl px-5 py-4 font-sans text-sm outline-none focus:border-white/40 transition-colors"
                  />
                </div>

                <div className="flex flex-col gap-3">
                  <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">Artist Biography / Philosophy</label>
                  <textarea
                    rows={3}
                    placeholder="Short artist statement regarding technique, background, and ethos..."
                    value={newArtistBio}
                    onChange={(e) => setNewArtistBio(e.target.value)}
                    className="bg-black/60 border border-white/10 rounded-xl p-4 font-sans text-sm outline-none focus:border-white/40 transition-colors text-white"
                  />
                </div>

                <div className="flex flex-col gap-3">
                  <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">Portrait Photo (Auto-Optimized to WebP)</label>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) {
                        setSelectedArtistFile(null);
                        return;
                      }
                      const check = validateClientImageFile(f);
                      if (!check.ok) {
                        showToast(check.error);
                        e.target.value = "";
                        return;
                      }
                      setSelectedArtistFile(f);
                    }}
                    className="bg-black/60 border border-white/10 rounded-xl p-4 font-sans text-xs text-white/60 file:bg-white file:text-black file:border-0 file:px-4 file:py-2 file:rounded-lg file:font-sans file:text-xs file:font-bold file:uppercase file:mr-4 hover:file:bg-zinc-200 cursor-pointer"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isUploadingArtist || !newArtistName || !newArtistSpecialty}
                  className="bg-white text-black px-8 py-5 rounded-xl font-sans text-xs tracking-widest uppercase font-bold hover:bg-zinc-200 transition-colors flex items-center justify-center gap-3 self-start cursor-pointer disabled:opacity-40"
                >
                  {isUploadingArtist ? <RefreshCw size={16} className="animate-spin" /> : <Plus size={16} />}
                  <span>Add Resident Artist</span>
                </button>
              </form>

              {/* Published Artists Grid */}
              <div className="flex flex-col gap-6">
                <h3 className="font-serif text-2xl">Resident Artists Roster ({artists.length})</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {artists.map((art) => {
                    const imgSrc = imageUrl(art.avatar || art.avatar_url, 600);
                    return (
                      <div key={art._id} className="bg-white/5 border border-white/10 rounded-2xl overflow-hidden flex flex-col group">
                        <div className="relative aspect-[3/4] overflow-hidden bg-black">
                          <Image src={imgSrc} alt={art.name} fill className="object-cover group-hover:scale-105 transition-transform duration-700" />
                        </div>
                        <div className="p-6 flex flex-col gap-3">
                          <div className="flex justify-between items-start">
                            <div className="flex flex-col">
                              <span className="font-serif text-2xl">{art.name}</span>
                              <span className="font-sans text-[10px] text-white/40 uppercase tracking-widest">{art.specialty}</span>
                            </div>
                            <div className="flex gap-1">
                              <button
                                onClick={() => setEditingArtist(art)}
                                title="Edit Artist"
                                aria-label="Edit Artist"
                                className="text-white/30 hover:text-emerald-400 transition-colors p-2 cursor-pointer"
                              >
                                <Edit2 size={16} />
                              </button>
                              <button
                                onClick={() => handleDeleteArtist(art._id)}
                                title="Delete Artist"
                                aria-label="Delete Artist"
                                className="text-white/30 hover:text-red-400 transition-colors p-2 cursor-pointer"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </div>
                          {art.bio && <p className="font-sans text-xs text-white/60 font-light line-clamp-3">{art.bio}</p>}
                          {art.instagram && <span className="font-sans text-[10px] text-white/30">{art.instagram}</span>}
                          <div className="pt-3 mt-auto border-t border-white/10 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setCalendarArtistFocus(art.name);
                                navigateToTab("bookings");
                              }}
                              className="min-h-[38px] flex-1 px-3 py-2 rounded-xl bg-white/5 hover:bg-[#C5A059] text-white/80 hover:text-black border border-white/15 hover:border-[#C5A059] text-[11px] font-sans uppercase tracking-wider font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <CalendarCheck size={13} />
                              <span>View Calendar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openBlockModal({ artistName: art.name })}
                              className="min-h-[38px] px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white/70 hover:text-white border border-white/10 text-[11px] font-sans uppercase tracking-wider inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                              title={`Mark off-day or holiday for ${art.name}`}
                            >
                              <CalendarOff size={13} className="text-rose-300" />
                              <span>Off / Leave</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {artists.length === 0 && (
                    <div className="col-span-full text-center py-16 text-white/30 font-sans text-xs uppercase tracking-widest border border-dashed border-white/10 rounded-xl">
                      No custom artists added yet. The website will display resident fallbacks until you add your first artist above!
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {/* TAB 5: AFTERCARE */}
          {activeTab === "aftercare" && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-12">
              <div className="flex flex-col gap-2">
                <h1 className="text-3xl md:text-5xl font-serif">Aftercare <span className="italic">Protocol.</span></h1>
                <p className="text-white/50 font-sans text-sm font-light">
                  Manage recovery phases, hygienic washing instructions, and medical cautions displayed on the public `/aftercare` guide.
                </p>
              </div>

              {/* Add New Aftercare Phase Form */}
              <form onSubmit={handleAddAftercare} className="bg-white/5 border border-white/10 p-8 md:p-10 rounded-2xl flex flex-col gap-8 max-w-4xl">
                <h3 className="font-serif text-2xl flex items-center gap-3">
                  <HeartHandshake size={22} className="text-white/70" /> Add New Recovery Phase
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="flex flex-col gap-3">
                    <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">Section Title *</label>
                    <input
                      required
                      type="text"
                      placeholder="e.g. Phase 1: Initial Settlement"
                      value={newAftercareTitle}
                      onChange={(e) => setNewAftercareTitle(e.target.value)}
                      className="bg-black/60 border border-white/10 rounded-xl px-5 py-4 font-sans text-sm outline-none focus:border-white/40 transition-colors text-white"
                    />
                  </div>

                  <div className="flex flex-col gap-3">
                    <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">Healing Stage *</label>
                    <input
                      required
                      type="text"
                      placeholder="e.g. Day 1-3"
                      value={newAftercareStage}
                      onChange={(e) => setNewAftercareStage(e.target.value)}
                      className="bg-black/60 border border-white/10 rounded-xl px-5 py-4 font-sans text-sm outline-none focus:border-white/40 transition-colors text-white"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-3">
                  <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">
                    Step-by-Step Instructions (One per line)
                  </label>
                  <textarea
                    rows={4}
                    placeholder="Keep original dressing on for 24 hours.&#10;Wash with lukewarm water and unscented anti-bacterial soap.&#10;Pat dry with clean paper towel. Do not rub.&#10;Apply a very thin layer of ointment."
                    value={newAftercareInstructions}
                    onChange={(e) => setNewAftercareInstructions(e.target.value)}
                    className="bg-black/60 border border-white/10 rounded-xl p-4 font-sans text-sm outline-none focus:border-white/40 transition-colors text-white font-light leading-relaxed"
                  />
                  <span className="text-[10px] text-white/30 font-sans">
                    Each new line will render as a discrete checklist step on the live page.
                  </span>
                </div>

                <div className="flex flex-col gap-3">
                  <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">
                    Warning / Caution Note
                  </label>
                  <textarea
                    rows={2}
                    placeholder="e.g. Your piece is in its most delicate architectural state. Follow the recovery protocol with precision."
                    value={newAftercareWarning}
                    onChange={(e) => setNewAftercareWarning(e.target.value)}
                    className="bg-black/60 border border-white/10 rounded-xl p-4 font-sans text-sm outline-none focus:border-white/40 transition-colors text-white font-light"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSavingAftercare || !newAftercareTitle || !newAftercareStage}
                  className="bg-white text-black px-8 py-5 rounded-xl font-sans text-xs tracking-widest uppercase font-bold hover:bg-zinc-200 transition-colors flex items-center justify-center gap-3 self-start cursor-pointer disabled:opacity-40"
                >
                  {isSavingAftercare ? <RefreshCw size={16} className="animate-spin" /> : <Plus size={16} />}
                  <span>Save Recovery Phase</span>
                </button>
              </form>

              {/* Published Aftercare Roster */}
              <div className="flex flex-col gap-6">
                <h3 className="font-serif text-2xl">Published Recovery Phases ({aftercareList.length})</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {aftercareList.map((item, idx) => (
                    <div
                      key={item._id || idx}
                      className="bg-white/5 border border-white/10 rounded-2xl p-6 md:p-8 flex flex-col justify-between gap-6 group hover:bg-white/[0.08] transition-all relative"
                    >
                      <div className="flex flex-col gap-4">
                        <div className="flex justify-between items-start">
                          <div className="flex flex-col gap-1">
                            <span className="font-sans text-[10px] font-bold text-amber-400/80 uppercase tracking-widest">
                              {item.stage}
                            </span>
                            <h4 className="font-serif text-xl text-white">{item.title}</h4>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => setEditingAftercare(item)}
                              className="text-white/40 hover:text-white p-2 transition-colors cursor-pointer rounded-lg hover:bg-white/10"
                              title="Edit Aftercare Phase"
                            >
                              <Edit2 size={16} />
                            </button>
                            <button
                              onClick={() => handleDeleteAftercare(item._id)}
                              className="text-white/40 hover:text-red-400 p-2 transition-colors cursor-pointer rounded-lg hover:bg-red-500/10"
                              title="Delete Phase"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </div>

                        {item.instructions && item.instructions.length > 0 && (
                          <div className="flex flex-col gap-2 mt-2">
                            {item.instructions.map((inst, i) => (
                              <div key={i} className="flex items-start gap-2.5 text-xs text-white/60 font-light font-sans">
                                <span className="text-white/30 font-mono text-[10px] shrink-0 mt-0.5">0{i + 1}</span>
                                <span>{inst}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        {item.warningNote && (
                          <div className="bg-red-500/10 border border-red-500/20 p-3.5 rounded-xl text-[11px] text-red-300 font-sans font-light mt-2">
                            ⚠️ {item.warningNote}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}

                  {aftercareList.length === 0 && (
                    <div className="col-span-full text-center py-20 text-white/30 font-sans text-xs uppercase tracking-widest border border-dashed border-white/10 rounded-2xl">
                      No custom aftercare phases found in the database. Add your first phase above or default protocols will be shown!
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {/* TAB 6: HEALING PROJECTS */}
          {activeTab === "healingProjects" && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-12">
              <div className="flex flex-col gap-2">
                <h1 className="text-3xl md:text-5xl font-serif">Healing <span className="italic">Projects.</span></h1>
                <p className="text-white/50 font-sans text-sm font-light">
                  Publish editorial narratives, case studies, and transformation chronicles for the `/healing-projects` gallery.
                </p>
              </div>

              {/* Add New Healing Project Form */}
              <form onSubmit={handleAddHealingProject} className="bg-white/5 border border-white/10 p-8 md:p-10 rounded-2xl flex flex-col gap-8 max-w-4xl">
                <h3 className="font-serif text-2xl flex items-center gap-3">
                  <BookOpen size={22} className="text-white/70" /> Publish New Story & Case Study
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="flex flex-col gap-3">
                    <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">Story Title *</label>
                    <input
                      required
                      type="text"
                      placeholder="e.g. Sacred Geometry & Anatomical Alignment"
                      value={newProjectTitle}
                      onChange={(e) => setNewProjectTitle(e.target.value)}
                      className="bg-black/60 border border-white/10 rounded-xl px-5 py-4 font-sans text-sm outline-none focus:border-white/40 transition-colors text-white"
                    />
                  </div>

                  <div className="flex flex-col gap-3">
                    <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">Subtitle / Read Time *</label>
                    <input
                      required
                      type="text"
                      placeholder="e.g. February 04 • 5 minutes • Craft & Ritual"
                      value={newProjectSubtitle}
                      onChange={(e) => setNewProjectSubtitle(e.target.value)}
                      className="bg-black/60 border border-white/10 rounded-xl px-5 py-4 font-sans text-sm outline-none focus:border-white/40 transition-colors text-white"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-3">
                  <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">
                    Story Excerpt / Synopsis *
                  </label>
                  <textarea
                    required
                    rows={3}
                    placeholder="Exploring how geometric precision aligns with natural muscle contours to create permanence..."
                    value={newProjectExcerpt}
                    onChange={(e) => setNewProjectExcerpt(e.target.value)}
                    className="bg-black/60 border border-white/10 rounded-xl p-4 font-sans text-sm outline-none focus:border-white/40 transition-colors text-white font-light leading-relaxed"
                  />
                </div>

                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">
                      Full Story Article (Optional)
                    </label>
                    <span className="font-sans text-[10px] text-white/35">
                      Separate paragraphs with a blank line — shown on the dedicated reading page
                    </span>
                  </div>
                  <textarea
                    rows={6}
                    placeholder="Write the full story behind the piece, scar cover-up or healing journey, and studio process..."
                    value={newProjectContent}
                    onChange={(e) => setNewProjectContent(e.target.value)}
                    className="bg-black/60 border border-white/10 rounded-xl p-4 font-sans text-sm outline-none focus:border-white/40 transition-colors text-white font-light leading-relaxed"
                  />
                </div>

                {/* Cover Image Upload */}
                <div className="flex flex-col gap-3">
                  <label className="font-sans text-[10px] tracking-widest uppercase text-white/40">Cover Photo (Auto-Optimized to WebP)</label>
                  <label className="flex flex-col items-center justify-center border-2 border-dashed border-white/10 hover:border-white/30 rounded-xl p-8 cursor-pointer transition-colors bg-black/40">
                    <Upload size={24} className="text-white/40 mb-2" />
                    <span className="font-sans text-xs text-white/60 font-medium">
                      {selectedProjectFile ? selectedProjectFile.name : "Select story cover photography"}
                    </span>
                    <span className="font-sans text-[10px] text-white/30 mt-1 uppercase tracking-widest">
                      JPG, PNG, WebP (automatically compressed for fast loading)
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const check = validateClientImageFile(f);
                        if (!check.ok) {
                          showToast(check.error);
                          e.target.value = "";
                          return;
                        }
                        setSelectedProjectFile(f);
                      }}
                      className="hidden"
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={isSavingProject || !newProjectTitle || !newProjectSubtitle || !newProjectExcerpt}
                  className="bg-white text-black px-8 py-5 rounded-xl font-sans text-xs tracking-widest uppercase font-bold hover:bg-zinc-200 transition-colors flex items-center justify-center gap-3 self-start cursor-pointer disabled:opacity-40"
                >
                  {isSavingProject ? <RefreshCw size={16} className="animate-spin" /> : <Plus size={16} />}
                  <span>Publish Story</span>
                </button>
              </form>

              {/* Published Projects Grid */}
              <div className="flex flex-col gap-6">
                <h3 className="font-serif text-2xl">Published Chronicles ({healingProjects.length})</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {healingProjects.map((proj) => (
                    <div
                      key={proj._id}
                      className="bg-white/5 border border-white/10 rounded-2xl overflow-hidden flex flex-col justify-between group hover:bg-white/[0.08] transition-all"
                    >
                      <div className="flex flex-col">
                        <div className="relative w-full h-48 bg-black/60 overflow-hidden">
                          {proj.cover_image_url || proj.coverImage ? (
                            <Image
                              src={imageUrl(proj.cover_image_url || proj.coverImage, 600)}
                              alt={proj.title}
                              fill
                              className="object-cover group-hover:scale-105 transition-transform duration-700"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-white/20 font-serif text-lg">
                              No Cover Photo
                            </div>
                          )}
                        </div>

                        <div className="p-6 flex flex-col gap-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-sans text-[10px] text-white/40 uppercase tracking-widest truncate">
                              {proj.subtitle}
                            </span>
                            <span
                              className={`shrink-0 font-mono text-[9px] uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                                extractHealingParagraphs(proj.content).length > 0
                                  ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                                  : "bg-white/5 text-white/45 border-white/10"
                              }`}
                            >
                              {extractHealingParagraphs(proj.content).length > 0 ? "Full Article" : "Summary"}
                            </span>
                          </div>
                          <h4 className="font-serif text-xl text-white line-clamp-2">{proj.title}</h4>
                          <p className="font-sans text-xs text-white/60 font-light line-clamp-3 leading-relaxed">
                            {proj.excerpt}
                          </p>
                        </div>
                      </div>

                      <div className="p-6 pt-0 border-t border-white/5 flex items-center justify-between mt-4">
                        <Link
                          href={proj.slug?.current ? `/healing-projects/${proj.slug.current}` : `/healing-projects`}
                          target="_blank"
                          className="font-sans text-[10px] text-white/40 hover:text-white uppercase tracking-widest flex items-center gap-1.5 transition-colors"
                        >
                          <span>Read Live</span>
                          <ExternalLink size={11} />
                        </Link>

                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => setEditingProject(proj)}
                            className="text-white/40 hover:text-white p-2 transition-colors cursor-pointer rounded-lg hover:bg-white/10"
                            title="Edit Story"
                          >
                            <Edit2 size={16} />
                          </button>
                          <button
                            onClick={() => handleDeleteHealingProject(proj._id)}
                            className="text-white/40 hover:text-red-400 p-2 transition-colors cursor-pointer rounded-lg hover:bg-red-500/10"
                            title="Delete Story"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}

                  {healingProjects.length === 0 && (
                    <div className="col-span-full text-center py-20 text-white/30 font-sans text-xs uppercase tracking-widest border border-dashed border-white/10 rounded-2xl">
                      No healing project stories published in the database yet. Publish your first case study above!
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {/* TAB 7: BOOKINGS ENGINE */}
          {activeTab === "bookings" && (
            <BookingsEngine
              bookings={scopedBookings}
              artists={artists}
              calendarBlocks={calendarBlocks}
              settings={settings}
              isAdmin={isAdmin}
              isArtist={isArtist}
              currentArtistName={currentUser?.name}
              initialArtistFilter={calendarArtistFocus}
              isUpdatingBooking={isUpdatingBooking}
              onOpenManualBooking={openManualBooking}
              onOpenBlockModal={openBlockModal}
              onDeleteBlock={handleDeleteCalendarBlock}
              onDeleteBlocks={handleDeleteCalendarBlocks}
              onReviewBlock={handleReviewCalendarBlocks}
              onUpdateStatus={handleUpdateBookingStatus}
              onRequestConfirm={setConfirmingBooking}
              onCompleteSession={setCompletingBooking}
              onEditBooking={(b) => {
                setEditingBooking(b);
                setIsEditBookingOpen(true);
              }}
              onPreviewBooking={setPreviewBooking}
              onArchiveBooking={handleArchiveBooking}
              onRestoreBooking={handleRestoreBooking}
              onDeleteBooking={handleDeleteBooking}
              onExpandImage={setExpandedImage}
            />
          )}

          {/* TAB 8: SETTLEMENT & PAYOUTS */}
          {activeTab === "settlement" && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col gap-8"
            >
              <div className="flex flex-col lg:flex-row justify-between lg:items-end gap-4">
                <div className="flex flex-col gap-2">
                  <span className="font-sans text-[10px] uppercase tracking-[0.3em] text-[#C5A059] font-semibold">
                    {isArtist ? "Personal Earnings & Commission Ledger" : "Studio Finance & Artist Payroll"}
                  </span>
                  <h1 className="text-3xl md:text-5xl font-serif">
                    {isArtist ? (
                      <>
                        My Monthly <span className="italic">Payouts.</span>
                      </>
                    ) : (
                      <>
                        Settlement <span className="italic">&amp; Payouts.</span>
                      </>
                    )}
                  </h1>
                  <p className="text-white/50 font-sans text-sm font-light max-w-2xl">
                    {isArtist
                      ? "Review your monthly completed sessions, commission split, tips, mid-month advances, and export your ledger."
                      : "Calculate monthly gross revenue, 50% resident artist splits, tips, cash advances, cafe/khaja tabs, and export directly to Excel."}
                  </p>
                </div>
              </div>

              <StudioSettlementView
                bookings={scopedBookings}
                artists={artists}
                settlementEntries={settlementEntries}
                isArtist={isArtist}
                currentArtistName={currentUser?.name}
                onAddEntry={handleAddSettlementEntry}
                onDeleteEntry={handleDeleteSettlementEntry}
                onEditBooking={(b) => {
                  setEditingBooking(b);
                  setIsEditBookingOpen(true);
                }}
                onCompleteSession={setCompletingBooking}
              />
            </motion.div>
          )}
        </main>
      </div>

      {/* Edit Modals */}
      <EditArtistModal
        isOpen={!!editingArtist}
        artist={editingArtist}
        onClose={() => setEditingArtist(null)}
        onSave={handleUpdateArtist}
      />

      {/* Staff Management Modals */}
      <AddStaffModal
        isOpen={isAddStaffOpen}
        onClose={() => setIsAddStaffOpen(false)}
        onSave={handleAddStaff}
        artists={artists}
      />

      <EditStaffModal
        isOpen={!!editingStaff}
        staff={editingStaff}
        onClose={() => setEditingStaff(null)}
        onSave={handleUpdateStaff}
        artists={artists}
        onArchive={handleArchiveStaff}
      />

      <EditAftercareModal
        isOpen={!!editingAftercare}
        item={editingAftercare}
        onClose={() => setEditingAftercare(null)}
        onSave={handleUpdateAftercare}
      />

      <EditHealingProjectModal
        isOpen={!!editingProject}
        project={editingProject}
        onClose={() => setEditingProject(null)}
        onSave={handleUpdateHealingProject}
      />

      {/* Confirmation Modal */}
      <ConfirmationModal
        isOpen={confirmModal.isOpen}
        title={confirmModal.title}
        message={confirmModal.message}
        confirmText={confirmModal.confirmText}
        cancelText={confirmModal.cancelText}
        variant={confirmModal.variant}
        onConfirm={confirmModal.onConfirm}
        onCancel={() => setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
      />

      {/* Notification Simulation & Preview Modal */}
      <NotificationPreviewModal
        isOpen={!!previewBooking}
        onClose={() => setPreviewBooking(null)}
        booking={previewBooking}
        studioSettings={settings as SiteSettings}
        isArtist={isArtist}
        onBookingUpdated={(updated) => {
          setBookings((prev) =>
            prev.map((b) => (b._id === updated._id ? { ...b, ...updated } : b))
          );
          setPreviewBooking(updated);
        }}
      />

      {/* Manual Front Desk Walk-in / Phone Reservation Modal */}
      <ManualBookingModal
        isOpen={isManualBookingOpen}
        onClose={() => {
          setIsManualBookingOpen(false);
          setManualBookingPrefill(null);
        }}
        onSuccess={(newBooking, allCreated) => {
          const createdList = allCreated && allCreated.length > 0 ? allCreated : [newBooking];
          setBookings((prev) => [...createdList, ...prev]);
          if (!isArtist) loadAnalytics();
          const daySuffix =
            createdList.length > 1 ? ` (${createdList.length} session days)` : "";
          showToast(
            isArtist || newBooking.status === "pending"
              ? `Booking request submitted for ${newBooking.clientName} (${newBooking.bookingRef || "Pending Review"})${daySuffix}`
              : newBooking.status === "hold"
              ? `Date held (awaiting deposit) for ${newBooking.clientName}${daySuffix}`
              : `Reservation confirmed for ${newBooking.clientName} (${newBooking.bookingRef || "Walk-in"})${daySuffix}`
          );
        }}
        artists={artists.map((a) => ({ id: a._id, name: a.name }))}
        openTime={settings.openTime}
        closeTime={settings.closeTime}
        initialDate={manualBookingPrefill?.date}
        initialSlot={manualBookingPrefill?.slot}
        prefill={manualBookingPrefill}
        calendarBlocks={calendarBlocks}
        existingBookings={bookings}
        maxBookingsPerSlot={settings.maxBookingsPerSlot}
        currentUser={currentUser}
      />

      {/* Calendar Off-Day / Holiday / Convention Modal */}
      <CalendarBlockModal
        isOpen={isBlockModalOpen}
        onClose={() => {
          setIsBlockModalOpen(false);
          setBlockModalPrefill(null);
        }}
        onSuccess={(createdBlocks) => {
          if (createdBlocks.length > 0) {
            setCalendarBlocks((prev) => [...prev, ...createdBlocks]);
            const isPendingSubmission = createdBlocks.some(
              (blk) => blk.approvalStatus === "pending"
            );
            showToast(
              isPendingSubmission
                ? createdBlocks.length > 1
                  ? `Leave request (${createdBlocks.length} days) submitted for Admin approval.`
                  : `"${createdBlocks[0].title}" request submitted for Admin approval.`
                : createdBlocks.length > 1
                ? `Added "${createdBlocks[0].title}" across ${createdBlocks.length} days on calendar.`
                : `Added "${createdBlocks[0].title}" to studio calendar.`
            );
          }
        }}
        initialDate={blockModalPrefill?.date}
        initialArtistName={blockModalPrefill?.artistName}
        artists={artists.map((a) => ({ id: a._id, name: a.name }))}
        existingBookings={scopedBookings}
        isArtist={isArtist}
        currentUser={currentUser}
      />

      {/* Assign Time & Confirm Booking Modal */}
      <ConfirmBookingModal
        isOpen={!!confirmingBooking}
        booking={confirmingBooking}
        onClose={() => setConfirmingBooking(null)}
        onConfirm={handleConfirmBookingWithSchedule}
        openTime={settings.openTime}
        closeTime={settings.closeTime}
        artists={artists.map((a) => ({ id: a._id, name: a.name }))}
        existingBookings={bookings}
        maxBookingsPerSlot={settings.maxBookingsPerSlot}
      />

      {/* Complete Session & Record Payment Modal */}
      <CompleteSessionModal
        isOpen={!!completingBooking}
        booking={completingBooking}
        onClose={() => setCompletingBooking(null)}
        onComplete={handleCompleteBookingWithPayment}
      />

      {/* Edit Booking Details Modal */}
      <EditBookingModal
        isOpen={isEditBookingOpen}
        onClose={() => {
          setIsEditBookingOpen(false);
          setEditingBooking(null);
        }}
        booking={editingBooking}
        onSuccess={handleBookingUpdated}
        isArtist={isArtist}
        openTime={settings.openTime}
        closeTime={settings.closeTime}
        artists={artists.map((a) => ({ id: a._id, name: a.name }))}
        existingBookings={bookings}
        maxBookingsPerSlot={settings.maxBookingsPerSlot}
      />

      {/* Reference Image Lightbox Modal */}
      <AnimatePresence>
        {expandedImage && (
          <div
            onClick={() => setExpandedImage(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 md:p-8 bg-black/90 backdrop-blur-md cursor-pointer"
          >
            <div className="relative max-w-4xl w-full max-h-[85vh] h-full flex items-center justify-center">
              <Image
                src={expandedImage}
                alt="Client reference expanded"
                fill
                className="object-contain"
              />
              <button
                type="button"
                aria-label="Close expanded image"
                onClick={() => setExpandedImage(null)}
                className="absolute top-4 right-4 text-white/60 hover:text-white bg-black/60 p-3 rounded-full border border-white/20 transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
