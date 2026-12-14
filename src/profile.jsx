import {useState} from 'react';
import {Link} from 'react-router-dom';
import {Camera, Trophy, UsersRound} from 'lucide-react';
import {api, date, label, useResource} from './api';
import {ActionForm, Badge, Empty, Field, Pager, Resource, Tabs} from './ui';
import {VkButton} from './auth';

export function ApplicationRow({item, children}) {
  return <div className="list-row">
    <div><strong>{item.teamName || item.participantName || 'Заявка №' + item.id}</strong><div className="muted"><Link to={'/tournaments/' + item.tournamentId}>Турнир №{item.tournamentId}</Link> · {date(item.creationDate)}</div></div>
    <Badge value={item.status}>{label(item.status)}</Badge>
    {children}
  </div>;
}

export function Profile({account, reloadAccount, teamsOnly = false}) {
  const [tab, setTab] = useState('applications');
  const stats = useResource(teamsOnly ? null : '/profile');
  const [page, setPage] = useState(0);
  const source = useResource(teamsOnly ? '/profile/teams' : '/profile/' + tab + (tab === 'teams' ? '' : '?page=' + page));
  const active = teamsOnly ? 'teams' : tab;

  return <div className="stack sections">
    {!teamsOnly && <>
      <div className="heading"><div><p className="eyebrow">Аккаунт</p><h1>Личный кабинет</h1></div></div>
      <section className="profile-grid">
        <Resource source={stats}>{profile => <div className="panel stack">
          <div className="row profile-summary"><span className="avatar large">{account.avatarUrl ? <img src={account.avatarUrl} alt="Аватар"/> : account.username[0].toUpperCase()}</span>
            <div><h2>{account.username}</h2><p className="muted">{account.email || 'Вход через VK ID'}</p></div></div>
          <div className="stat-grid"><div><Trophy size={18}/><strong>{profile.playedTournaments}</strong><span>Сыграно</span></div><div><UsersRound size={18}/><strong>{profile.organizedTournaments}</strong><span>Организовано</span></div></div>
          {account.vkLinked ? <span className="muted">VK ID привязан</span> : <VkButton link onResult={reloadAccount}/>}
        </div>}</Resource>
        <div className="panel stack"><h2>Настройки профиля</h2>
          <ActionForm key={account.username} submit="Сохранить никнейм" run={async body => {
            await api('/profile', {method: 'PUT', body: {...body, avatarUrl: account.avatarUrl}});
            await reloadAccount();
          }}>
            <Field label="Никнейм" name="username" defaultValue={account.username} required maxLength={255}/>
          </ActionForm>
          <ActionForm submit="Загрузить аватар" success="Аватар обновлён." run={async (_, formData, form) => {
            await api('/profile/avatar', {method: 'POST', body: formData});
            form.reset();
            await reloadAccount();
          }}>
            <Field label={<span className="row"><Camera size={16}/> Выбрать изображение</span>} type="file" name="file" accept="image/jpeg,image/png" required/>
          </ActionForm>
        </div>
      </section>
      <Tabs value={tab} onChange={value => {setTab(value); setPage(0);}} tabs={[[ 'applications', 'Мои заявки' ], [ 'teams', 'Команды' ], [ 'matches', 'Матчи' ], [ 'results', 'Результаты' ]]}/>
    </>}
    {teamsOnly && <div className="heading"><div><p className="eyebrow">Составы</p><h1>Мои команды</h1></div></div>}
    {active === 'teams' && <details className="panel">
      <summary>Создать команду</summary>
      <ActionForm submit="Создать" success="Команда создана." run={async (body, _, form) => {
        const membersId = body.membersId.split(/[\s,]+/).filter(Boolean).map(Number);
        await api('/teams', {method: 'POST', body: {name: body.name, tag: body.tag || null, membersId}});
        form.reset();
        source.refresh();
      }}>
        <Field label="Название" name="name" required maxLength={255}/><Field label="Тег" name="tag" minLength={2} maxLength={10}/>
        <Field label="ID участников через запятую" name="membersId" pattern="[0-9, ]*"/>
      </ActionForm>
    </details>}
    <Resource source={source}>{data => {
      const rows = Array.isArray(data) ? data : data.content;
      return <><div className="panel list">{rows.length === 0 ? <Empty>Здесь пока пусто.</Empty> : rows.map(item => {
        if (active === 'applications') return <ApplicationRow key={item.id} item={item}/>;
        if (active === 'teams') return <div className="list-row" key={item.id}><strong>{item.tag ? '[' + item.tag + '] ' : ''}{item.name}</strong><span className="muted">{item.captainId === account.id ? 'Капитан' : 'Участник'}</span><span className="muted">№{item.id}</span></div>;
        if (active === 'matches') return <div className="list-row" key={item.matchId}><Link to={'/tournaments/' + item.tournamentId + '/matches/' + item.matchId}><strong>{item.first?.name || '—'} — {item.second?.name || '—'}</strong><div className="muted">{item.tournamentTitle}</div></Link><strong>{item.score1 ?? '—'} : {item.score2 ?? '—'}</strong></div>;
        return <div className="list-row" key={item.tournamentId + '-' + item.result.applicationId}><Link to={'/tournaments/' + item.tournamentId}><strong>{item.tournamentTitle}</strong></Link><Badge>{item.result.place} место</Badge></div>;
      })}</div>{!Array.isArray(data) && <Pager data={data} onPage={setPage}/>}</>;
    }}</Resource>
  </div>;
}
