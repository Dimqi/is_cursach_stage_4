import {useEffect, useState} from 'react';
import {Link} from 'react-router-dom';
import {Camera, Trophy, UsersRound} from 'lucide-react';
import {api, date, label, useResource} from './api';
import {ActionForm, Badge, Empty, Field, Notice, Pager, Resource, Tabs} from './ui';
import {VkButton} from './auth';

const avatarFileLimitMb = 5;
const avatarFileLimit = avatarFileLimitMb * 1024 * 1024;
const avatarSideLimit = 4096;

function AvatarUpload({reloadAccount}) {
  const [file, setFile] = useState(null);
  const [checked, setChecked] = useState(null);

  useEffect(() => {
    if (!file || file.size === 0 || file.size > avatarFileLimit) return;

    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      if (Math.max(image.naturalWidth, image.naturalHeight) > avatarSideLimit) {
        setChecked({file, error: 'Длина каждой стороны должна быть не больше 4096 пикселей.'});
      } else {
        setChecked({file, url});
      }
    };
    image.onerror = () => setChecked({file, error: 'Не удалось прочитать изображение. Выберите JPEG или PNG.'});
    image.src = url;

    return () => {
      image.onload = null;
      image.onerror = null;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  const preview = checked?.file === file ? checked : null;
  const sizeError = file?.size === 0
    ? 'Файл пуст.'
    : file?.size > avatarFileLimit ? `Размер изображения превышает ${avatarFileLimitMb} МБ.` : '';

  return <ActionForm submit="Загрузить аватар" submitDisabled={!preview?.url}
    success={!file ? 'Аватар обновлён.' : ''} run={async (_, formData, form) => {
      await api('/profile/avatar', {method: 'POST', body: formData});
      form.reset();
      setFile(null);
      setChecked(null);
      await reloadAccount();
    }}>
    <Field label={<span className="row"><Camera size={16}/> Выбрать изображение</span>}
      type="file" name="file" accept="image/jpeg,image/png,.jpg,.jpeg,.png" required
      aria-describedby="avatar-upload-limits" onChange={event => {
        setChecked(null);
        setFile(event.currentTarget.files[0] ?? null);
      }}/>
    <p id="avatar-upload-limits" className="muted">JPEG или PNG, до {avatarFileLimitMb} МБ. Стороны до 4096 пикселей.</p>
    <Notice error>{sizeError || preview?.error}</Notice>
    {preview?.url && <div className="row avatar-preview">
      <span className="avatar large"><img src={preview.url} alt="Предпросмотр нового аватара"/></span>
      <div><strong>Предпросмотр</strong><p className="muted">{file.name}</p></div>
    </div>}
  </ActionForm>;
}

export function ApplicationRow({item, children}) {
  return <div className="list-row">
    <div><strong>{item.teamName || item.participantName || 'Заявка №' + item.id}</strong><div className="muted"><Link to={'/tournaments/' + item.tournamentId}>{item.tournamentTitle || 'Турнир'}</Link> · {date(item.creationDate)}</div></div>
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
  const fullName = [account.name, account.surname].filter(Boolean).join(' ');

  return <div className="stack sections">
    {!teamsOnly && <>
      <div className="heading"><div><p className="eyebrow">Аккаунт</p><h1>Личный кабинет</h1></div></div>
      <section className="profile-grid">
        <Resource source={stats}>{profile => <div className="panel stack">
          <div className="row profile-summary"><span className="avatar large">{account.avatarUrl ? <img src={account.avatarUrl} alt="Аватар"/> : account.username[0].toUpperCase()}</span>
            <div><h2>{account.username}</h2>
              {fullName && <p>{fullName}</p>}
              <p className="muted">{account.email || 'Вход через VK ID'}</p></div></div>
          <div className="stat-grid"><div><Trophy size={18}/><strong>{profile.playedTournaments}</strong><span>Сыграно</span></div><div><UsersRound size={18}/><strong>{profile.organizedTournaments}</strong><span>Организовано</span></div></div>
          {account.vkLinked ? <span className="muted">VK ID привязан</span> : <VkButton link onResult={reloadAccount}/>}
        </div>}</Resource>
        <div className="panel stack"><h2>Настройки профиля</h2>
          <ActionForm key={account.username} submit="Сохранить профиль" success="Профиль сохранён." run={async body => {
            await api('/profile', {method: 'PUT', body: {...body, avatarUrl: account.avatarUrl}});
            await reloadAccount();
          }}>
            <Field label="Никнейм" name="username" defaultValue={account.username} required maxLength={255}/>
            <div className="form-grid">
              <Field label="Имя" name="name" autoComplete="given-name" defaultValue={account.name ?? ''} maxLength={255}/>
              <Field label="Фамилия" name="surname" autoComplete="family-name" defaultValue={account.surname ?? ''} maxLength={255}/>
            </div>
          </ActionForm>
          <AvatarUpload reloadAccount={reloadAccount}/>
        </div>
      </section>
      <Tabs value={tab} onChange={value => {setTab(value); setPage(0);}} tabs={[[ 'applications', 'Мои заявки' ], [ 'teams', 'Команды' ], [ 'matches', 'Матчи' ], [ 'results', 'Результаты' ]]}/>
    </>}
    {teamsOnly && <div className="heading"><div><p className="eyebrow">Составы</p><h1>Мои команды</h1></div></div>}
    {active === 'teams' && <details className="panel">
      <summary>Создать команду</summary>
      <ActionForm submit="Создать" success="Команда создана." run={async (body, _, form) => {
        const memberUsernames = body.memberUsernames.split(/\r?\n/).filter(username => username.trim());
        await api('/teams', {method: 'POST', body: {name: body.name, tag: body.tag || null, memberUsernames}});
        form.reset();
        source.refresh();
      }}>
        <Field label="Название" name="name" required maxLength={255}/><Field label="Тег" name="tag" minLength={2} maxLength={10}/>
        <Field label="Никнеймы участников, по одному на строку"><textarea name="memberUsernames" rows={3}/></Field>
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
