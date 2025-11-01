// types/scraper.ts
import type { Json } from "@/types/database"; // or wherever you define Json

export interface ScraperRequest {
  id?: string;
  location: string;
  days: number;
  keywords: string[];
  sites?: string[];
  priority: "low" | "medium" | "high";
  debug?: boolean;
  max_results: number;
  user_id?: string;
  admin_user_id?: string;
  admin_email?: string;
  headless: boolean;
  skip_captcha: boolean;
}

export interface ScraperResponse {
  success: boolean;
  scraper_name: string;
  jobs_found: number;
  jobs_saved?: number;
  jobs_count?: number;
  duration_seconds?: number;
  status: "pending" | "running" | "completed" | "failed";
  message?: string;
  error?: string;
  log_id?: string;
  output?: string;
}

export type ScrapingLog = {
  id: string;
  scraper_type: string;
  status: string;
  admin_user_id: string;
  admin_email: string;
  location: string;
  keywords: string[];
  debug: boolean;
  priority: 'low' | 'medium' | 'high';
  max_results: number;
  headless: boolean;
  skip_captcha: boolean;
  started_at: string;
  jobs_found: number;
  completed_at?: string;
  error_message?: string;
  duration_seconds?: number;
  updated_at?: string;
};

export interface ScraperStats {
  totalSessions: number;
  totalJobsFound: number;
  averageDuration: number;
  successRate: number;
}

export type ScraperType = 
  | "indeed" 
  | "careerbuilder" 
  | "dice" 
  | "zip" 
  | "teksystems" 
  | "monster"
  | "monster-playwright"
  | "zip-playwright"
  | "snag-playwright";

export interface ScraperMetadata {
  id: ScraperType;
  name: string;
  description: string;
  endpoint: string;
  status: "active" | "inactive";
}

export type ScrapingLogInsert = Omit<
  ScrapingLog,
  "id" | "request_id" | "level" | "message" | "details" | "created_at"
> & {
  keywords_used?: Json;
};

