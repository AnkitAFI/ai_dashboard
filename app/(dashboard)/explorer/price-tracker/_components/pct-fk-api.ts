// app/(dashboard)/explorer/price-tracker/_components/pct-fk-api.ts
import axios from "axios";
import { API_BASE_URL } from "@/lib/config";
import { sanitizeApiError } from "@/lib/sanitize-error";

const PCT_FK_BASE = `${API_BASE_URL}/api/pct/flipkart`;

axios.defaults.withCredentials = true;

export interface FkTrackerItem {
  id: number;
  sheet_name: string;
  our_pid: string;
  our_product: {
    title: string;
    brand?: string | null;
    photo: string | null;
    url: string;
    price: number | null;
    mrp?: number | null;
    original_price?: string | null;
    currency: string;
    availability?: string | null;
    key_specs?: string[];
    star_rating: number | null;
    num_ratings: number | null;
    review_count?: number | null;
    last_fetched: string | null;
  };
  competitors_count: number;
  competitors: Array<{
    pid: string;
    title: string;
    brand?: string | null;
    photo: string | null;
    url: string;
    price: number | null;
    mrp?: number | null;
    original_price?: string | null;
    currency: string;
    availability?: string | null;
    key_specs?: string[];
    star_rating: number | null;
    num_ratings: number | null;
    review_count?: number | null;
    diff_pct: number | null;
    alert_active: boolean;
  }>;
  cheapest_competitor: {
    pid: string | null;
    price: number | null;
    diff_pct: number | null;
  };
  country: string;
  alert_enabled: boolean;
  alert_threshold: number;
  alert_emails: string[];
  alert_competitor_pids?: string[];
  created_at: string;
  updated_at: string;
}

const TECHNICAL_PATTERNS: RegExp[] = [
  /traceback/i, /\bsql\b/i, /postgres/i, /psycopg/i, /fastapi/i, /openpyxl/i,
  /rapidapi/i, /openwebninja/i, /httpx/i, /pydantic/i, /\bvalidation\b/i,
  /field required/i, /input should be/i, /\b(400|401|403|404|422|500|502|503)\b/,
  /internal server error/i, /\bexception\b/i, /syntaxerror/i, /operationalerror/i,
  /object at 0x/i, /typeerror/i, /valueerror/i, /keyerror/i, /indexerror/i,
  /\bdatabase\b/i, /\bquery\b/i, /\brelation\b/i, /foreign key/i, /primary key/i,
  /\bconstraint\b/i, /\bcolumn\b/i, /\btable\b/i, /\bschema\b/i, /\borm\b/i,
  /sqlalchemy/i, /alembic/i, /\baxios\b/i, /network error/i, /econnrefused/i,
  /\btimeout\b/i, /\bcors\b/i, /\bsocket\b/i, /\bhttps?\b/i, /\bjson\b/i,
  /\bpayload\b/i, /\bendpoint\b/i, /\broute\b/i, /\bbackend\b/i, /\bserver\b/i,
  /\bnull\b/i, /\bundefined\b/i, /\bnan\b/i, /\bworker\b/i, /\bcron\b/i,
  /\bdaemon\b/i, /\bsemaphore\b/i, /\bthread\b/i, /\bredis\b/i, /\bpid\b/i,
  /\bfsn\b/i, /\bslug\b/i, /\bregex\b/i, /\bapi\b/i, /not authenticated/i,
  /expired session/i, /user not found/i, /\bfloat\b/i, /\binteger\b/i
];

export function sanitizeUserText(raw: any, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const cleaned = sanitizeApiError(raw, fallback).trim();
  if (!cleaned || cleaned === fallback) return fallback;
  const hasTech = TECHNICAL_PATTERNS.some((re) => re.test(cleaned));
  if (hasTech || cleaned.length > 160) {
    return fallback;
  }
  return cleaned;
}

function sanitizeFkError(err: any, fallback: string): Error {
  const detail = err?.response?.data?.detail;
  return new Error(sanitizeUserText(detail, fallback));
}

export const pctFkApi = {
  getTrackers: async (): Promise<FkTrackerItem[]> => {
    try {
      const res = await axios.get<FkTrackerItem[]>(`${PCT_FK_BASE}/trackers`);
      return Array.isArray(res.data) ? res.data : [];
    } catch {
      return [];
    }
  },

  getTrackerDetail: async (trackerId: number): Promise<any> => {
    try {
      const res = await axios.get(`${PCT_FK_BASE}/trackers/${trackerId}`);
      return res.data;
    } catch (err: any) {
      throw sanitizeFkError(err, "Unable to load product details right now. Please try again.");
    }
  },

  uploadSheet: async (formData: FormData): Promise<any> => {
    try {
      const res = await axios.post(`${PCT_FK_BASE}/upload`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      return res.data;
    } catch (err: any) {
      throw sanitizeFkError(
        err,
        "Unable to process your spreadsheet. Please check that Column A has valid Flipkart product links and try again."
      );
    }
  },

  refreshTracker: async (trackerId: number): Promise<any> => {
    try {
      const res = await axios.post(`${PCT_FK_BASE}/trackers/${trackerId}/refresh`);
      return res.data;
    } catch (err: any) {
      throw sanitizeFkError(err, "Prices are updating right now. Please check back in a few moments.");
    }
  },

  deleteTracker: async (trackerId: number): Promise<any> => {
    try {
      const res = await axios.delete(`${PCT_FK_BASE}/trackers/${trackerId}`);
      return res.data;
    } catch (err: any) {
      throw sanitizeFkError(err, "Unable to remove this product right now. Please try again.");
    }
  },

  updateAlert: async (
    trackerId: number,
    payload: {
      alert_enabled?: boolean;
      alert_threshold?: number;
      alert_emails?: string[];
      alert_competitor_pids?: string[];
    }
  ): Promise<any> => {
    try {
      const res = await axios.patch(`${PCT_FK_BASE}/trackers/${trackerId}/alert`, payload);
      return res.data;
    } catch (err: any) {
      throw sanitizeFkError(err, "Unable to save alert preferences right now. Please try again.");
    }
  },

  getPriceHistory: async (code: string, country = "IN"): Promise<any> => {
    try {
      const res = await axios.get(`${PCT_FK_BASE}/history/${code}`, { params: { country } });
      return res.data || [];
    } catch {
      return [];
    }
  },
};
