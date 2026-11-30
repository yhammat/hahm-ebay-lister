import { NextResponse } from "next/server";
import { ANALYSIS_MODEL, MODEL_OPTIONS, SORT_MODEL } from "@/lib/models";

export interface ModelOption {
  id: string;
  displayName: string;
  description: string;
  isDefault: boolean;
}

export function GET() {
  return NextResponse.json({
    sortModels: MODEL_OPTIONS.map((model) => ({
      ...model,
      isDefault: model.id === SORT_MODEL,
    })),
    analysisModels: MODEL_OPTIONS.map((model) => ({
      ...model,
      isDefault: model.id === ANALYSIS_MODEL,
    })),
  });
}
