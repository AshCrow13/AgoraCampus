import { type HealthResponse, healthResponseSchema } from '@agora/shared';

const rawApiUrl = import.meta.env.VITE_API_URL?.trim();
export const API_BASE_URL = rawApiUrl ? rawApiUrl.replace(/\/$/, '') : '';

export async function fetchHealth(): Promise<HealthResponse> {
  const response = await fetch(`${API_BASE_URL}/api/v1/health`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
    },
  });

  const data: unknown = await response.json().catch(() => {
    throw new Error(`La API respondió con código HTTP ${response.status}`);
  });

  const parsed = healthResponseSchema.safeParse(data);
  if (!parsed.success) {
    throw new Error('La respuesta de /api/v1/health no coincide con el contrato esperado');
  }

  return parsed.data;
}
