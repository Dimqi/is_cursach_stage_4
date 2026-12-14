import {useCallback, useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter, Link, NavLink, Navigate, Outlet, Route, Routes, useLocation, useNavigate} from 'react-router-dom';
import {ArrowUpRight, CircleUserRound, GitFork, LogIn, LogOut, Plus, Trophy, UsersRound} from 'lucide-react';
import {api, getToken, storeToken} from './api';
import {AuthPage, EmailAction} from './auth';
import {VkReturn} from './vk-return';
import {Catalog, Tournament, TournamentEditor} from './tournaments';
import {MatchPage} from './matches';
import {Profile} from './profile';
import {Notice} from './ui';
import './style.css';

function Layout({account, signOut}) {
  const links = [[ '/', Trophy, 'Турниры' ], [ '/organizer', GitFork, 'Организатор' ], [ '/teams', UsersRound, 'Команды' ]];
  return <div className="shell">
    <a className="skip" href="#content">Перейти к содержимому</a>
    <aside className="sidebar">
      <Link to="/" className="brand"><span className="brand-icon"><Trophy size={20}/></span>Match<span>Flow</span></Link>
      <nav className="main-nav" aria-label="Основное меню">
        {links.map(([to, Icon, title]) => <NavLink key={to} to={to} end={to === '/'}><Icon size={18}/><span>{title}</span></NavLink>)}
        <NavLink to="/profile"><CircleUserRound size={18}/><span>Профиль</span></NavLink>
      </nav>
      <div className="side-account">
        {account ? <><Link to="/profile" className="account-link"><Avatar account={account}/><span>{account.username}</span></Link><button className="icon-btn" onClick={signOut} aria-label="Выйти"><LogOut size={17}/></button></> :
          <Link className="account-link" to="/login"><LogIn size={19}/> Войти в аккаунт <ArrowUpRight size={15}/></Link>}
      </div>
    </aside>
    <div className="workspace">
      <header className="topbar"><Link to="/" className="mobile-brand"><Trophy size={18}/> MatchFlow</Link><span className="top-label">Турнирная платформа</span><div className="row"><Link className="button primary small" to="/organizer/new"><Plus size={16}/> Создать турнир</Link>{account && <button className="icon-btn mobile-logout" onClick={signOut} aria-label="Выйти"><LogOut size={17}/></button>}</div></header>
      <main id="content" className="content"><Outlet/></main>
    </div>
  </div>;
}

export function Avatar({account}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [account?.avatarUrl]);
  return <span className="avatar">{account?.avatarUrl && !failed ? <img src={account.avatarUrl} alt="" onError={() => setFailed(true)}/> : (account?.username?.[0] || '?').toUpperCase()}</span>;
}

function RequireAccount({account, loading, children}) {
  const location = useLocation();
  if (loading) return <Notice>Загружаем аккаунт…</Notice>;
  return account ? children : <Navigate to="/login" state={{from: location.pathname + location.search}} replace/>;
}

function App() {
  const [account, setAccount] = useState(null);
  const [loading, setLoading] = useState(Boolean(getToken()));
  const location = useLocation();
  const navigate = useNavigate();
  const fragment = new URLSearchParams(location.hash.slice(1));
  const verificationToken = fragment.get('verify-email');
  const reloadAccount = useCallback(async () => {
    const current = await api('/auth/me');
    setAccount(current);
    return current;
  }, []);
  const signOut = useCallback(() => {
    storeToken('');
    setAccount(null);
  }, []);

  useEffect(() => {
    if (!getToken()) return;
    let active = true;
    api('/auth/me').then(current => {
      if (active) setAccount(current);
    }, () => {
      if (active) signOut();
    }).finally(() => { if (active) setLoading(false); });
    return () => {active = false;};
  }, [signOut]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  async function signIn(login) {
    storeToken(login.accessToken);
    try {
      await reloadAccount();
    } catch (error) {
      signOut();
      throw error;
    }
  }

  const requireAccount = children => <RequireAccount account={account} loading={loading}>{children}</RequireAccount>;

  return <Routes>
    <Route element={<Layout account={account} signOut={() => {signOut(); navigate('/');}}/>}>
      <Route index element={verificationToken ? <EmailAction key={verificationToken} kind="verify" token={verificationToken}/> : <Catalog account={account}/>}/>
      <Route path="login" element={<AuthPage account={account} signIn={signIn}/>}/>
      <Route path="auth/vk/return" element={<VkReturn signIn={signIn} reloadAccount={reloadAccount}/>}/>
      <Route path="reset-password.html" element={<EmailAction kind="reset" token={fragment.get('token')}/>}/>
      <Route path="profile" element={requireAccount(<Profile account={account} reloadAccount={reloadAccount}/>)}/>
      <Route path="teams" element={requireAccount(<Profile account={account} reloadAccount={reloadAccount} teamsOnly/>)}/>
      <Route path="organizer" element={requireAccount(<Catalog key="mine" account={account} mine/>)}/>
      <Route path="organizer/new" element={requireAccount(<TournamentEditor/>)}/>
      <Route path="tournaments/:id" element={<Tournament key={location.pathname} account={account}/>}/>
      <Route path="tournaments/:id/edit" element={requireAccount(<TournamentEditor edit/>)}/>
      <Route path="tournaments/:id/matches/:matchId" element={<MatchPage key={location.pathname}/>}/>
      <Route path="*" element={<div className="panel stack"><h1>Страница не найдена</h1><Link to="/">К турнирам</Link></div>}/>
    </Route>
  </Routes>;
}

const localUrl = new URL(window.location.href);
if (import.meta.env.DEV && localUrl.hostname === '127.0.0.1' && localUrl.port === '5173') {
  localUrl.hostname = 'localhost';
  window.location.replace(localUrl.href);
} else {
  createRoot(document.getElementById('root')).render(<BrowserRouter><App/></BrowserRouter>);
}
