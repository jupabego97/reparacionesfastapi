declare global {
  interface Window {
    /** Inyectado en runtime por frontend/scripts/start-static.mjs (Railway). */
    __API_URL?: string;
  }
}

/** Elige la URL del backend: runtime (Railway) gana sobre el valor horneado por Vite. */
export function resolveApiBase(runtimeUrl?: string | null, bakedUrl?: string | null): string {
  return String(runtimeUrl || bakedUrl || '').trim().replace(/\/$/, '');
}

/** URL del backend. En producción (servicios separados) = VITE_API_URL. En dev con proxy = '' */
export const API_BASE = resolveApiBase(
  typeof window !== 'undefined' ? window.__API_URL : '',
  import.meta.env.VITE_API_URL,
);
export const AUTH_TOKEN_REFRESHED_EVENT = 'auth-token-refreshed';

export interface TarjetaBoardItem {
  revision?: string;
  id: number;
  nombre_propietario: string | null;
  problema: string | null;
  whatsapp: string | null;
  fecha_inicio: string | null;
  fecha_ingreso?: string | null;
  fecha_limite: string | null;
  columna: string;
  tiene_cargador: string | null;
  fecha_diagnosticada: string | null;
  fecha_para_entregar: string | null;
  fecha_entregada: string | null;
  notas_tecnicas?: string | null;
  notas_tecnicas_resumen?: string | null;
  imagen_url: string | null;
  cover_thumb_url?: string | null;
  media_count?: number;
  problema_resumen?: string | null;
  // Nuevos campos
  prioridad: string;
  posicion: number;
  asignado_a: number | null;
  asignado_nombre: string | null;
  costo_estimado?: number | null;
  costo_final?: number | null;
  notas_costo?: string | null;
  eliminado?: boolean;
  tags: Tag[];
  subtasks_total: number;
  subtasks_done: number;
  comments_count: number;
  dias_en_columna: number;
  // Blocked
  bloqueada?: boolean;
  motivo_bloqueo?: string | null;
  bloqueada_por?: number | null;
  fecha_bloqueo?: string | null;
}

export interface TarjetaDetail extends TarjetaBoardItem {
  fecha_inicio: string | null;
  fecha_diagnosticada: string | null;
  fecha_para_entregar: string | null;
  fecha_entregada: string | null;
  costo_final: number | null;
  notas_costo: string | null;
  has_media?: boolean;
  media_preview?: TarjetaMediaItem[];
}

export type Tarjeta = TarjetaBoardItem;

export interface TarjetaCreate {
  nombre_propietario?: string;
  problema?: string;
  whatsapp?: string;
  fecha_limite?: string;
  imagen_url?: string;
  tiene_cargador?: string;
  notas_tecnicas?: string;
  prioridad?: string;
  asignado_a?: number;
  costo_estimado?: number;
  tags?: number[];
}

export interface TarjetaUpdate {
  revision?: string;
  nombre_propietario?: string;
  problema?: string;
  whatsapp?: string;
  fecha_limite?: string;
  imagen_url?: string;
  tiene_cargador?: string;
  notas_tecnicas?: string;
  columna?: string;
  prioridad?: string;
  posicion?: number;
  asignado_a?: number | null;
  costo_estimado?: number | null;
  costo_final?: number | null;
  notas_costo?: string | null;
  tags?: number[];
}

export interface KanbanColumn {
  id: number;
  key: string;
  title: string;
  color: string;
  icon: string;
  position: number;
  wip_limit: number | null;
  is_done_column: boolean;
}

export interface Tag {
  id: number;
  name: string;
  color: string;
  icon: string | null;
}

export interface SubTask {
  id: number;
  tarjeta_id: number;
  title: string;
  completed: boolean;
  position: number;
  created_at: string | null;
  completed_at: string | null;
}

export interface CommentItem {
  id: number;
  tarjeta_id: number;
  user_id: number | null;
  author_name: string;
  content: string;
  created_at: string | null;
}

export interface UserInfo {
  id: number;
  username: string;
  email: string | null;
  full_name: string;
  role: string;
  is_active: boolean;
  avatar_color: string;
}

export interface NotificationItem {
  id: number;
  user_id: number | null;
  tarjeta_id: number | null;
  title: string;
  message: string;
  type: string;
  severity?: string;
  action_url?: string | null;
  read: boolean;
  read_at?: string | null;
  created_at: string | null;
}

export interface UserPreferences {
  saved_views: SavedView[];
  default_view: string | null;
  density: 'comfortable' | 'compact';
  theme: 'light' | 'dark';
  mobile_behavior: 'horizontal_swipe' | 'stacked';
}

export interface SavedView {
  id: string;
  name: string;
  filtros: {
    search: string;
    estado: string;
    prioridad: string;
    asignado_a: string;
    cargador: string;
    tag: string;
    orden_por: string;
    orden_dir: string;
  };
  groupBy: string;
  compactView: boolean;
  viewMode: 'kanban' | 'calendar';
}

export interface KanbanRules {
  wip_limits: Record<string, number>;
  sla_by_column: Record<string, number>;
  transition_requirements: Record<string, string[]>;
  allowed_transitions: Record<string, string[]>;
}

export interface TimelineEvent {
  event_type: 'status_changed' | 'comment_added' | 'field_updated';
  event_at: string | null;
  event_id: string;
  data: Record<string, unknown>;
}

export interface TarjetasBoardResponse {
  tarjetas: TarjetaBoardItem[];
  pagination: {
    page: number | null;
    per_page: number;
    total: number | null;
    pages: number | null;
    has_next: boolean;
    has_prev: boolean;
  };
  next_cursor?: string | null;
  bootstrap?: boolean;
  per_column?: number;
  column_totals?: Record<string, number>;
  mode?: string;
  view?: string;
}

export interface TarjetaMediaItem {
  id: number;
  tarjeta_id: number;
  storage_key: string | null;
  url: string;
  thumb_url: string | null;
  position: number;
  is_cover: boolean;
  mime_type: string | null;
  size_bytes: number | null;
  created_at: string | null;
  deleted_at: string | null;
}

export type MediaUploadItemStatus = 'queued' | 'uploading' | 'done' | 'failed';

export interface PendingMediaUpload {
  tempId: string;
  cardId: number;
  fileMeta: {
    name: string;
    type: string;
    lastModified: number;
  };
  dataUrlRef: string;
  attempts: number;
  nextRetryAt: number;
}

export interface ApiErrorShape {
  code: string;
  message: string;
  details?: unknown;
  request_id?: string;
}

export class ApiError extends Error {
  code: string;
  details?: unknown;
  status: number;
  requestId?: string;

  constructor(payload: ApiErrorShape, status: number) {
    super(payload.message || 'Request failed');
    this.name = 'ApiError';
    this.code = payload.code || 'error';
    this.details = payload.details;
    this.status = status;
    this.requestId = payload.request_id;
  }
}

// --- Helper para auth header ---
function authHeaders(): Record<string, string> {
  const token = localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function jsonHeaders(): Record<string, string> {
  return { 'Content-Type': 'application/json', ...authHeaders() };
}

export async function parseApiError(res: Response, rawText?: string): Promise<ApiError> {
  const raw = rawText ?? await res.text();
  try {
    const data = JSON.parse(raw) as Partial<ApiErrorShape>;
    return new ApiError(
      {
        code: data.code || 'error',
        message: data.message || `HTTP ${res.status}`,
        details: data.details,
        request_id: data.request_id,
      },
      res.status,
    );
  } catch {
    return new ApiError(
      {
        code: 'error',
        message: raw || `HTTP ${res.status}`,
      },
      res.status,
    );
  }
}

// Bandera para evitar múltiples refreshes simultáneos
let _refreshingToken: Promise<string | null> | null = null;

async function refreshTokenIfPossible(): Promise<string | null> {
  if (_refreshingToken) return _refreshingToken;
  const deviceToken = localStorage.getItem('device_token');
  if (!deviceToken) return null;
  _refreshingToken = fetch(`${API_BASE}/api/auth/device-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ device_token: deviceToken, device_name: navigator.userAgent.slice(0, 100) }),
  })
    .then(r => r.ok ? r.json() : null)
    .then((data: { access_token: string; device_token: string } | null) => {
      if (!data) { localStorage.removeItem('device_token'); return null; }
      localStorage.setItem('token', data.access_token);
      localStorage.setItem('device_token', data.device_token);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent<string>(AUTH_TOKEN_REFRESHED_EVENT, {
          detail: data.access_token,
        }));
      }
      return data.access_token;
    })
    .catch(() => null)
    .finally(() => { _refreshingToken = null; });
  return _refreshingToken;
}

async function ensureOk(res: Response): Promise<void> {
  if (res.ok) return;
  throw await parseApiError(res);
}

// fetchWithAuth: igual que fetch pero reintenta una vez si recibe 401,
// intentando refrescar el token con el device_token guardado.
async function fetchWithAuth(input: string, init: RequestInit): Promise<Response> {
  let res = await fetch(input, init);
  if (res.status !== 401) return res;

  const newToken = await refreshTokenIfPossible();
  if (!newToken) return res; // no hay device_token, devuelve el 401 original

  // Reintenta con el nuevo token
  const newInit: RequestInit = {
    ...init,
    headers: {
      ...(init.headers as Record<string, string>),
      Authorization: `Bearer ${newToken}`,
    },
  };
  res = await fetch(input, newInit);
  return res;
}

export const api = {
  // --- Auth ---
  async login(username: string, password: string): Promise<{ access_token: string; device_token: string; user: UserInfo }> {
    const deviceName = `${navigator.userAgent.slice(0, 100)}`;
    const res = await fetchWithAuth(`${API_BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Device-Name': deviceName },
      body: JSON.stringify({ username, password }),
    });
    await ensureOk(res);
    return res.json();
  },
  async deviceLogin(deviceToken: string): Promise<{ access_token: string; device_token: string; user: UserInfo }> {
    const deviceName = `${navigator.userAgent.slice(0, 100)}`;
    const res = await fetchWithAuth(`${API_BASE}/api/auth/device-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ device_token: deviceToken, device_name: deviceName }),
    });
    await ensureOk(res);
    return res.json();
  },
  async deviceLogout(deviceToken: string): Promise<void> {
    await fetchWithAuth(`${API_BASE}/api/auth/device-logout`, {
      method: 'DELETE',
      headers: { ...authHeaders(), 'X-Device-Token': deviceToken },
    });
  },
  async register(data: { username: string; password: string; full_name?: string; email?: string; role?: string; avatar_color?: string }): Promise<{ access_token: string; user: UserInfo }> {
    const res = await fetchWithAuth(`${API_BASE}/api/auth/register`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    await ensureOk(res);
    return res.json();
  },
  async getMe(): Promise<UserInfo> {
    const res = await fetchWithAuth(`${API_BASE}/api/auth/me`, { headers: authHeaders() });
    await ensureOk(res);
    return res.json();
  },
  async getUsers(): Promise<UserInfo[]> {
    const res = await fetchWithAuth(`${API_BASE}/api/auth/users`, { headers: authHeaders() });
    await ensureOk(res);
    return res.json();
  },

  // --- Tarjetas ---
  async getTarjetas(params?: { page?: number; per_page?: number; light?: number; search?: string; estado?: string; prioridad?: string; asignado_a?: number; cargador?: string; tag?: number }): Promise<Tarjeta[] | { tarjetas: Tarjeta[]; pagination: object }> {
    const search = new URLSearchParams();
    if (params?.page != null) search.set('page', String(params.page));
    if (params?.per_page != null) search.set('per_page', String(params.per_page));
    if (params?.light === 1) search.set('light', '1');
    if (params?.search) search.set('search', params.search);
    if (params?.estado) search.set('estado', params.estado);
    if (params?.prioridad) search.set('prioridad', params.prioridad);
    if (params?.asignado_a != null) search.set('asignado_a', String(params.asignado_a));
    if (params?.cargador) search.set('cargador', params.cargador);
    if (params?.tag != null) search.set('tag', String(params.tag));
    const res = await fetchWithAuth(`${API_BASE}/api/tarjetas${search.toString() ? '?' + search : ''}`, {
      headers: authHeaders(),
    });
    await ensureOk(res);
    return res.json();
  },
  async getMyPreferences(): Promise<UserPreferences> {
    const res = await fetchWithAuth(`${API_BASE}/api/users/me/preferences`, { headers: authHeaders() });
    await ensureOk(res);
    return res.json();
  },
  async updateMyPreferences(data: UserPreferences): Promise<UserPreferences> {
    const res = await fetchWithAuth(`${API_BASE}/api/users/me/preferences`, {
      method: 'PUT', headers: jsonHeaders(), body: JSON.stringify(data),
    });
    await ensureOk(res);
    return res.json();
  },
  async getTarjetasBoard(params?: {
    recientes?: boolean;
    vista?: string;
    page?: number;
    per_page?: number;
    per_column?: number;
    mode?: 'fast';
    cursor?: string;
    includeTotals?: boolean;
    includeImageThumb?: boolean;
    search?: string;
    estado?: string;
    prioridad?: string;
    asignado_a?: number;
    cargador?: string;
    tag?: number;
    orden_por?: string;
    orden_dir?: string;
  }): Promise<TarjetasBoardResponse> {
    const search = new URLSearchParams();
    search.set('view', 'board');
    if (params?.mode) search.set('mode', params.mode);
    if (params?.page != null) search.set('page', String(params.page));
    if (params?.cursor) search.set('cursor', params.cursor);
    if (params?.per_page != null) search.set('per_page', String(params.per_page));
    if (params?.vista) search.set('vista',params.vista);
    if (params?.recientes) search.set("recientes", "true");
    if (params?.per_column != null) search.set('per_column', String(params.per_column));
    const includeOpts: string[] = [];
    if (params?.includeImageThumb) includeOpts.push('image_thumb');
    if (params?.includeTotals) includeOpts.push('totals');
    if (includeOpts.length) search.set('include', includeOpts.join(','));
    if (params?.search) search.set('search', params.search);
    if (params?.estado) search.set('estado', params.estado);
    if (params?.prioridad) search.set('prioridad', params.prioridad);
    if (params?.asignado_a != null) search.set('asignado_a', String(params.asignado_a));
    if (params?.cargador) search.set('cargador', params.cargador);
    if (params?.tag != null) search.set('tag', String(params.tag));
    if (params?.orden_por) search.set('orden_por', params.orden_por);
    if (params?.orden_dir) search.set('orden_dir', params.orden_dir);
    const res = await fetchWithAuth(`${API_BASE}/api/tarjetas?${search}`, { headers: authHeaders() });
    await ensureOk(res);
    return res.json();
  },
  async getTarjetaById(id: number): Promise<TarjetaDetail> {
    const res = await fetchWithAuth(`${API_BASE}/api/tarjetas/${id}`, { headers: authHeaders() });
    await ensureOk(res);
    return res.json();
  },
  async getTarjetaMedia(id: number): Promise<TarjetaMediaItem[]> {
    const res = await fetchWithAuth(`${API_BASE}/api/tarjetas/${id}/media`, { headers: authHeaders() });
    await ensureOk(res);
    return res.json();
  },
  async uploadTarjetaMedia(id: number, files: File[]): Promise<TarjetaMediaItem[]> {
    const form = new FormData();
    files.forEach(file => form.append('files', file));
    const res = await fetchWithAuth(`${API_BASE}/api/tarjetas/${id}/media`, {
      method: 'POST',
      headers: authHeaders(),
      body: form,
    });
    await ensureOk(res);
    return res.json();
  },
  async reorderTarjetaMedia(id: number, items: { id: number; position: number }[]): Promise<void> {
    const res = await fetchWithAuth(`${API_BASE}/api/tarjetas/${id}/media/reorder`, {
      method: 'PUT', headers: jsonHeaders(), body: JSON.stringify({ items }),
    });
    await ensureOk(res);
  },
  async updateTarjetaMedia(id: number, mediaId: number, data: { is_cover?: boolean }): Promise<TarjetaMediaItem> {
    const res = await fetchWithAuth(`${API_BASE}/api/tarjetas/${id}/media/${mediaId}`, {
      method: 'PATCH', headers: jsonHeaders(), body: JSON.stringify(data),
    });
    await ensureOk(res);
    return res.json();
  },
  async deleteTarjetaMedia(id: number, mediaId: number): Promise<void> {
    const res = await fetchWithAuth(`${API_BASE}/api/tarjetas/${id}/media/${mediaId}`, {
      method: 'DELETE', headers: authHeaders(),
    });
    await ensureOk(res);
  },
  async createTarjeta(data: TarjetaCreate): Promise<Tarjeta> {
    const res = await fetchWithAuth(`${API_BASE}/api/tarjetas`, {
      method: 'POST', headers: jsonHeaders(), body: JSON.stringify(data),
    });
    await ensureOk(res);
    return res.json();
  },
  async updateTarjeta(id: number, data: TarjetaUpdate): Promise<Tarjeta> {
    const res = await fetchWithAuth(`${API_BASE}/api/tarjetas/${id}`, {
      method: 'PUT', headers: jsonHeaders(), body: JSON.stringify(data),
    });
    await ensureOk(res);
    return res.json();
  },
  async deleteTarjeta(id: number): Promise<void> {
    const res = await fetchWithAuth(`${API_BASE}/api/tarjetas/${id}`, { method: 'DELETE', headers: authHeaders() });
    await ensureOk(res);
  },
  async restoreTarjeta(id: number): Promise<Tarjeta> {
    const res = await fetchWithAuth(`${API_BASE}/api/tarjetas/${id}/restore`, { method: 'PUT', headers: authHeaders() });
    await ensureOk(res);
    return res.json();
  },
  async batchUpdatePositions(items: { id: number; columna: string; posicion: number }[]): Promise<void> {
    const res = await fetchWithAuth(`${API_BASE}/api/tarjetas/batch/positions`, {
      method: 'PUT', headers: jsonHeaders(), body: JSON.stringify({ items }),
    });
    await ensureOk(res);
  },
  async getHistorial(id: number): Promise<HistorialEntry[]> {
    const res = await fetchWithAuth(`${API_BASE}/api/tarjetas/${id}/historial`, { headers: authHeaders() });
    await ensureOk(res);
    return res.json();
  },
  async getTrash(): Promise<Tarjeta[]> {
    const res = await fetchWithAuth(`${API_BASE}/api/tarjetas/trash/list`, { headers: authHeaders() });
    await ensureOk(res);
    return res.json();
  },

  // --- Estadísticas ---
  async getEstadisticas(): Promise<object> {
    const res = await fetchWithAuth(`${API_BASE}/api/estadisticas`, { headers: authHeaders() });
    await ensureOk(res);
    return res.json();
  },
  async getDesempeno(params: DesempenoQuery = {}): Promise<DesempenoMetrics> {
    const query = new URLSearchParams();
    if (params.fecha) query.set('fecha', params.fecha);
    if (params.desde) query.set('desde', params.desde);
    if (params.hasta) query.set('hasta', params.hasta);
    if (params.tecnico_id) query.set('tecnico_id', String(params.tecnico_id));
    if (params.include_cierres) query.set('include_cierres', 'true');
    const suffix = query.toString();
    const res = await fetchWithAuth(`${API_BASE}/api/metricas/desempeno${suffix ? `?${suffix}` : ''}`, { headers: authHeaders() });
    await ensureOk(res);
    return res.json();
  },

  // --- Columnas ---
  async getColumnas(): Promise<KanbanColumn[]> {
    const res = await fetchWithAuth(`${API_BASE}/api/columnas`, { headers: authHeaders() });
    await ensureOk(res);
    return res.json();
  },
  async createColumna(data: Partial<KanbanColumn>): Promise<KanbanColumn> {
    const res = await fetchWithAuth(`${API_BASE}/api/columnas`, { method: 'POST', headers: jsonHeaders(), body: JSON.stringify(data) });
    await ensureOk(res);
    return res.json();
  },
  async updateColumna(id: number, data: Partial<KanbanColumn>): Promise<KanbanColumn> {
    const res = await fetchWithAuth(`${API_BASE}/api/columnas/${id}`, { method: 'PUT', headers: jsonHeaders(), body: JSON.stringify(data) });
    await ensureOk(res);
    return res.json();
  },
  async deleteColumna(id: number): Promise<void> {
    const res = await fetchWithAuth(`${API_BASE}/api/columnas/${id}`, { method: 'DELETE', headers: authHeaders() });
    await ensureOk(res);
  },
  async getKanbanRules(): Promise<KanbanRules> {
    const res = await fetchWithAuth(`${API_BASE}/api/kanban/rules`, { headers: authHeaders() });
    await ensureOk(res);
    return res.json();
  },
  async updateKanbanRules(data: KanbanRules): Promise<KanbanRules> {
    const res = await fetchWithAuth(`${API_BASE}/api/kanban/rules`, {
      method: 'PUT', headers: jsonHeaders(), body: JSON.stringify(data),
    });
    await ensureOk(res);
    return res.json();
  },

  // --- Tags ---
  async getTags(): Promise<Tag[]> {
    const res = await fetchWithAuth(`${API_BASE}/api/tags`, { headers: authHeaders() });
    await ensureOk(res);
    return res.json();
  },
  async createTag(data: { name: string; color?: string }): Promise<Tag> {
    const res = await fetchWithAuth(`${API_BASE}/api/tags`, { method: 'POST', headers: jsonHeaders(), body: JSON.stringify(data) });
    await ensureOk(res);
    return res.json();
  },
  async deleteTag(id: number): Promise<void> {
    const res = await fetchWithAuth(`${API_BASE}/api/tags/${id}`, { method: 'DELETE', headers: authHeaders() });
    await ensureOk(res);
  },
  async addTagToTarjeta(tarjetaId: number, tagId: number): Promise<void> {
    const res = await fetchWithAuth(`${API_BASE}/api/tarjetas/${tarjetaId}/tags/${tagId}`, { method: 'POST', headers: authHeaders() });
    await ensureOk(res);
  },
  async removeTagFromTarjeta(tarjetaId: number, tagId: number): Promise<void> {
    const res = await fetchWithAuth(`${API_BASE}/api/tarjetas/${tarjetaId}/tags/${tagId}`, { method: 'DELETE', headers: authHeaders() });
    await ensureOk(res);
  },

  // --- SubTasks ---
  async getSubTasks(tarjetaId: number): Promise<SubTask[]> {
    const res = await fetchWithAuth(`${API_BASE}/api/tarjetas/${tarjetaId}/subtasks`, { headers: authHeaders() });
    await ensureOk(res);
    return res.json();
  },
  async createSubTask(tarjetaId: number, title: string): Promise<SubTask> {
    const res = await fetchWithAuth(`${API_BASE}/api/tarjetas/${tarjetaId}/subtasks`, {
      method: 'POST', headers: jsonHeaders(), body: JSON.stringify({ title }),
    });
    await ensureOk(res);
    return res.json();
  },
  async updateSubTask(id: number, data: { completed?: boolean; title?: string }): Promise<SubTask> {
    const res = await fetchWithAuth(`${API_BASE}/api/subtasks/${id}`, {
      method: 'PUT', headers: jsonHeaders(), body: JSON.stringify(data),
    });
    await ensureOk(res);
    return res.json();
  },
  async deleteSubTask(id: number): Promise<void> {
    const res = await fetchWithAuth(`${API_BASE}/api/subtasks/${id}`, { method: 'DELETE', headers: authHeaders() });
    await ensureOk(res);
  },

  // --- Comments ---
  async getComments(tarjetaId: number): Promise<CommentItem[]> {
    const res = await fetchWithAuth(`${API_BASE}/api/tarjetas/${tarjetaId}/comments`, { headers: authHeaders() });
    await ensureOk(res);
    return res.json();
  },
  async createComment(tarjetaId: number, content: string): Promise<CommentItem> {
    const res = await fetchWithAuth(`${API_BASE}/api/tarjetas/${tarjetaId}/comments`, {
      method: 'POST', headers: jsonHeaders(), body: JSON.stringify({ content }),
    });
    await ensureOk(res);
    return res.json();
  },
  async deleteComment(id: number): Promise<void> {
    const res = await fetchWithAuth(`${API_BASE}/api/comments/${id}`, { method: 'DELETE', headers: authHeaders() });
    await ensureOk(res);
  },

  // --- Notificaciones ---
  async getNotificaciones(unreadOnly = false): Promise<{ notifications: NotificationItem[]; unread_count: number }> {
    const res = await fetchWithAuth(`${API_BASE}/api/notificaciones?unread_only=${unreadOnly}`, { headers: authHeaders() });
    await ensureOk(res);
    return res.json();
  },
  async markNotificationsRead(ids: number[]): Promise<void> {
    const res = await fetchWithAuth(`${API_BASE}/api/notificaciones/mark-read`, {
      method: 'PUT', headers: jsonHeaders(), body: JSON.stringify({ ids }),
    });
    await ensureOk(res);
  },
  async markAllNotificationsRead(): Promise<void> {
    const res = await fetchWithAuth(`${API_BASE}/api/notificaciones/mark-all-read`, { method: 'PUT', headers: authHeaders() });
    await ensureOk(res);
  },

  // --- Multimedia ---
  /** Timeout cliente para IA (backend usa ~25s). */
  async procesarImagen(
    imageData: string,
    options?: { signal?: AbortSignal; timeoutMs?: number },
  ): Promise<{ nombre: string; telefono: string; tiene_cargador: boolean; _partial?: boolean; error?: string }> {
    const timeoutMs = options?.timeoutMs ?? 15_000;
    const controller = new AbortController();
    const onAbort = () => controller.abort();
    if (options?.signal) {
      if (options.signal.aborted) controller.abort();
      else options.signal.addEventListener('abort', onAbort, { once: true });
    }
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchWithAuth(`${API_BASE}/api/procesar-imagen`, {
        method: 'POST',
        headers: jsonHeaders(),
        body: JSON.stringify({ image: imageData }),
        signal: controller.signal,
      });
      const raw = await res.text();
      let data: { nombre?: string; telefono?: string; tiene_cargador?: boolean; error?: string; _partial?: boolean };
      try {
        data = raw ? (JSON.parse(raw) as typeof data) : {};
      } catch {
        data = {};
      }
      if (!res.ok) {
        if (data && typeof data.nombre === 'string') {
          return {
            nombre: data.nombre,
            telefono: data.telefono ?? '',
            tiene_cargador: !!data.tiene_cargador,
            _partial: true,
            error: data.error,
          };
        }
        throw await parseApiError(res, raw);
      }
      return {
        nombre: data.nombre ?? 'Cliente',
        telefono: data.telefono ?? '',
        tiene_cargador: !!data.tiene_cargador,
        ...(data._partial ? { _partial: true, error: data.error } : {}),
      };
    } catch (err) {
      const isAbort =
        (typeof DOMException !== 'undefined' && err instanceof DOMException && err.name === 'AbortError') ||
        (err instanceof Error && err.name === 'AbortError');
      if (isAbort) {
        // Abort por el caller (cerrar/omitir): propagar. Abort por timeout local: degradar.
        if (options?.signal?.aborted) throw err;
        return {
          nombre: 'Cliente',
          telefono: '',
          tiene_cargador: false,
          _partial: true,
          error: 'La IA tardó demasiado. Completa los datos manualmente.',
        };
      }
      throw err;
    } finally {
      clearTimeout(timer);
      options?.signal?.removeEventListener('abort', onAbort);
    }
  },
  async transcribirAudio(formData: FormData, options?: { signal?: AbortSignal }): Promise<{ transcripcion: string }> {
    const res = await fetchWithAuth(`${API_BASE}/api/transcribir-audio`, {
      method: 'POST',
      body: formData,
      headers: authHeaders(),
      signal: options?.signal,
    });
    await ensureOk(res);
    return res.json();
  },
  async exportar(params: { formato: string; estado?: string; fecha_desde?: string; fecha_hasta?: string }): Promise<Blob> {
    const search = new URLSearchParams({ formato: params.formato })
    if (params.estado && params.estado !== 'todos') search.set('estado', params.estado)
    if (params.fecha_desde) search.set('fecha_desde', params.fecha_desde)
    if (params.fecha_hasta) search.set('fecha_hasta', params.fecha_hasta)
    const res = await fetchWithAuth(`${API_BASE}/api/exportar?${search}`, { headers: authHeaders() })
    await ensureOk(res)
    return res.blob()
  },

  // --- Blocked cards ---
  async blockTarjeta(id: number, reason: string, userId?: number): Promise<Tarjeta> {
    const res = await fetchWithAuth(`${API_BASE}/api/tarjetas/${id}/block`, {
      method: 'PATCH', headers: jsonHeaders(),
      body: JSON.stringify({ blocked: true, reason, user_id: userId }),
    });
    await ensureOk(res);
    return res.json();
  },
  async unblockTarjeta(id: number): Promise<Tarjeta> {
    const res = await fetchWithAuth(`${API_BASE}/api/tarjetas/${id}/block`, {
      method: 'PATCH', headers: jsonHeaders(),
      body: JSON.stringify({ blocked: false }),
    });
    await ensureOk(res);
    return res.json();
  },

  // --- Batch operations ---
  async batchOperation(ids: number[], action: string, value?: string | number, extra?: Record<string, unknown>): Promise<{ ok: boolean; updated: number; tarjetas: Tarjeta[] }> {
    const res = await fetchWithAuth(`${API_BASE}/api/tarjetas/batch`, {
      method: 'POST', headers: jsonHeaders(),
      body: JSON.stringify({ ids, action, value, ...extra }),
    });
    await ensureOk(res);
    return res.json();
  },

  // --- Kanban metrics ---
  async getKanbanMetrics(dias = 30): Promise<KanbanMetrics> {
    const res = await fetchWithAuth(`${API_BASE}/api/metricas/kanban?dias=${dias}`, { headers: authHeaders() });
    await ensureOk(res);
    return res.json();
  },
  async getDailyMetrics(): Promise<DailyMetrics> {
    const res = await fetchWithAuth(`${API_BASE}/api/metricas/diario`, { headers: authHeaders() });
    await ensureOk(res);
    return res.json();
  },

  // --- Activity feed ---
  async getActivityFeed(limit = 50, offset = 0, tarjetaId?: number): Promise<{ actividad: ActivityItem[]; total: number }> {
    let url = `${API_BASE}/api/actividad?limit=${limit}&offset=${offset}`;
    if (tarjetaId) url += `&tarjeta_id=${tarjetaId}`;
    const res = await fetchWithAuth(url, { headers: authHeaders() });
    await ensureOk(res);
    return res.json();
  },
  async getTarjetaTimeline(tarjetaId: number, cursor = 0, limit = 30): Promise<{ events: TimelineEvent[]; next_cursor: number | null; total: number }> {
    const res = await fetchWithAuth(`${API_BASE}/api/tarjetas/${tarjetaId}/timeline?cursor=${cursor}&limit=${limit}`, { headers: authHeaders() });
    await ensureOk(res);
    return res.json();
  },

  // --- Card templates ---
  async getTemplates(): Promise<CardTemplateItem[]> {
    const res = await fetchWithAuth(`${API_BASE}/api/plantillas`, { headers: authHeaders() });
    await ensureOk(res);
    return res.json();
  },
  async createTemplate(data: Omit<CardTemplateItem, 'id' | 'created_at'>): Promise<CardTemplateItem> {
    const res = await fetchWithAuth(`${API_BASE}/api/plantillas`, {
      method: 'POST', headers: jsonHeaders(), body: JSON.stringify(data),
    });
    await ensureOk(res);
    return res.json();
  },
  async deleteTemplate(id: number): Promise<void> {
    const res = await fetchWithAuth(`${API_BASE}/api/plantillas/${id}`, { method: 'DELETE', headers: authHeaders() });
    await ensureOk(res);
  },
};

// New interfaces
export interface DesempenoQuery {
  fecha?: string;
  desde?: string;
  hasta?: string;
  tecnico_id?: number;
  include_cierres?: boolean;
}

export interface DesempenoCierre {
  tarjeta_id: number;
  cliente: string | null;
  prioridad: string;
  hora: string;
}

export interface DesempenoTecnico {
  equipos_a_cargo: number;
  id: number | null;
  nombre: string;
  rol: string;
  avatar_color: string | null;
  diagnosticadas: number;
  reparadas: number;
  entregadas: number;
  retrabajo: number;
  bloqueos: number;
  desbloqueos: number;
  movimientos: number;
  comentarios: number;
  con_notas_tecnicas: number;
  sin_notas_tecnicas: number;
  carga_wip: number;
  valor_cobrado: number;
  por_prioridad: { alta: number; media: number; baja: number };
  tiempo_ciclo_mediana_horas: number | null;
  tiempo_ciclo_p90_horas: number | null;
  tiempo_diagnostico_mediana_horas: number | null;
  tasa_notas_tecnicas: number | null;
  muestra_pequena: boolean;
  cierres: DesempenoCierre[];
}

export interface DesempenoDia {
  fecha: string;
  diagnosticadas: number;
  reparadas: number;
  entregadas: number;
  retrabajo: number;
  bloqueos: number;
}

export interface DesempenoMetrics {
  equipos_reparados: number;
  sin_responsable_historico: number;
  equipos_entregados: number;
  zona: string;
  desde: string;
  hasta: string;
  dias: number;
  tecnico_id: number | null;
  resumen: {
    diagnosticadas: number;
    reparadas: number;
    entregadas: number;
    retrabajo: number;
    bloqueos: number;
    comentarios: number;
    tiempo_ciclo_mediana_horas: number | null;
    tasa_notas_tecnicas: number | null;
  };
  tecnicos: DesempenoTecnico[];
  por_dia: DesempenoDia[];
  generado_at: string;
  criterios: Record<string, string>;
}

export interface KanbanMetrics {
  cycle_time: { promedio_dias: number; total_completadas: number; detalle: { id: number; nombre: string; dias: number }[] };
  lead_time_por_etapa: Record<string, number>;
  throughput_semanal: { semana: string; completadas: number }[];
  cfd: Record<string, string | number>[];
  sla_violations: { tarjeta_id: number; nombre: string; columna: string; horas_en_columna: number; sla_horas: number }[];
  blocked_count: number;
}

export interface DailyMetrics {
  fecha: string;
  timezone: string;
  hoy: {
    ingresos: number;
    entregas: number;
    balance: number;
    bloqueadas: number;
    fuera_sla: number;
    cobrado: number;
    pendientes: number;
  };
  ayer: {
    ingresos: number;
    entregas: number;
    cobrado: number;
  };
  promedio_7d: {
    ingresos: number;
    entregas: number;
    cobrado: number;
  };
  wip_por_columna: Record<string, number>;
  por_tecnico_7d: Array<{
    id: number | null;
    nombre: string;
    entregadas: number;
    cobrado: number;
  }>;
  alertas: string[];
  generado_at: string;
}

export interface HistorialEntry {
  id: number;
  tarjeta_id: number;
  action: string;
  old_status: string | null;
  new_status: string;
  changed_at: string | null;
  changed_by: number | null;
  changed_by_name: string | null;
  client_ip: string | null;
  details: string | null;
}

export interface ActivityItem {
  id: number;
  tarjeta_id: number;
  action: string;
  old_status: string | null;
  new_status: string;
  changed_at: string;
  changed_by: number | null;
  changed_by_name: string | null;
  client_ip: string | null;
  details: string | null;
  nombre_propietario: string;
}

export interface CardTemplateItem {
  id: number;
  name: string;
  problem_template: string | null;
  default_priority: string;
  default_notes: string | null;
  estimated_hours: number | null;
  created_at: string;
}


export async function workshop<T>(path: string, payload?: unknown): Promise<T> {
  const res = await fetchWithAuth(API_BASE + '/api/v2/' + path, {
    method: payload === undefined ? 'GET' : 'POST', headers: jsonHeaders(),
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });
  await ensureOk(res);
  return res.json();
}
