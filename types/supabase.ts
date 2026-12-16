export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      site_settings: {
        Row: {
          id: string;
          studio_name: string;
          tagline: string | null;
          phone: string | null;
          email: string | null;
          address: string | null;
          google_maps_url: string | null;
          hours: string | null;
          open_time: string | null;
          close_time: string | null;
          is_temporarily_closed: boolean;
          closure_reason: string | null;
          closed_days: string[] | null;
          slot_duration: number;
          buffer_minutes: number;
          max_bookings_per_slot: number;
          blocked_dates: string[] | null;
          instagram: string | null;
          facebook: string | null;
          hero_image_url: string | null;
          editorial_image_url: string | null;
          studio_image_url: string | null;
          studio_page_interior_image_url: string | null;
          studio_page_workstation_image_url: string | null;
          selected_works_limit?: number | null;
          updated_at: string;
        };
        Insert: {
          id?: string;
          studio_name?: string;
          tagline?: string | null;
          phone?: string | null;
          email?: string | null;
          address?: string | null;
          google_maps_url?: string | null;
          hours?: string | null;
          open_time?: string | null;
          close_time?: string | null;
          is_temporarily_closed?: boolean;
          closure_reason?: string | null;
          closed_days?: string[] | null;
          slot_duration?: number;
          buffer_minutes?: number;
          max_bookings_per_slot?: number;
          blocked_dates?: string[] | null;
          instagram?: string | null;
          facebook?: string | null;
          hero_image_url?: string | null;
          editorial_image_url?: string | null;
          studio_image_url?: string | null;
          studio_page_interior_image_url?: string | null;
          studio_page_workstation_image_url?: string | null;
          selected_works_limit?: number | null;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["site_settings"]["Insert"]>;
        Relationships: [];
      };
      categories: {
        Row: {
          id: string;
          title: string;
          sort_order: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          sort_order?: number;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["categories"]["Insert"]>;
        Relationships: [];
      };
      artists: {
        Row: {
          id: string;
          name: string;
          slug: string;
          specialty: string;
          bio: string | null;
          avatar_url: string | null;
          instagram: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          specialty: string;
          bio?: string | null;
          avatar_url?: string | null;
          instagram?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["artists"]["Insert"]>;
        Relationships: [];
      };
      artworks: {
        Row: {
          id: string;
          title: string;
          slug: string | null;
          style: string | null;
          category_id: string | null;
          artist_id: string | null;
          image_url: string;
          featured: boolean;
          description: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          slug?: string | null;
          style?: string | null;
          category_id?: string | null;
          artist_id?: string | null;
          image_url: string;
          featured?: boolean;
          description?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["artworks"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "artworks_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "artworks_artist_id_fkey";
            columns: ["artist_id"];
            isOneToOne: false;
            referencedRelation: "artists";
            referencedColumns: ["id"];
          }
        ];
      };
      bookings: {
        Row: {
          id: string;
          booking_ref: string;
          client_name: string;
          client_email: string | null;
          client_phone: string | null;
          booking_source: "online" | "walk-in" | "phone" | "dm";
          requested_date: string;
          requested_time_slot: string;
          preferred_artist: string | null;
          placement: string | null;
          size: string | null;
          concept: string | null;
          reference_image_url: string | null;
          status: "pending" | "hold" | "confirmed" | "completed" | "cancelled";
          is_archived: boolean;
          archived_at: string | null;
          admin_notes: string | null;
          notification_log: Json | null;
          submitted_at: string;
          confirmed_at: string | null;
          referred_by_name: string | null;
          referred_by_email: string | null;
          referred_by_staff_id: string | null;
          health_notes: string | null;
          deposit_amount?: number | null;
          final_payment?: number | null;
          tip_amount?: number | null;
          payment_method?: "cash" | "esewa" | "fonepay" | "bank" | "card" | "mixed" | null;
          deposit_status?: "unpaid" | "paid" | "forfeited" | "refunded" | null;
        };
        Insert: {
          id?: string;
          booking_ref: string;
          client_name: string;
          client_email?: string | null;
          client_phone?: string | null;
          booking_source?: "online" | "walk-in" | "phone" | "dm";
          requested_date: string;
          requested_time_slot: string;
          preferred_artist?: string | null;
          placement?: string | null;
          size?: string | null;
          concept?: string | null;
          reference_image_url?: string | null;
          status?: "pending" | "hold" | "confirmed" | "completed" | "cancelled";
          is_archived?: boolean;
          archived_at?: string | null;
          admin_notes?: string | null;
          notification_log?: Json | null;
          submitted_at?: string;
          confirmed_at?: string | null;
          referred_by_name?: string | null;
          referred_by_email?: string | null;
          referred_by_staff_id?: string | null;
          health_notes?: string | null;
          deposit_amount?: number | null;
          final_payment?: number | null;
          tip_amount?: number | null;
          payment_method?: "cash" | "esewa" | "fonepay" | "bank" | "card" | "mixed" | null;
          deposit_status?: "unpaid" | "paid" | "forfeited" | "refunded" | null;
        };
        Update: Partial<Database["public"]["Tables"]["bookings"]["Insert"]>;
        Relationships: [];
      };
      aftercare: {
        Row: {
          id: string;
          title: string;
          stage: string;
          instructions: string[] | null;
          warning_note: string | null;
          sort_order: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          stage: string;
          instructions?: string[] | null;
          warning_note?: string | null;
          sort_order?: number;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["aftercare"]["Insert"]>;
        Relationships: [];
      };
      healing_projects: {
        Row: {
          id: string;
          title: string;
          subtitle: string | null;
          slug: string;
          cover_image_url: string | null;
          excerpt: string | null;
          content: Json | null;
          published_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          subtitle?: string | null;
          slug: string;
          cover_image_url?: string | null;
          excerpt?: string | null;
          content?: Json | null;
          published_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["healing_projects"]["Insert"]>;
        Relationships: [];
      };
      staff: {
        Row: {
          id: string;
          name: string;
          email: string;
          phone: string | null;
          role: "admin" | "artist" | "manager";
          designation: string | null;
          status: "active" | "on_leave" | "inactive";
          artist_id: string | null;
          avatar_url: string | null;
          notes: string | null;
          created_at: string;
          updated_at: string;
          is_archived: boolean;
          archived_at: string | null;
          auth_user_id: string | null;
        };
        Insert: {
          id?: string;
          name: string;
          email: string;
          phone?: string | null;
          role?: "admin" | "artist" | "manager";
          designation?: string | null;
          status?: "active" | "on_leave" | "inactive";
          artist_id?: string | null;
          avatar_url?: string | null;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
          is_archived?: boolean;
          archived_at?: string | null;
          auth_user_id?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["staff"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "staff_artist_id_fkey";
            columns: ["artist_id"];
            isOneToOne: false;
            referencedRelation: "artists";
            referencedColumns: ["id"];
          }
        ];
      };
      calendar_blocks: {
        Row: {
          id: string;
          block_date: string;
          scope: "studio" | "artist";
          artist_id: string | null;
          artist_name: string | null;
          block_type: "off" | "holiday" | "convention" | "partial";
          title: string;
          notes: string;
          approval_status?: "approved" | "pending" | "declined";
          reviewed_by_staff_id?: string | null;
          reviewed_at?: string | null;
          review_note?: string;
          created_by_staff_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          block_date: string;
          scope?: "studio" | "artist";
          artist_id?: string | null;
          artist_name?: string | null;
          block_type?: "off" | "holiday" | "convention" | "partial";
          title?: string;
          notes?: string;
          approval_status?: "approved" | "pending" | "declined";
          reviewed_by_staff_id?: string | null;
          reviewed_at?: string | null;
          review_note?: string;
          created_by_staff_id?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["calendar_blocks"]["Insert"]>;
        Relationships: [];
      };
      artist_settlement_entries: {
        Row: {
          id: string;
          entry_month: string;
          artist_name: string;
          entry_type: "advance" | "deduction" | "bonus";
          label: string;
          amount: number;
          entry_date: string;
          notes: string;
          created_by_staff_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          entry_month: string;
          artist_name: string;
          entry_type: "advance" | "deduction" | "bonus";
          label: string;
          amount: number;
          entry_date?: string;
          notes?: string;
          created_by_staff_id?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["artist_settlement_entries"]["Insert"]>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

export interface ImageRefObject {
  url?: string;
  asset?: { _ref: string; url?: string };
}

export interface Category {
  _id: string;
  title: string;
  order?: number;
}

export interface Artwork {
  _id: string;
  title: string;
  style?: string;
  categoryRef?: { title: string };
  category_id?: string;
  image: string | { asset: { _ref: string; url?: string } };
  image_url?: string;
  artist?: { name: string };
  artist_id?: string;
  featured?: boolean;
  description?: string;
}

export interface Artist {
  _id: string;
  name: string;
  specialty: string;
  bio?: string;
  avatar?: string | { asset: { _ref: string; url?: string } };
  avatar_url?: string;
  instagram?: string;
}

export interface HealingProject {
  _id: string;
  title: string;
  subtitle?: string;
  slug: { current: string };
  coverImage?: string | { asset: { _ref: string; url?: string } };
  cover_image_url?: string;
  excerpt?: string;
  content?: Json | null;
  publishedAt?: string;
}

export interface SiteSettings {
  studioName?: string;
  tagline?: string;
  phone?: string;
  email?: string;
  address?: string;
  googleMapsUrl?: string;
  hours?: string;
  openTime?: string;
  closeTime?: string;
  isTemporarilyClosed?: boolean;
  closureReason?: string;
  closedDays?: string[];
  slotDuration?: number;
  bufferMinutes?: number;
  maxBookingsPerSlot?: number;
  blockedDates?: string[];
  instagram?: string;
  facebook?: string;
  heroImage?: string | ImageRefObject;
  editorialImage?: string | ImageRefObject;
  studioImage?: string | ImageRefObject;
  studioPageInteriorImage?: string | ImageRefObject;
  studioPageWorkstationImage?: string | ImageRefObject;
  hero_image_url?: string;
  editorial_image_url?: string;
  studio_image_url?: string;
  studio_page_interior_image_url?: string;
  studio_page_workstation_image_url?: string;
  selectedWorksLimit?: number;
}

export interface Booking {
  _id: string;
  bookingRef?: string;
  clientName: string;
  clientEmail?: string;
  clientPhone?: string;
  bookingSource?: "online" | "walk-in" | "phone" | "dm";
  requestedDate: string;
  requestedTimeSlot: string;
  preferredArtist?: string;
  placement?: string;
  size?: string;
  concept?: string;
  healthNotes?: string;
  referenceImage?: string | ImageRefObject | null;
  reference_image_url?: string;
  status: "pending" | "hold" | "confirmed" | "completed" | "cancelled";
  isArchived?: boolean;
  archivedAt?: string;
  adminNotes?: string;
  submittedAt?: string;
  confirmedAt?: string;
  notificationLog?: string | null;
  referredByName?: string;
  referredByEmail?: string;
  referredByStaffId?: string;
  depositAmount?: number;
  finalPayment?: number;
  tipAmount?: number;
  paymentMethod?: PaymentMethod;
  depositStatus?: DepositStatus;
}

export type PaymentMethod = "cash" | "esewa" | "fonepay" | "bank" | "card" | "mixed";
export type DepositStatus = "unpaid" | "paid" | "forfeited" | "refunded";
export type SettlementEntryType = "advance" | "deduction" | "bonus";

export interface SettlementEntry {
  id: string;
  entryMonth: string; // YYYY-MM
  artistName: string;
  entryType: SettlementEntryType;
  label: string;
  amount: number;
  entryDate: string; // YYYY-MM-DD
  notes?: string;
  createdByStaffId?: string | null;
  createdAt?: string;
}

export type CalendarBlockScope = "studio" | "artist";
export type CalendarBlockType = "off" | "holiday" | "convention" | "partial";
export type CalendarBlockApprovalStatus = "approved" | "pending" | "declined";

export interface CalendarBlock {
  id: string;
  blockDate: string; // YYYY-MM-DD
  scope: CalendarBlockScope;
  artistId?: string | null;
  artistName?: string | null;
  blockType: CalendarBlockType;
  title: string;
  notes?: string;
  approvalStatus: CalendarBlockApprovalStatus;
  reviewedByStaffId?: string | null;
  reviewedAt?: string | null;
  reviewNote?: string;
  createdByStaffId?: string | null;
  createdAt?: string;
}

export interface Aftercare {
  _id: string;
  title: string;
  stage: string;
  instructions?: string[];
  warningNote?: string;
}

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: "admin" | "artist" | "manager";
  designation?: string;
  status: "active" | "on_leave" | "inactive";
  artist_id?: string | null;
  avatar_url?: string | null;
  notes?: string;
  created_at?: string;
  updated_at?: string;
  is_archived?: boolean;
  archived_at?: string | null;
  auth_user_id?: string | null;
  artist?: {
    id: string;
    name: string;
    slug: string;
    specialty: string;
    avatar_url: string | null;
  } | null;
}
