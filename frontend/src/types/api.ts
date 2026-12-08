export type TicketStatus =
  | "PENDING"
  | "IN_PROGRESS"
  | "NEEDS_REVIEW"
  | "RESOLVED";

export type RepairPriority = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export type SeverityLevel = "Low" | "Medium" | "High" | "Critical";

export type RoadTier = "highway" | "main_road" | "residential";

export type SourceType = "CITIZEN" | "CCTV";

export type UserRole = "OFFICIAL" | "CITIZEN";

export interface AuthUser {
  id: number;
  full_name: string;
  email: string;
  role: UserRole | string;
  department?: string | null;
  is_active?: boolean;
  created_at?: string | null;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  full_name: string;
  email: string;
  password: string;
  department?: string | null;
  role?: string | null;
}

export interface OfficialCreateRequest {
  full_name: string;
  email: string;
  password: string;
  department?: string | null;
}

export interface TokenResponse {
  access_token: string;
  token_type?: string;
  user: AuthUser;
}

export interface TicketStatusUpdate {
  status: TicketStatus;
}

export interface DetectionItem {
  class_id: number;
  code: string;
  class_name: string;
  confidence: number;
  bbox: number[];
  bbox_area: number;
  relative_area: number;
  severity_score: number;
  severity_level: string;
  severity_hex?: string | null;
  severity_bgr?: number[] | null;
}

export interface TicketReportResponse {
  id: number;
  ticket_id: number;
  source_type: string;
  image_url: string;
  reporter_name?: string | null;
  created_at: string;
}

export interface DamageTicketResponse {
  id: number;
  ticket_code: string;
  primary_class_code: string;
  primary_class_name: string;
  severity_level: string;
  priority_score: number;
  latitude: number;
  longitude: number;
  road_tier: string;
  status: string;
  report_count: number;
  before_image_url: string;
  image_url: string;
  created_at: string;
  updated_at: string;
  detection_count: number;
  max_severity_score: number;
  priority: string;
  road_name?: string | null;
  after_image_url?: string | null;
  detections_json?: DetectionItem[];
  reports?: TicketReportResponse[];
  title?: string | null;
  description?: string | null;
  address?: string | null;
  image_path?: string | null;
  image_filename?: string | null;
  assigned_to?: string | null;
  repair_notes?: string | null;
  estimated_cost?: number | null;
  repaired_at?: string | null;
  reporter_name?: string | null;
  reporter_contact?: string | null;
  dominant_damage_type?: string | null;
  damage_types?: string[];
}

export interface TicketListResponse {
  items: DamageTicketResponse[];
  total: number;
  page: number;
  size: number;
  total_pages: number;
}

export interface ImageReportResultResponse {
  damage_detected: boolean;
  message: string;
  ticket?: DamageTicketResponse | null;
  detections: DetectionItem[];
  detection_count: number;
}

export interface TicketUpdate {
  title?: string | null;
  description?: string | null;
  status?: TicketStatus | null;
  priority?: RepairPriority | null;
  assigned_to?: string | null;
  repair_notes?: string | null;
  estimated_cost?: number | null;
  road_name?: string | null;
  address?: string | null;
}

export interface TicketPriorityUpdate {
  priority: RepairPriority;
  repair_notes?: string | null;
}

export interface TopCriticalTicketItem {
  id: number;
  ticket_code: string;
  primary_class_code: string;
  primary_class_name: string;
  severity_level: string;
  priority_score: number;
  latitude: number;
  longitude: number;
  road_name?: string | null;
  status: string;
}

export interface AnalyticsSummary {
  total_tickets: number;
  by_status?: Record<string, number>;
  by_class?: Record<string, number>;
  by_severity?: Record<string, number>;
  top_critical_tickets?: TopCriticalTicketItem[];
  open_tickets?: number;
  in_progress_tickets?: number;
  repaired_tickets?: number;
  critical_priority_tickets?: number;
  average_severity_score?: number;
  average_priority_score?: number;
  by_priority?: Record<string, number>;
  by_damage_type?: Record<string, number>;
  recent_tickets?: DamageTicketResponse[];
}

export interface ValidationError {
  loc: (string | number)[];
  msg: string;
  type: string;
  input?: unknown;
  ctx?: Record<string, unknown>;
}

export interface HTTPValidationError {
  detail?: ValidationError[];
}

export interface TicketListParams {
  status?: TicketStatus | null;
  severity_level?: SeverityLevel | null;
  class_code?: string | null;
  damage_type?: string | null;
  search?: string | null;
  sort_by?: "priority_score" | "created_at" | "updated_at";
  sort_order?: "asc" | "desc";
  page?: number;
  size?: number;
}

export interface NearbyBundleItem {
  ticket: DamageTicketResponse;
  distance_meters: number;
}

export interface NearbyBundleResponse {
  target_ticket: DamageTicketResponse;
  radius_meters: number;
  bundle_count: number;
  bundle_tickets: NearbyBundleItem[];
}

export interface ProofOfRepairVerificationResponse {
  ticket_id: number;
  ticket_code: string;
  resolved: boolean;
  status: string;
  message: string;
  after_image_url?: string | null;
  warning?: string | null;
  residual_critical_detections: DetectionItem[];
}

export interface VideoReportResultResponse {
  message: string;
  frames_total: number;
  frames_processed: number;
  unique_damages: number;
  duration_s?: number | null;
  duplication_ratio?: number | null;
  by_class: Record<string, number>;
  by_severity: Record<string, number>;
  tickets: DamageTicketResponse[];
}
