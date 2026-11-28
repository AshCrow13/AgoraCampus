import {
  type ActivityItem,
  type AssemblyCheckInResponse,
  type AssemblyDetail,
  type AssemblyQrToken,
  type AssemblySummary,
  type AuditLogItem,
  type AuthResponse,
  authResponseSchema,
  type AuthUser,
  type CareerSummary,
  type CreateActivityInput,
  type CreateAssemblyInput,
  type CreateCareerInput,
  type CreateElectionInput,
  type CreateFeedbackInput,
  type CreateMailBroadcastInput,
  type CreateOrganizationInput,
  type DemoAccountsResponse,
  demoAccountsResponseSchema,
  type DocumentCategory,
  type DocumentItem,
  type DocumentPresignedResponse,
  type ElectionDetail,
  type ElectionMinutesResponse,
  type ElectionSummary,
  type FeedbackItem,
  type FeedbackTrackResponse,
  type HealthResponse,
  healthResponseSchema,
  type OrganizationAnalytics,
  type LoginInput,
  type MailBroadcastItem,
  type MemberItem,
  type OrganizationDetail,
  type RegisterInput,
  type RespondFeedbackInput,
  type UpdateActivityInput,
  type UpdateCareerInput,
  type UpdateMembershipInput,
  type UpdateOrganizationInput,
  type VerifyReceiptResponse,
  type VoteReceiptResponse,
} from '@agora/shared';

const rawApiUrl = import.meta.env.VITE_API_URL?.trim();
export const API_BASE_URL = rawApiUrl ? rawApiUrl.replace(/\/$/, '') : '';

let accessTokenInMemory: string | null = null;
let pendingRefresh: Promise<AuthResponse | null> | null = null;

export function getAccessToken(): string | null {
  return accessTokenInMemory;
}

export function setAccessToken(token: string | null): void {
  accessTokenInMemory = token;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function parseErrorMessage(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as
    | { message?: string | string[] }
    | null;
  if (body?.message) {
    return Array.isArray(body.message) ? body.message.join(', ') : body.message;
  }
  return `Error HTTP ${response.status}`;
}

export async function refreshSession(): Promise<AuthResponse | null> {
  if (pendingRefresh) {
    return pendingRefresh;
  }

  pendingRefresh = (async () => {
    const response = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      setAccessToken(null);
      return null;
    }

    const raw: unknown = await response.json();
    const parsed = authResponseSchema.parse(raw);
    setAccessToken(parsed.accessToken);
    return parsed;
  })();

  try {
    return await pendingRefresh;
  } finally {
    pendingRefresh = null;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { skipAuthRefresh?: boolean } = {},
): Promise<T> {
  const { skipAuthRefresh = false, headers, ...rest } = options;

  const makeRequest = (token: string | null) =>
    fetch(`${API_BASE_URL}/api/v1${path}`, {
      ...rest,
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        ...(rest.body && !(rest.body instanceof FormData)
          ? { 'Content-Type': 'application/json' }
          : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
    });

  let response = await makeRequest(accessTokenInMemory);

  if (response.status === 401 && !skipAuthRefresh) {
    const refreshed = await refreshSession();
    if (refreshed) {
      response = await makeRequest(refreshed.accessToken);
    }
  }

  if (!response.ok) {
    throw new ApiError(response.status, await parseErrorMessage(response));
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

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

export async function fetchDemoAccounts(): Promise<DemoAccountsResponse> {
  const data = await apiFetch<unknown>('/auth/demo-accounts', { skipAuthRefresh: true });
  return demoAccountsResponseSchema.parse(data);
}

export async function loginRequest(input: LoginInput): Promise<AuthResponse> {
  const data = await apiFetch<unknown>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
    skipAuthRefresh: true,
  });
  const parsed = authResponseSchema.parse(data);
  setAccessToken(parsed.accessToken);
  return parsed;
}

export async function registerRequest(input: RegisterInput): Promise<AuthResponse> {
  const data = await apiFetch<unknown>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(input),
    skipAuthRefresh: true,
  });
  const parsed = authResponseSchema.parse(data);
  setAccessToken(parsed.accessToken);
  return parsed;
}

export async function logoutRequest(): Promise<void> {
  try {
    await apiFetch<{ success: true }>('/auth/logout', {
      method: 'POST',
      skipAuthRefresh: true,
    });
  } finally {
    setAccessToken(null);
  }
}

export async function fetchMe(): Promise<AuthUser> {
  return apiFetch<AuthUser>('/auth/me');
}

export async function fetchPublicOrganizations(): Promise<OrganizationDetail[]> {
  return apiFetch<OrganizationDetail[]>('/organizations/public', { skipAuthRefresh: true });
}

export async function fetchAllOrganizations(): Promise<OrganizationDetail[]> {
  return apiFetch<OrganizationDetail[]>('/organizations');
}

export async function createOrganization(
  input: CreateOrganizationInput,
): Promise<OrganizationDetail> {
  return apiFetch<OrganizationDetail>('/organizations', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function fetchOrganizationDetail(organizationId: string): Promise<OrganizationDetail> {
  return apiFetch<OrganizationDetail>(`/organizations/${organizationId}`);
}

export async function updateOrganization(
  organizationId: string,
  input: UpdateOrganizationInput,
): Promise<OrganizationDetail> {
  return apiFetch<OrganizationDetail>(`/organizations/${organizationId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function createCareer(
  organizationId: string,
  input: CreateCareerInput,
): Promise<CareerSummary> {
  return apiFetch<CareerSummary>(`/organizations/${organizationId}/careers`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateCareer(
  organizationId: string,
  careerId: string,
  input: UpdateCareerInput,
): Promise<CareerSummary> {
  return apiFetch<CareerSummary>(`/organizations/${organizationId}/careers/${careerId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function fetchMembers(organizationId: string): Promise<MemberItem[]> {
  return apiFetch<MemberItem[]>(`/organizations/${organizationId}/members`);
}

export async function updateMembership(
  organizationId: string,
  membershipId: string,
  input: UpdateMembershipInput,
): Promise<MemberItem> {
  return apiFetch<MemberItem>(`/organizations/${organizationId}/members/${membershipId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function fetchElections(organizationId: string): Promise<ElectionSummary[]> {
  return apiFetch<ElectionSummary[]>(`/organizations/${organizationId}/elections`);
}

export async function fetchElectionDetail(
  organizationId: string,
  electionId: string,
): Promise<ElectionDetail> {
  return apiFetch<ElectionDetail>(`/organizations/${organizationId}/elections/${electionId}`);
}

export async function createElection(
  organizationId: string,
  input: CreateElectionInput,
): Promise<ElectionDetail> {
  return apiFetch<ElectionDetail>(`/organizations/${organizationId}/elections`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function openElection(
  organizationId: string,
  electionId: string,
): Promise<ElectionDetail> {
  return apiFetch<ElectionDetail>(`/organizations/${organizationId}/elections/${electionId}/open`, {
    method: 'POST',
  });
}

export async function closeElection(
  organizationId: string,
  electionId: string,
): Promise<ElectionDetail> {
  return apiFetch<ElectionDetail>(
    `/organizations/${organizationId}/elections/${electionId}/close`,
    {
      method: 'POST',
    },
  );
}

export async function castVote(
  organizationId: string,
  electionId: string,
  optionId: string,
): Promise<VoteReceiptResponse> {
  return apiFetch<VoteReceiptResponse>(
    `/organizations/${organizationId}/elections/${electionId}/vote`,
    {
      method: 'POST',
      body: JSON.stringify({ optionId }),
    },
  );
}

export async function verifyElectionReceipt(
  organizationId: string,
  electionId: string,
  code: string,
): Promise<VerifyReceiptResponse> {
  const params = new URLSearchParams({ code });
  return apiFetch<VerifyReceiptResponse>(
    `/organizations/${organizationId}/elections/${electionId}/receipts/verify?${params.toString()}`,
  );
}

export async function fetchElectionMinutes(
  organizationId: string,
  electionId: string,
): Promise<ElectionMinutesResponse> {
  return apiFetch<ElectionMinutesResponse>(
    `/organizations/${organizationId}/elections/${electionId}/minutes`,
  );
}

export async function downloadElectionMinutesPdf(
  organizationId: string,
  electionId: string,
): Promise<{ blob: Blob; filename: string; sha256: string | null }> {
  const executeRequest = (token: string | null) =>
    fetch(
      `${API_BASE_URL}/api/v1/organizations/${organizationId}/elections/${electionId}/minutes/download`,
      {
        method: 'GET',
        credentials: 'include',
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      },
    );

  let response = await executeRequest(accessTokenInMemory);
  if (response.status === 401) {
    const refreshed = await refreshSession();
    if (refreshed) {
      response = await executeRequest(refreshed.accessToken);
    }
  }

  if (!response.ok) {
    throw new ApiError(response.status, await parseErrorMessage(response));
  }

  const blob = await response.blob();
  const sha256 = response.headers.get('X-Content-SHA256');
  return {
    blob,
    filename: `acta-${electionId}.pdf`,
    sha256,
  };
}

export async function fetchAssemblies(organizationId: string): Promise<AssemblySummary[]> {
  return apiFetch<AssemblySummary[]>(`/organizations/${organizationId}/assemblies`);
}

export async function fetchAssemblyDetail(
  organizationId: string,
  assemblyId: string,
): Promise<AssemblyDetail> {
  return apiFetch<AssemblyDetail>(`/organizations/${organizationId}/assemblies/${assemblyId}`);
}

export async function createAssembly(
  organizationId: string,
  input: CreateAssemblyInput,
): Promise<AssemblyDetail> {
  return apiFetch<AssemblyDetail>(`/organizations/${organizationId}/assemblies`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function openAssembly(
  organizationId: string,
  assemblyId: string,
): Promise<AssemblyDetail> {
  return apiFetch<AssemblyDetail>(`/organizations/${organizationId}/assemblies/${assemblyId}/open`, {
    method: 'POST',
  });
}

export async function closeAssembly(
  organizationId: string,
  assemblyId: string,
): Promise<AssemblyDetail> {
  return apiFetch<AssemblyDetail>(
    `/organizations/${organizationId}/assemblies/${assemblyId}/close`,
    {
      method: 'POST',
    },
  );
}

export async function fetchAssemblyQrToken(
  organizationId: string,
  assemblyId: string,
): Promise<AssemblyQrToken> {
  return apiFetch<AssemblyQrToken>(
    `/organizations/${organizationId}/assemblies/${assemblyId}/qr-token`,
  );
}

export async function checkInAssembly(
  organizationId: string,
  assemblyId: string,
  token: string,
): Promise<AssemblyCheckInResponse> {
  return apiFetch<AssemblyCheckInResponse>(
    `/organizations/${organizationId}/assemblies/${assemblyId}/check-in`,
    {
      method: 'POST',
      body: JSON.stringify({ token }),
    },
  );
}

export async function fetchActivities(organizationId: string): Promise<ActivityItem[]> {
  return apiFetch<ActivityItem[]>(`/organizations/${organizationId}/activities`);
}

export async function createActivity(
  organizationId: string,
  input: CreateActivityInput,
): Promise<ActivityItem> {
  return apiFetch<ActivityItem>(`/organizations/${organizationId}/activities`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateActivity(
  organizationId: string,
  activityId: string,
  input: UpdateActivityInput,
): Promise<ActivityItem> {
  return apiFetch<ActivityItem>(`/organizations/${organizationId}/activities/${activityId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function registerForActivity(
  organizationId: string,
  activityId: string,
): Promise<ActivityItem> {
  return apiFetch<ActivityItem>(
    `/organizations/${organizationId}/activities/${activityId}/register`,
    { method: 'POST' },
  );
}

export async function unregisterFromActivity(
  organizationId: string,
  activityId: string,
): Promise<ActivityItem> {
  return apiFetch<ActivityItem>(
    `/organizations/${organizationId}/activities/${activityId}/register`,
    { method: 'DELETE' },
  );
}

export async function fetchDocuments(
  organizationId: string,
  category?: DocumentCategory,
): Promise<DocumentItem[]> {
  const qs = category ? `?${new URLSearchParams({ category }).toString()}` : '';
  return apiFetch<DocumentItem[]>(`/organizations/${organizationId}/documents${qs}`);
}

export async function uploadDocument(
  organizationId: string,
  formData: FormData,
): Promise<DocumentItem> {
  return apiFetch<DocumentItem>(`/organizations/${organizationId}/documents`, {
    method: 'POST',
    body: formData,
  });
}

export async function fetchDocumentPresignedUrls(
  organizationId: string,
  documentId: string,
): Promise<DocumentPresignedResponse> {
  return apiFetch<DocumentPresignedResponse>(
    `/organizations/${organizationId}/documents/${documentId}/presigned-url`,
  );
}

export async function deleteDocument(
  organizationId: string,
  documentId: string,
): Promise<{ deleted: true }> {
  return apiFetch<{ deleted: true }>(`/organizations/${organizationId}/documents/${documentId}`, {
    method: 'DELETE',
  });
}

export async function submitFeedback(
  organizationId: string,
  input: CreateFeedbackInput,
): Promise<FeedbackItem> {
  return apiFetch<FeedbackItem>(`/organizations/${organizationId}/feedback`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function trackFeedback(
  organizationId: string,
  code: string,
): Promise<FeedbackTrackResponse> {
  const params = new URLSearchParams({ code });
  return apiFetch<FeedbackTrackResponse>(
    `/organizations/${organizationId}/feedback/track?${params.toString()}`,
  );
}

export async function fetchFeedbackInbox(organizationId: string): Promise<FeedbackItem[]> {
  return apiFetch<FeedbackItem[]>(`/organizations/${organizationId}/feedback`);
}

export async function respondFeedback(
  organizationId: string,
  feedbackId: string,
  input: RespondFeedbackInput,
): Promise<FeedbackItem> {
  return apiFetch<FeedbackItem>(
    `/organizations/${organizationId}/feedback/${feedbackId}/respond`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    },
  );
}

export async function fetchAuditLogs(organizationId: string): Promise<AuditLogItem[]> {
  return apiFetch<AuditLogItem[]>(`/organizations/${organizationId}/audit-logs`);
}

export async function fetchMailBroadcasts(organizationId: string): Promise<MailBroadcastItem[]> {
  return apiFetch<MailBroadcastItem[]>(`/organizations/${organizationId}/mail/broadcasts`);
}

export async function createMailBroadcast(
  organizationId: string,
  input: CreateMailBroadcastInput,
): Promise<MailBroadcastItem> {
  return apiFetch<MailBroadcastItem>(`/organizations/${organizationId}/mail/broadcasts`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function fetchOrganizationAnalytics(
  organizationId: string,
): Promise<OrganizationAnalytics> {
  return apiFetch<OrganizationAnalytics>(`/organizations/${organizationId}/analytics`);
}
