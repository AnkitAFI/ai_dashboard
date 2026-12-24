import { useEffect, useState } from "react";
import { API_BASE_URL } from "@/lib/config";

interface Filters {
  table?: string;
  category?: string;
  priceRange?: [number, number];
  rating?: number;
  dateRange?: string;
  showTrendingOnly?: boolean;
  sortBy?: string;
  topN?: number;
}

export function useAISummary(
  question: string,
  source: string,
  data: any[],  // ✅ The ACTUAL chart data
  triggerKey: number,
  filters?: Filters
) {
  const [summary, setSummary] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    console.log("🔍 useAISummary called:", {
      question,
      source,
      actualDataCount: data?.length,
      filters
    });

    if (!data || data.length === 0) {
      setSummary("");
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const fetchSummary = async () => {
      setLoading(true);

      try {
        // ✅ CRITICAL: Send the ACTUAL chart data
        const payload = {
          question: question,
          source: source,
          chartData: data,  // ✅ Send exact data from charts
          filters: filters || {}
        };

        console.log("📤 Sending chart data to AI:", {
          dataCount: data.length,
          sampleItem: data[0]
        });

        const res = await fetch(`${API_BASE_URL}/ai/analyze-chart`, {
          method: "POST",
          signal: controller.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          throw new Error(`API returned ${res.status}`);
        }

        const json = await res.json();
        if (controller.signal.aborted) return;

        if (json.answer) {
          setSummary(json.answer);
        } else {
          setSummary("No insights available.");
        }
      } catch (err: any) {
        if (controller.signal.aborted) return;
        console.error("❌ AI summary error:", err);
        setSummary("Unable to generate summary.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    // Small delay to batch requests
    const timer = setTimeout(fetchSummary, 100);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    question,
    source,
    JSON.stringify(data),  // ✅ Re-run when data changes
    triggerKey
  ]);

  return { summary, loading };
}