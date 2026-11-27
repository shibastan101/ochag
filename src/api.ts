import type {
  Contribution,
  ContributionInput,
  InviteInfo,
  MeResponse,
  MetadataResult,
  Product,
  ProductInput,
  Trip,
  TripInput,
  TripItem,
  TripItemInput,
  WorkspaceData,
} from './types';

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const { headers, ...rest } = options;
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      credentials: 'same-origin',
      ...rest,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(headers || {}),
      },
    });
  } catch {
    throw new ApiError('Нет связи с сервером. Проверьте подключение.', 0);
  }

  let payload: unknown = null;
  const text = await response.text();
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const message =
      payload && typeof payload === 'object' && 'error' in payload
        ? String((payload as { error: unknown }).error)
        : 'Что-то пошло не так. Попробуйте ещё раз.';
    throw new ApiError(message, response.status);
  }
  return payload as T;
}

function json(body: unknown): RequestInit {
  return { method: 'POST', body: JSON.stringify(body) };
}

export const api = {
  me: () => request<MeResponse>('/auth/me'),
  login: (email: string, password: string) =>
    request<MeResponse>('/auth/login', json({ email, password })),
  register: (name: string, email: string, password: string) =>
    request<MeResponse>('/auth/register', json({ name, email, password })),
  demo: () => request<MeResponse>('/auth/demo', { method: 'POST' }),
  logout: () => request<{ ok: true }>('/auth/logout', { method: 'POST' }),

  createProject: (name: string, targetAmount: number) =>
    request<MeResponse & { projectId: string }>('/projects', json({ name, targetAmount })),
  getProject: (projectId: string) =>
    request<WorkspaceData>(`/projects/${encodeURIComponent(projectId)}`),
  updateProject: (projectId: string, body: { name?: string; targetAmount?: number }) =>
    request<WorkspaceData>(
      `/projects/${encodeURIComponent(projectId)}`,
      { method: 'PATCH', body: JSON.stringify(body) },
    ),
  rotateInvite: (projectId: string) =>
    request<{ inviteCode: string }>(`/projects/${encodeURIComponent(projectId)}/invite/rotate`, {
      method: 'POST',
    }),

  addContribution: (projectId: string, body: ContributionInput) =>
    request<Contribution>(`/projects/${encodeURIComponent(projectId)}/contributions`, json(body)),
  updateContribution: (id: string, body: Partial<ContributionInput>) =>
    request<Contribution>(`/contributions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteContribution: (id: string) =>
    request<{ ok: true }>(`/contributions/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  addProduct: (projectId: string, body: ProductInput) =>
    request<Product>(`/projects/${encodeURIComponent(projectId)}/products`, json(body)),
  updateProduct: (id: string, body: Partial<ProductInput>) =>
    request<Product>(`/products/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteProduct: (id: string) =>
    request<{ ok: true }>(`/products/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  addTrip: (projectId: string, body: TripInput) =>
    request<Trip>(`/projects/${encodeURIComponent(projectId)}/trips`, json(body)),
  updateTrip: (id: string, body: Partial<TripInput>) =>
    request<Trip>(`/trips/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteTrip: (id: string) =>
    request<{ ok: true; removedItems: number }>(`/trips/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  addTripItem: (tripId: string, body: TripItemInput) =>
    request<TripItem>(`/trips/${encodeURIComponent(tripId)}/items`, json(body)),
  updateTripItem: (id: string, body: Partial<TripItemInput>) =>
    request<TripItem>(`/trip-items/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteTripItem: (id: string) =>
    request<{ ok: true }>(`/trip-items/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getInvite: (code: string) => request<InviteInfo>(`/invites/${encodeURIComponent(code)}`),
  acceptInvite: (code: string) =>
    request<{ projectId: string; alreadyMember: boolean }>(
      `/invites/${encodeURIComponent(code)}/accept`,
      { method: 'POST' },
    ),

  metadata: (url: string) => request<MetadataResult>('/metadata', json({ url })),
};
