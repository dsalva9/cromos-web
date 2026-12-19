// Database types matching Supabase v1.6.0 schema

export interface Profile {
  id: string;
  nickname: string | null;
  avatar_url: string | null;
  postcode: string | null;
  rating_avg: number;
  rating_count: number;
  is_admin: boolean;
  is_suspended: boolean;
  created_at: string | null;
  updated_at: string | null;
  is_patron?: boolean;
  patron_since?: string | null;
}

export interface ItemFieldDefinition {
  name: string;
  type: 'text' | 'number' | 'checkbox' | 'select';
  required: boolean;
  options?: string[];
}

export type ListingConditionCode =
  | 'MT'
  | 'NM'
  | 'EX'
  | 'GD'
  | 'LP'
  | 'PL'
  | 'PO'
  | 'GRADED';

export interface ListingImage {
  id?: number | string;
  image_url: string;
  thumbnail_url?: string | null;
  role?: 'front' | 'back' | 'detail' | 'slab_label' | string | null;
  sort_order?: number;
}

export type ListingCardAttributes = {
  language?: string;
  finish?: string;
  slab_company?: string;
  slab_grade?: string;
  [key: string]: string | undefined;
};

export type ListingCardAttributesInput = {
  language?: string;
  finish?: string;
  slab_company?: string;
  slab_grade?: string;
};

export interface Listing {
  id: number;
  user_id: string;
  author_nickname: string;
  author_avatar_url: string | null;
  author_postcode?: string | null;
  author_location?: string | null; // "Municipio, Provincia"
  author_is_suspended?: boolean | null;  // For admin suspension indicators
  author_deleted_at?: string | null;  // For admin deletion indicators
  author_country_code?: string | null; // For currency display
  deleted_at?: string | null;  // Listing soft deletion timestamp
  title: string;
  description: string | null;
  sticker_number: string | null;
  collection_name: string | null;
  image_url: string | null;
  thumbnail_url?: string | null;  // 400px WebP thumbnail, generated on upload
  status: string;  // DB returns string; narrow at use site
  views_count: number;
  created_at: string;
  copy_id?: number | null;
  slot_id?: number | null;
  template_id?: number | null;
  distance_km?: number | null;
  // Panini-style metadata
  page_number?: number | null;
  page_title?: string | null;
  slot_variant?: string | null;
  global_number?: number | null;
  // New fields
  is_group?: boolean | null;
  group_count?: number | null;
  // Listing type
  listing_type?: 'intercambio' | 'venta' | 'ambos';
  price?: number | null;
  // EU card condition & structured attributes + multi-photo metadata
  condition?: string | null;
  card_attributes?: ListingCardAttributes | null;
  images?: ListingImage[];
  images_count?: number;
  author_completed_trades?: number | null;
  author_is_patron?: boolean;
  author_is_pro?: boolean;
  is_highlighted?: boolean | null;  // Whether listing is currently highlighted (paid feature)
  highlight_expires_at?: string | null;  // ISO timestamp when the highlight expires
}


export type TemplateCategory = 'football' | 'sports' | 'pokemon' | 'tcg' | 'kiosco';

export const TEMPLATE_CATEGORIES: readonly TemplateCategory[] = [
  'football',
  'pokemon',
  'kiosco',
  'sports',
  'tcg',
] as const;

export function isTemplateCategory(
  value: string | null | undefined
): value is TemplateCategory {
  return (
    typeof value === 'string' &&
    (TEMPLATE_CATEGORIES as readonly string[]).includes(value)
  );
}

export interface Template {
  id: number;
  author_id: string;
  author_nickname: string;
  title: string;
  description: string | null;
  image_url: string | null;
  is_public?: boolean;
  rating_avg: number;
  rating_count: number;
  copies_count: number;
  pages_count: number;
  total_slots?: number;
  category?: TemplateCategory;
  created_at: string;
  deleted_at?: string | null;
  item_schema?: ItemFieldDefinition[];
}

export interface TemplateCopy {
  copy_id: number;
  template_id: number;
  title: string;
  is_active: boolean;
  copied_at: string;
  original_author_id?: string;
  original_author_nickname: string;
  image_url?: string;
  completion_percentage?: number;
  completed_slots: number;
  total_slots: number;
}

export interface SlotProgress {
  slot_id: number;
  page_id: number;
  page_number: number;
  page_title: string;
  slot_number: number;
  slot_variant: string;
  global_number: number;
  label: string;
  is_special: boolean;
  status: 'missing' | 'owned' | 'duplicate';
  count: number;
  data?: Record<string, string | number | boolean> | null;
}

export interface UserProfile extends Profile {
  favorites_count: number;
}

export interface Favorite {
  favorite_user_id: string;
  nickname: string;
  avatar_url: string | null;
  active_listings_count: number;
  rating_avg: number;
  created_at: string;
}

// Common utility types
export type SortOption = 'recent' | 'rating' | 'popular';
export type ListingStatus = 'active' | 'sold' | 'removed';
export type SlotStatus = 'missing' | 'owned' | 'duplicate';
export type ReportReason =
  | 'spam'
  | 'inappropriate'
  | 'scam'
  | 'harassment'
  | 'fake'
  | 'other';
export type ReportStatus = 'pending' | 'reviewed' | 'resolved' | 'dismissed';

// API response types
export interface ApiError {
  message: string;
  code?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  hasMore: boolean;
  total?: number;
}

// Form types
export interface CreateListingForm {
  title: string;
  description: string;
  sticker_number: string;
  collection_name: string;
  image_url?: string;
  /** 400px WebP thumbnail URL, generated on upload alongside image_url */
  thumbnail_url?: string;
  copy_id?: number;
  slot_id?: number;
  // Panini-style fields
  page_number?: number;
  page_title?: string;
  slot_variant?: string;
  global_number?: number;
  // Pack fields
  is_group?: boolean;
  group_count?: number;
  template_id?: number;
  /** Structured pack items — inserted into listing_pack_items after creation */
  pack_items?: PackItem[];
  // Listing type
  listing_type?: 'intercambio' | 'venta' | 'ambos';
  price?: number;
  // Optional EU condition, card attributes & multi-photo payload
  condition?: ListingConditionCode | '' | null;
  card_attributes?: ListingCardAttributesInput | null;
  images?: Array<{
    image_url: string;
    thumbnail_url?: string | null;
    role?: 'front' | 'back' | 'detail' | 'slab_label';
    sort_order?: number;
  }>;
  /** Optional world category hint for UI defaults (not sent to RPC) */
  category?: TemplateCategory | null;
}

export interface PackItem {
  template_id: number;
  slot_number: number;
  slot_variant?: string | null;
  page_title?: string;
  label?: string | null;
}

export interface CreateTemplateForm {
  title: string;
  description: string;
  image_url?: string;
  is_public: boolean;
  item_schema?: ItemFieldDefinition[];
}

export interface ReportForm {
  reason: ReportReason;
  description: string;
}

export interface RatingForm {
  rating: number;
  comment: string;
}
