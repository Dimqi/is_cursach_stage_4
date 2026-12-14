import {useCallback, useEffect, useState} from 'react';

const tokenKey = 'matchflow.accessToken';
export function getToken() {
  const token = sessionStorage.getItem(tokenKey);
  if (!token) return '';
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (payload.exp * 1000 > Date.now()) return token;
  } catch {
    sessionStorage.removeItem(tokenKey);
  }
  return '';
}

export function storeToken(token) {
  if (token) sessionStorage.setItem(tokenKey, token);
  else sessionStorage.removeItem(tokenKey);
}

export async function api(path, {method = 'GET', body, signal, anonymous = false} = {}) {
  const token = anonymous ? '' : getToken();
  const multipart = body instanceof FormData;
  const response = await fetch('/api' + path, {
    method, signal,
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
      ...(token ? {Authorization: 'Bearer ' + token} : {}),
      ...(body !== undefined && !multipart ? {'Content-Type': 'application/json'} : {}),
    },
    body: body === undefined || multipart ? body : JSON.stringify(body),
  });
  const result = response.headers.get('content-type')?.includes('json') ? await response.json() : null;
  if (!response.ok) {
    const fallback = {400: 'Проверьте введённые данные.', 401: 'Войдите в аккаунт или проверьте данные для входа.', 403: 'У вас нет доступа к этому действию.', 404: 'Данные не найдены.', 409: 'Действие недоступно в текущем состоянии.', 429: 'Слишком много попыток. Попробуйте позже.'};
    throw new Error(result?.detail || result?.message || fallback[response.status] || 'Сервер недоступен. Попробуйте позже.');
  }
  return result;
}

export function useResource(path) {
  const [state, setState] = useState({path: null, data: null, error: '', loading: Boolean(path)});
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    setState(previous => ({path, data: previous.path === path ? previous.data : null, error: '', loading: true}));
    api(path, {signal: controller.signal}).then(
      data => { if (!controller.signal.aborted) setState({path, data, error: '', loading: false}); },
      error => { if (!controller.signal.aborted) setState({path, data: null, error: error.message, loading: false}); },
    );
    return () => controller.abort();
  }, [path, revision]);
  return {...(state.path === path ? state : {data: null, error: '', loading: Boolean(path)}), refresh};
}

export const labels = {
  DRAFT: 'Черновик', REGISTRATION: 'Регистрация', ONGOING: 'Идёт', FINISHED: 'Завершён', CANCELLED: 'Отменён',
  PENDING: 'Ожидает', APPROVED: 'Одобрена', REJECTED: 'Отклонена', SCHEDULED: 'Запланирован', LIVE: 'В эфире',
  NOT_PLAYED: 'Не сыграна', INTERRUPTED: 'Прервана', SINGLE_ELIMINATION: 'Single Elimination',
  DOUBLE_ELIMINATION: 'Double Elimination', ROUND_ROBIN: 'Круговая система', SWISS: 'Швейцарская система',
  TEAM: 'Команды', SOLO: 'Соло', TECH_LOSS: 'Техническое поражение', CANCEL: 'Отмена и перенос',
  DISQUALIFICATION: 'Дисквалификация', WAITING: 'Ожидаем результат FACEIT', IMPORTED: 'Импортировано',
  NO_RESULT: 'FACEIT ещё не предоставил счёт', MULTI_GAME_MATCH: 'Укажите FACEIT ID отдельной игры',
};
export const label = value => labels[value] || value;
export const date = value => value ? new Intl.DateTimeFormat('ru', {dateStyle: 'medium', timeStyle: 'short'}).format(new Date(value)) : '—';
