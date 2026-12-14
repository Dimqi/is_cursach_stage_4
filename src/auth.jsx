import {useEffect, useRef, useState} from 'react';
import {Link, Navigate, useLocation, useNavigate} from 'react-router-dom';
import {Fingerprint, Mail, ShieldCheck} from 'lucide-react';
import {api, useResource} from './api';
import {ActionForm, Field, Notice, Password, Tabs} from './ui';
import {localVkAttemptKey} from './vk-return';

function randomKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return toBase64(bytes);
}

function toBase64(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function VkButton({link = false, onResult}) {
  const location = useLocation();
  const {data: config} = useResource('/auth/vk/config');
  const container = useRef(null);
  const sameOrigin = config?.configured && new URL(config.redirectUri).origin === window.location.origin;
  const localRelay = config?.configured &&
    window.location.origin === 'http://localhost:5173' &&
    new URL(config.redirectUri).href === 'http://localhost/';
  const returnTo = link ? '/profile' : location.state?.from || '/';
  const [status, setStatus] = useState({error: '', busy: false, ready: false});
  const resultHandler = useRef(onResult);
  resultHandler.current = onResult;
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if ((!sameOrigin && !localRelay) || attempt === 0) return;
    let active = true;
    let widget;
    let handled = false;
    const node = container.current;

    async function prepare() {
      setStatus({busy: true, ready: false, error: ''});
      try {
        const codeVerifier = randomKey();
        const state = randomKey();
        const challenge = toBase64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(codeVerifier))));
        await api('/auth/vk/attempts', {method: 'POST', body: {state, codeChallenge: challenge, link}, anonymous: !link});
        if (!active) return;
        if (localRelay) {
          sessionStorage.setItem(localVkAttemptKey, JSON.stringify({
            state, codeVerifier, link, returnTo, expiresAt: Date.now() + 10 * 60 * 1000,
          }));
          const authorize = new URL('https://id.vk.ru/authorize');
          authorize.search = new URLSearchParams({
            response_type: 'code',
            client_id: config.clientId,
            redirect_uri: config.redirectUri,
            state,
            code_challenge: challenge,
            code_challenge_method: 'S256',
          });
          window.location.assign(authorize.href);
          return;
        }
        const sdk = await import('@vkid/sdk');
        if (!active) return;
        sdk.Config.init({
          app: config.clientId, redirectUrl: config.redirectUri, state, codeVerifier,
          mode: sdk.ConfigAuthMode.InNewTab,
          responseMode: sdk.ConfigResponseMode.Callback,
          scope: '',
        });
        widget = new sdk.OneTap();
        widget.on(sdk.WidgetEvents.ERROR, error => {
            if (!active || handled) return;
            const message = error?.text === 'timeout'
              ? 'Виджет VK ID не загрузился. Повторите попытку, чтобы открыть вход в отдельной вкладке.'
              : error?.text || error?.message || 'Вход через VK ID не завершён.';
            setStatus({busy: false, ready: false, error: message});
          })
          .on(sdk.OneTapInternalEvents.LOGIN_SUCCESS, async payload => {
            if (handled || !active) return;
            handled = true;
            setStatus({busy: true, ready: false, error: ''});
            try {
              if (payload.state !== state) throw new Error('Попытка входа устарела. Начните заново.');
              const result = await api('/auth/vk/login', {
                method: 'POST', anonymous: !link,
                body: {code: payload.code, deviceId: payload.device_id, state, codeVerifier},
              });
              if (active) await resultHandler.current(result);
            } catch (error) {
              if (active) setStatus({busy: false, ready: false, error: error.message});
            }
          });
        setStatus({busy: false, ready: true, error: ''});
        widget.render({
          container: node,
          scheme: 'dark',
          showAlternativeLogin: true,
          fastAuthEnabled: window.location.protocol === 'https:' && attempt === 1,
        });
      } catch (error) {
        if (active) setStatus({busy: false, ready: false, error: error.message});
      }
    }

    prepare();
    return () => {
      active = false;
      widget?.close?.();
      node?.replaceChildren();
    };
  }, [attempt, config, link, localRelay, returnTo, sameOrigin]);

  if (!config?.configured) return null;
  if (!sameOrigin && !localRelay) {
    return <Notice error>Для входа через VK ID требуется адрес возврата, настроенный для этого сайта.</Notice>;
  }
  return <div className="stack vk">
    <div ref={container} hidden={!status.ready}/>
    {!status.ready && <button className="secondary" disabled={status.busy} onClick={() => setAttempt(value => value + 1)}>
      {status.busy ? 'Соединяемся с VK ID…' : status.error ? 'Повторить вход через VK ID' : link ? 'Привязать VK ID' : 'Войти через VK ID'}
    </button>}
    <Notice error>{status.error}</Notice>
  </div>;
}

export function AuthPage({account, signIn}) {
  const location = useLocation();
  const [mode, setMode] = useState('login');
  const [ticket, setTicket] = useState(() => location.state?.vkTicket || '');
  const [linked, setLinked] = useState(false);
  const navigate = useNavigate();
  const target = location.state?.from || '/';
  if (account && !linked) return <Navigate to={target} replace/>;

  const enter = async result => { await signIn(result); navigate(target, {replace: true}); };
  async function handleVk(result) {
    if (result.status === 'SIGNED_IN') return enter(result.login);
    if (result.status === 'REGISTRATION_REQUIRED') setTicket(result.registrationTicket);
  }

  return <section className="auth-layout">
    <div className="auth-aside"><div className="emblem"><Fingerprint size={28}/></div><h1>Ваш аккаунт<br/>MatchFlow</h1><p>Подавайте заявки, собирайте команды и следите за своими результатами.</p></div>
    <div className="panel auth-panel">
      {ticket ? <>
        <h2>Первый вход через VK ID</h2>
        <Tabs tabs={[[false, 'Создать аккаунт'], [true, 'У меня уже есть аккаунт']]} value={linked} onChange={setLinked}/>
        <ActionForm key={String(linked)} submit={linked ? 'Войти и привязать VK' : 'Создать аккаунт'} run={async body => {
          if (!linked) return enter(await api('/auth/vk/register', {method: 'POST', body: {...body, registrationTicket: ticket}}));
          const login = await api('/auth/login', {method: 'POST', body});
          await signIn(login);
          await api('/auth/vk/link', {method: 'POST', body: {registrationTicket: ticket}});
          navigate(target, {replace: true});
        }}>
          {linked ? <><Field label="Email" type="email" name="email" required/><Password/></> : <Field label="Никнейм" name="username" required maxLength={255}/>}
        </ActionForm>
        <button className="text-button" onClick={() => {setTicket(''); setLinked(false); navigate('/login', {replace: true, state: {from: target}});}}>Отмена</button>
      </> : <>
        <Tabs tabs={[[ 'login', 'Вход' ], [ 'register', 'Регистрация' ]]} value={mode} onChange={setMode}/>
        <h2>{{login: 'Войти в аккаунт', register: 'Создать аккаунт', reset: 'Восстановить пароль', resend: 'Подтверждение почты'}[mode]}</h2>
        <ActionForm key={mode} submit={{login: 'Войти', register: 'Зарегистрироваться', reset: 'Отправить ссылку', resend: 'Отправить повторно'}[mode]}
          success={{register: 'Проверьте почту и подтвердите регистрацию.', reset: 'Если аккаунт существует, письмо со ссылкой отправлено.', resend: 'Если подтверждение требуется, письмо отправлено.'}[mode]}
          run={async ({passwordConfirmation, ...body}) => {
            if (mode === 'register' && passwordConfirmation !== body.password) {
              throw new Error('Пароли не совпадают.');
            }
            const route = {login: '/login', register: '/register', reset: '/password-reset/request', resend: '/resend-verification'}[mode];
            const result = await api('/auth' + route, {method: 'POST', body, anonymous: true});
            if (mode === 'login') await enter(result);
          }}>
          {mode === 'register' && <Field label="Никнейм" name="username" autoComplete="nickname" maxLength={255} required/>}
          <Field label="Email" name="email" type="email" autoComplete="email" maxLength={255} required/>
          {(mode === 'login' || mode === 'register') && <Password autoComplete={mode === 'login' ? 'current-password' : 'new-password'}/>}
          {mode === 'register' && <Password label="Повторите пароль" autoComplete="new-password" confirmation/>}
        </ActionForm>
        <div className="row wrap">
          <button className="text-button" onClick={() => setMode(mode === 'reset' ? 'login' : 'reset')}>
            {mode === 'reset' ? 'Ко входу' : mode === 'resend' ? 'К восстановлению пароля' : 'Забыли пароль?'}
          </button>
          {mode === 'reset' && <button className="text-button" onClick={() => setMode('resend')}>Повторить письмо</button>}
        </div>
        {mode === 'login' && <VkButton onResult={handleVk}/>}
      </>}
    </div>
  </section>;
}

export function EmailAction({kind, token}) {
  const [done, setDone] = useState(false);
  const verify = kind === 'verify';
  return <section className="panel auth-panel standalone">
    <div className="emblem">{verify ? <Mail/> : <ShieldCheck/>}</div>
    <h1>{verify ? 'Подтверждение почты' : 'Новый пароль'}</h1>
    {!token ? <Notice error>Ссылка неполная. Запросите новое письмо.</Notice> : done ? <Notice>{verify ? 'Почта подтверждена.' : 'Пароль сохранён.'}</Notice> :
      <ActionForm submit={verify ? 'Подтвердить почту' : 'Сохранить пароль'} run={async body => {
        await api(verify ? '/auth/verify-email' : '/auth/password-reset/confirm', {method: 'POST', body: {...body, token}, anonymous: true});
        setDone(true);
      }}>
        {!verify && <Password label="Новый пароль" autoComplete="new-password"/>}
      </ActionForm>}
    <Link className="button secondary" to="/login" replace>Перейти ко входу</Link>
  </section>;
}
