import {useEffect, useRef, useState} from 'react';
import {Link, useNavigate} from 'react-router-dom';
import {api} from './api';
import {Notice} from './ui';

export const localVkAttemptKey = 'matchflow.localVkAttempt';

export function VkReturn({signIn, reloadAccount}) {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [callback] = useState(() => ({
    payload: new URLSearchParams(window.location.hash.slice(1)),
    attempt: sessionStorage.getItem(localVkAttemptKey),
  }));
  const handlers = useRef({signIn, reloadAccount, navigate});
  handlers.current = {signIn, reloadAccount, navigate};
  const processing = useRef(false);

  useEffect(() => {
    if (processing.current) return;
    processing.current = true;
    sessionStorage.removeItem(localVkAttemptKey);
    window.history.replaceState(window.history.state, '', window.location.pathname);

    async function finish() {
      const {attempt, payload} = callback;
      const pending = attempt && JSON.parse(attempt);
      const state = payload.get('state');
      if (!pending || pending.expiresAt < Date.now() || state !== pending.state) {
        throw new Error('Попытка входа через VK ID устарела. Начните заново.');
      }
      const code = payload.get('code');
      const deviceId = payload.get('device_id');
      if (payload.has('error') || !code || !deviceId) throw new Error('Вход через VK ID не завершён.');
      const result = await api('/auth/vk/login', {
        method: 'POST', anonymous: !pending.link,
        body: {code, deviceId, state, codeVerifier: pending.codeVerifier},
      });
      const {signIn, reloadAccount, navigate} = handlers.current;
      if (result.status === 'SIGNED_IN') {
        await signIn(result.login);
        navigate(pending.returnTo, {replace: true});
      } else if (result.status === 'REGISTRATION_REQUIRED') {
        navigate('/login', {replace: true, state: {vkTicket: result.registrationTicket, from: pending.returnTo}});
      } else if (result.status === 'LINKED') {
        await reloadAccount();
        navigate('/profile', {replace: true});
      } else {
        throw new Error('Не удалось завершить вход через VK ID.');
      }
    }

    finish().catch(error => setError(error.message));
  }, [callback]);

  return <section className="panel auth-panel standalone">
    <h1>Вход через VK ID</h1>
    {error ? <><Notice error>{error}</Notice><Link to="/login" replace>Ко входу</Link></> : <Notice>Завершаем вход…</Notice>}
  </section>;
}
