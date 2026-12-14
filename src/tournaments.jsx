import {useState} from 'react';
import {Link, useNavigate, useParams} from 'react-router-dom';
import {ArrowRight, CalendarDays, Gamepad2, GitFork, Plus, Trophy, UsersRound} from 'lucide-react';
import {api, date, label, useResource} from './api';
import {ActionForm, Badge, Empty, Field, Pager, Resource, Tabs} from './ui';
import {ApplicationRow} from './profile';

const formats = ['SINGLE_ELIMINATION', 'DOUBLE_ELIMINATION', 'ROUND_ROBIN', 'SWISS'];
const stages = {UPPER: 'Верхняя сетка', LOWER: 'Нижняя сетка', GRAND_FINAL: 'Гранд-финал', ROUND_ROBIN: 'Круговая система', SWISS: 'Швейцарская система'};
const statuses = ['REGISTRATION', 'ONGOING', 'FINISHED', 'CANCELLED'];
const statusBadge = value => <Badge value={value}>{label(value)}</Badge>;

export function Catalog({account, mine = false}) {
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(0);
  const items = useResource('/tournaments?' + new URLSearchParams({page, size: 12, mine, ...(status ? {status} : {})}));
  return <div className="stack sections">
    {!mine && <section className="hero">
      <div className="hero-copy"><h1>Турниры<br/>и соревнования<span>.</span></h1><p>Найдите свой турнир, соберите команду и следите за матчами в прямом эфире.</p>
        <a className="button primary" href="#tournaments">Найти турнир <ArrowRight size={17}/></a>
      </div>
      <div className="hero-art" aria-hidden="true"><div className="art-grid"/><div className="art-ring"/><div className="art-ring inner"/><div className="hero-trophy"><Trophy size={78} strokeWidth={1.2}/></div><i/><i/><i/><i/></div>
    </section>}
    <section id="tournaments" className="stack">
      <div className="heading"><div><p className="eyebrow">{mine ? 'Организатор' : 'Календарь соревнований'}</p><h2>{mine ? 'Мои турниры' : 'Все турниры'}</h2></div>
        {mine && <Link className="button primary" to="/organizer/new"><Plus size={16}/> Новый турнир</Link>}
      </div>
      <Tabs value={status} onChange={value => {setStatus(value); setPage(0);}} tabs={[[ '', 'Все' ], ...(mine ? [[ 'DRAFT', 'Черновики' ]] : []), ...statuses.map(value => [value, label(value)])]}/>
      <Resource source={items}>{data => data.content.length ? <>
        <div className="card-grid">{data.content.map((item, index) => <Link className="tournament-card panel" key={item.id} to={'/tournaments/' + item.id}>
          <div className={'card-art card-art-' + (index % 3)}><Gamepad2 size={54} strokeWidth={1}/>{statusBadge(item.status)}</div>
          <div className="card-body"><small>{item.sportName} · {label(item.participationType)}</small><h3>{item.title}</h3>
            <div className="row muted"><CalendarDays size={15}/>{date(item.startDate)}</div>
            <div className="card-bottom"><span className="row"><UsersRound size={16}/>{item.approvedParticipants} / {item.maxParticipants}</span><ArrowRight size={18}/></div>
          </div>
        </Link>)}</div><Pager data={data} onPage={setPage}/>
      </> : <Empty>{mine ? 'У вас пока нет турниров в этой категории.' : 'Турниры в этой категории пока отсутствуют.'}</Empty>}</Resource>
    </section>
  </div>;
}

const tournamentDateFields = [
  ['regStartDate', 'Плановое начало регистрации'],
  ['regEndDate', 'Плановое окончание регистрации'],
  ['startDate', 'Плановое начало турнира'],
  ['endDate', 'Плановое окончание турнира'],
];

function tournamentDateTime(value, timeZone) {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  const {year, month, day, hour, minute, second} = Object.fromEntries(
    formatter.formatToParts(value).map(({type, value}) => [type, value]),
  );
  return `${year}-${month}-${day}T${hour}:${minute}:${second}`;
}

export function TournamentEditor({edit = false}) {
  const {id} = useParams();
  const path = '/tournaments' + (edit ? '/' + id : '');
  const tournaments = useResource(edit ? path : null);
  const [participation, setParticipation] = useState(null);
  const sports = useResource('/sports');
  const options = useResource('/tournaments/options');
  const navigate = useNavigate();
  function form(item, timeZone) {
    const nextMinute = new Date((Math.floor(Date.now() / 60_000) + 1) * 60_000);
    const minDateTime = tournamentDateTime(nextMinute, timeZone).slice(0, 16);
    const participationType = participation?.path === path ? participation.type : (item.participationType ?? 'SOLO');
    const teamTournament = participationType === 'TEAM';

    return <Resource source={sports}>{rows => <div className="panel stack">
      <ActionForm submit={edit ? 'Сохранить' : 'Создать черновик'} run={async body => {
        const toDate = value => value.length === 16 ? value + ':00' : value;
        const dates = Object.fromEntries(tournamentDateFields.map(([key]) => [key, toDate(body[key])]));
        const now = tournamentDateTime(new Date(), timeZone);
        const invalidDate = tournamentDateFields.find(([key]) => dates[key] <= now);
        if (invalidDate) {
          throw new Error(`Укажите будущую дату для поля «${invalidDate[1]}».`);
        }

        const result = await api(path, {method: edit ? 'PUT' : 'POST',
          body: {...body, ...dates, sportId: Number(body.sportId), maxParticipants: Number(body.maxParticipants),
            teamSize: teamTournament ? Number(body.teamSize) : null},
        });
        navigate('/tournaments/' + result.id);
      }}>
        <Field label="Название турнира" name="title" defaultValue={item.title} required maxLength={255}/>
        <div className="form-grid">
          <Field label="Дисциплина"><select name="sportId" defaultValue={item.sportId || ''} required><option value="" disabled>Выберите дисциплину</option>{rows.map(sport => <option value={sport.id} key={sport.id}>{sport.name}</option>)}</select></Field>
          <Field label="Формат"><select name="format" defaultValue={item.format}>{formats.map(value => <option key={value} value={value}>{label(value)}</option>)}</select></Field>
          <Field label="Участие"><select name="participationType" value={participationType}
            onChange={event => setParticipation({path, type: event.target.value})}><option value="SOLO">Соло</option><option value="TEAM">Команды</option></select></Field>
          <Field label={teamTournament ? 'Лимит команд' : 'Лимит участников'} type="number" min="2" name="maxParticipants" defaultValue={item.maxParticipants || 8} required/>
          {teamTournament && <Field label="Размер команды, включая капитана" type="number" min="2" name="teamSize" defaultValue={item.teamSize ?? ''} required/>}
        </div>
        <Field label="Регламент"><textarea name="regulations" required maxLength={100000} rows={5} defaultValue={item.regulations}/></Field>
        <p className="muted">Даты указаны в часовом поясе {timeZone}.</p>
        <div className="form-grid">{tournamentDateFields.map(([key, title]) =>
          <Field key={key} label={title} type="datetime-local" name={key}
            min={minDateTime} defaultValue={item[key]?.slice(0, 16)} required/>)}</div>
      </ActionForm>
    </div>}</Resource>;
  }
  return <div className="stack narrow">
    <h1>{edit ? 'Редактировать турнир' : 'Создать турнир'}</h1>
    <Resource source={options}>{({timeZone}) => edit
      ? <Resource source={tournaments}>{item => form(item, timeZone)}</Resource>
      : form({}, timeZone)}</Resource>
  </div>;
}

export function Tournament({account}) {
  const {id} = useParams();
  const base = '/tournaments/' + id;
  const source = useResource(base);
  const [tab, setTab] = useState('about');
  const navigate = useNavigate();
  return <Resource source={source}>{item => {
    const tabs = [['about','Обзор'], ['bracket','Сетка'], ['results','Итоги'], ...(item.organizer ? [['manage','Управление'], ['applications','Заявки'], ['referees','Судьи']] : [])];
    return <div className="stack sections">
      <Link to="/" className="back">← Все турниры</Link>
      <section className="panel event-heading"><div className="row wrap">{statusBadge(item.status)}<span className="muted">{item.sportName} · {label(item.participationType)}</span></div>
        <h1>{item.title}</h1>
        <div className="row wrap muted">
          <UsersRound size={17}/>{item.approvedParticipants} / {item.maxParticipants}
          <GitFork size={17}/><span>Формат · {label(item.format)}</span>
          {item.participationType === 'TEAM' && <span>Размер команды · {item.teamSize} чел.</span>}
        </div>
      </section>
      <Tabs tabs={tabs} value={tab} onChange={setTab}/>
      {tab === 'about' && <div className="profile-grid">
        <div className="stack">
          <section className="panel stack">
            <h2>Расписание</h2>
            <dl className="list tournament-schedule">
              {[
                ['Начало регистрации', item.regStartDate],
                ['Конец регистрации', item.regEndDate],
                ['Начало основной стадии', item.startDate],
                ['Конец основной стадии', item.endDate],
              ].map(([label, value]) => <div className="list-row" key={label}>
                <dt className="muted">{label}</dt>
                <dd><time dateTime={value}>{date(value)}</time></dd>
              </div>)}
            </dl>
          </section>
          <section className="panel stack"><h2>Регламент</h2><p className="regulations">{item.regulations}</p></section>
        </div>
        <section className="panel stack"><h2>Участие</h2><p className="muted">Организатор: {item.organizerName}</p>
          {account ? <Entry key={String(account.id)} item={item} account={account} onChange={source.refresh}/> : item.registrationOpen && <Link to="/login" state={{from: base}} className="button primary">Войти и подать заявку</Link>}
          {!item.registrationOpen && <p className="muted">Регистрация закрыта.</p>}
        </section>
      </div>}
      {tab === 'bracket' && <Bracket base={base} item={item}/>}
      {tab === 'results' && <Results base={base}/>}
      {tab === 'applications' && item.organizer && <Applications base={base} onChange={source.refresh}/>}
      {tab === 'referees' && item.organizer && <Referees base={base}/>}
      {tab === 'manage' && item.organizer && <section className="panel stack"><h2>Управление турниром</h2>
        {item.canEdit && <Link className="button secondary" to={base + '/edit'}>Редактировать параметры</Link>}
        <TournamentStatusForm key={item.status} base={base} onChange={source.refresh}/>
        {item.status === 'DRAFT' && <ActionForm submit="Удалить черновик" run={async () => {
          if (!window.confirm('Удалить этот турнир?')) return;
          await api(base, {method: 'DELETE'}); navigate('/organizer');
        }}/>}
      </section>}
    </div>;
  }}</Resource>;
}

function TournamentStatusForm({base, onChange}) {
  const path = base + '/status';
  const transitions = useResource(path);
  const [submitted, setSubmitted] = useState(false);

  return <Resource source={transitions}>{available => available.length ? (
    <ActionForm submit="Изменить статус" submitDisabled={submitted || transitions.loading}
      run={async body => {
        try {
          await api(path, {method: 'PATCH', body});
        } catch (error) {
          transitions.refresh();
          throw error;
        }
        setSubmitted(true);
        onChange();
      }}>
      <Field label="Новый статус">
        <select key={available.join()} name="status" defaultValue="" required>
          <option value="" disabled>Выберите новый статус</option>
          {available.map(value => <option key={value} value={value}>{label(value)}</option>)}
        </select>
      </Field>
    </ActionForm>
  ) : (
    <p className="muted">У турнира больше нет доступных переходов.</p>
  )}</Resource>;
}

function Entry({item, account, onChange}) {
  const base = '/tournaments/' + item.id;
  const entries = useResource(base + '/applications/mine');
  const teams = useResource(item.canApply && item.participationType === 'TEAM' ? '/teams/mine' : null);
  const eligible = teams.data?.filter(team => team.captainId === account.id && team.memberCount === item.teamSize) || [];
  const refresh = () => {entries.refresh(); onChange();};
  return <>
    {item.registrationOpen && !item.canApply && <p className="muted">Организатор и судьи не могут участвовать в своём турнире.</p>}
    {item.canApply && (item.participationType === 'SOLO' || eligible.length > 0) &&
      <ActionForm submit="Подать заявку" run={async body => {
        await api('/applications', {method: 'POST', body: {tournamentId: item.id, teamId: body.teamId ? Number(body.teamId) : null, regulationsAccepted: body.regulationsAccepted === 'on'}});
        refresh();
      }}>
        {item.participationType === 'TEAM' && <Field label="Команда"><select name="teamId" required>{eligible.map(team => <option key={team.id} value={team.id}>{team.name}</option>)}</select></Field>}
        <label className="row"><input type="checkbox" name="regulationsAccepted" required/> Принимаю регламент</label>
      </ActionForm>}
    {item.canApply && item.participationType === 'TEAM' && teams.data && !eligible.length &&
      <Link to="/teams">Для заявки нужна команда из {item.teamSize} чел., в которой вы капитан.</Link>}
    <Resource source={entries}>{data => data.content.map(item => <ApplicationRow key={item.id} item={item}>{item.canWithdraw &&
      <ActionForm submit="Отозвать" run={async () => {await api('/applications/' + item.id, {method: 'DELETE'}); refresh();}}/>}</ApplicationRow>)}</Resource>
  </>;
}

function Applications({base, onChange}) {
  const [page, setPage] = useState(0);
  const source = useResource(base + '/applications?page=' + page);
  return <Resource source={source}>{data => <><div className="panel list">{!data.content.length ? <Empty>Заявок пока нет.</Empty> : data.content.map(item =>
    <ApplicationRow key={item.id} item={item}>{item.status === 'PENDING' && <div className="row wrap">
      {[['approve','Одобрить'], ['reject','Отклонить']].map(([action, title]) =>
        <ActionForm key={action} submit={title} run={async () => {await api('/applications/' + item.id + '/' + action, {method: 'POST'}); source.refresh(); onChange();}}/>)}
    </div>}</ApplicationRow>)}</div><Pager data={data} onPage={setPage}/></>}</Resource>;
}

function Referees({base}) {
  const source = useResource(base + '/referees');
  return <section className="panel stack"><h2>Судьи турнира</h2>
    <ActionForm submit="Назначить судью" run={async (body, _, form) => {
      await api(base + '/referees', {method: 'POST', body}); form.reset(); source.refresh();
    }}><Field label="Никнейм пользователя" name="username" required/></ActionForm>
    <Resource source={source}>{rows => rows.map(item => <div key={item.id} className="list-row"><strong>{item.username}</strong><ActionForm submit="Снять назначение" run={async () => {
      await api(base + '/referees/' + item.id, {method: 'DELETE'}); source.refresh();
    }}/></div>)}</Resource>
  </section>;
}

function Results({base}) {
  const source = useResource(base + '/results');
  return <Resource source={source}>{rows => rows.length ? <section className="panel list" aria-label="Итоговые места">{rows.map(row =>
    <div key={row.applicationId} className="list-row results-row"><span className="placement">{row.place}</span><strong>{row.name}</strong>{row.place === 1 && <Trophy size={20}/>}</div>
  )}</section> : <Empty>Итоги ещё не опубликованы.</Empty>}</Resource>;
}

function Bracket({base, item}) {
  const source = useResource(base + '/bracket');
  const canGenerate = item.organizer && item.status === 'ONGOING' && !source.data?.matches?.length;
  return <div className="stack">
    {canGenerate && <section className="panel stack"><h2>Сформировать сетку</h2><ActionForm submit="Сгенерировать" run={async values => {
      const stageFormats = ['UPPER', 'LOWER', 'GRAND_FINAL'].filter(stage => values[stage]).map(stage => ({stage, bestOf: Number(values[stage])}));
      await api(base + '/bracket', {method: 'POST', body: {bestOf: Number(values.bestOf), stageFormats}}); source.refresh();
    }}>
      <BestOf name="bestOf" title="Базовый формат серии"/>
      {item.format.includes('ELIMINATION') && <BestOf name="UPPER" title="Верхняя сетка" optional/>}
      {item.format === 'DOUBLE_ELIMINATION' && <><BestOf name="LOWER" title="Нижняя сетка" optional/><BestOf name="GRAND_FINAL" title="Гранд-финал" optional/></>}
    </ActionForm></section>}
    <Resource source={source}>{data => {
      const names = new Map(data.participants.map(participant => [participant.applicationId, participant.name]));
      const groups = Map.groupBy(data.matches, match => match.bracketStage);
      return <>{data.matches.length === 0 && <Empty>Сетка ещё не сформирована.</Empty>}
        {data.canEditFirstRound && <SeedEditor base={base} data={data} refresh={source.refresh}/>}
        {[...groups].map(([stage, matches]) => <section key={stage} className="stack"><h2>{stages[stage] || stage}</h2>
          <div className="rounds">{[...Map.groupBy(matches, match => match.roundNumber)].map(([round, games]) =>
            <div className="round stack" key={round}><h3>Раунд {round}</h3>{games.map(match => <Link className="panel bracket-match" key={match.id} to={base + '/matches/' + match.id}>
              <div className="row between">{statusBadge(match.status)}<small>BO{match.bestOf}</small></div>
              <div className="row between"><span>{names.get(match.participant1Id) || '—'}</span><strong>{match.score1 ?? '–'}</strong></div>
              <div className="row between"><span>{names.get(match.participant2Id) || (match.bye ? 'Пропуск' : '—')}</span><strong>{match.score2 ?? '–'}</strong></div>
            </Link>)}</div>)}</div>
        </section>)}</>;
    }}</Resource>
  </div>;
}

function BestOf({name, title, optional = false}) {
  return <Field label={title}><select name={name}>{optional && <option value="">Базовый формат</option>}{[1,3,5].map(value => <option key={value} value={value}>BO{value}</option>)}</select></Field>;
}

function SeedEditor({base, data, refresh}) {
  const matches = data.matches.filter(match => match.bracketStage === 'UPPER' && match.roundNumber === 1);
  if (!matches.length) return null;
  return <details className="panel"><summary>Изменить пары первого раунда</summary>
    <ActionForm key={JSON.stringify(matches.map(match => [match.id, match.participant1Id, match.participant2Id]))} submit="Сохранить пары" run={async values => {
      const pairs = matches.map(match => ({matchId: match.id, participant1Id: Number(values[match.id + '-1']) || null, participant2Id: Number(values[match.id + '-2']) || null}));
      await api(base + '/bracket/first-round', {method: 'PUT', body: {pairs}}); refresh();
    }}>
      {matches.map(match => <div key={match.id} className="form-grid">{[1, 2].map(side => <Field key={side} label={'Матч №' + match.id + ' · сторона ' + side}>
        <select name={match.id + '-' + side} defaultValue={match['participant' + side + 'Id'] || ''}><option value="">Свободное место</option>
          {data.participants.map(participant => <option key={participant.applicationId} value={participant.applicationId}>{participant.name}</option>)}
        </select>
      </Field>)}</div>)}
    </ActionForm>
  </details>;
}
