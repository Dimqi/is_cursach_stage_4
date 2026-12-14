import {useCallback, useEffect, useState} from 'react';
import {Link, useParams} from 'react-router-dom';
import {Client} from '@stomp/stompjs';
import {Radio, Trophy} from 'lucide-react';
import {api, date, getToken, label, useResource} from './api';
import {ActionForm, Badge, Empty, Field, Notice, Resource} from './ui';

function useMatchUpdates(id, matchId, refresh) {
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    let active = true;
    const url = new URL('/ws', window.location.origin);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    const client = new Client({
      brokerURL: url.href,
      reconnectDelay: 5000,
      connectionTimeout: 8000,
      beforeConnect() {
        const token = getToken();
        client.connectHeaders = token ? {Authorization: 'Bearer ' + token} : {};
      },
      onConnect() {
        if (!active) return;
        client.subscribe('/topic/tournaments/' + id + '/matches/' + matchId, refresh);
        refresh();
        setConnected(true);
      },
      onWebSocketClose() {if (active) setConnected(false);},
      onStompError() {if (active) setConnected(false);},
    });
    client.activate();
    return () => {active = false; void client.deactivate();};
  }, [id, matchId, refresh]);
  return connected;
}

export function MatchPage() {
  const {id, matchId} = useParams();
  const base = '/tournaments/' + id;
  const path = base + '/matches/' + matchId;
  const source = useResource(path);
  const bracket = useResource(base + '/bracket');
  const canManage = Boolean(bracket.data?.canManageMatches);
  const tournament = useResource(canManage ? base : null);
  const sports = useResource(canManage ? '/sports' : null);
  const supportsFaceit = sports.data?.some(sport => sport.id === tournament.data?.sportId && sport.supportsFaceit === true) ?? false;
  const protocols = useResource(canManage ? path + '/protocols' : null);
  const hasLinkedGame = source.data?.games?.some(game => game.faceitId && ['PENDING', 'LIVE'].includes(game.status));
  const confirmationPath = canManage && supportsFaceit && hasLinkedGame ? path + '/faceit/confirmations' : null;
  const {data: confirmations, refresh: refreshConfirmations} = useResource(confirmationPath);
  const {refresh: refreshMatch} = source;
  const refreshOnUpdate = useCallback(() => {refreshMatch(); refreshConfirmations();}, [refreshMatch, refreshConfirmations]);
  const connected = useMatchUpdates(id, matchId, refreshOnUpdate);
  useEffect(() => {
    if (!confirmationPath || connected) return;
    const timer = window.setInterval(refreshConfirmations, 10000);
    return () => window.clearInterval(timer);
  }, [confirmationPath, connected, refreshConfirmations]);
  const names = new Map(bracket.data?.participants?.map(item => [item.applicationId, item.name]));
  const name = id => names.get(id) || '—';
  function refresh() {refreshOnUpdate(); protocols.refresh();}
  return <div className="stack sections">
    <Link to={base} className="back">← К турниру</Link>
    <Resource source={source}>{match => <div className="stack sections">
      <section className="panel scoreboard">
        <div className="row between wrap"><Badge value={match.status}>{label(match.status)}</Badge><span className={'row ' + (connected ? 'online' : 'muted')}><Radio size={16}/>{connected ? 'Обновляется в реальном времени' : 'Подключение к трансляции'}</span></div>
        <div className="score-main">
          <h1>{name(match.participant1Id)}</h1>
          <div className="score-value">{match.score1 ?? '–'}<span>:</span>{match.score2 ?? '–'}</div>
          <h1>{name(match.participant2Id)}</h1>
        </div>
        <div className="row wrap score-meta"><span>Матч №{match.id} · Раунд {match.roundNumber} · BO{match.bestOf}</span><span>{date(match.startDate)}</span></div>
        {match.winnerId && <strong className="row winner"><Trophy size={17}/> {name(match.winnerId)}</strong>}
        {match.technicalDecision && <Notice>{label(match.technicalDecision)}</Notice>}
      </section>
      {canManage && match.status === 'SCHEDULED' && !match.bye && match.participant1Id && match.participant2Id &&
        <ActionForm submit="Начать матч" run={async () => {await api(path + '/start', {method: 'POST'}); refresh();}}/>}
      <section className="stack"><h2>Игры серии</h2>
        {!match.games?.length && <Empty>Игры пока не назначены.</Empty>}
        {match.games?.map(game => <Game key={game.id} game={game} match={match} path={path}
          canManage={canManage} supportsFaceit={supportsFaceit} confirmation={confirmations?.[game.gameNumber]} names={names} refresh={refresh}/>)}
      </section>
      {canManage && <section className="panel stack"><h2>Протоколы и технические решения</h2>
        <ProtocolForm path={path} match={match} name={name} refresh={refresh}/>
        <Resource source={protocols}>{rows => rows.map(row => <div key={row.id} className="list-row">
          <div><strong>{label(row.eventType)}</strong><p>{row.description}</p></div><span className="muted">{row.authorUsername} · {date(row.creationDate)}</span>
        </div>)}</Resource>
      </section>}
    </div>}</Resource>
  </div>;
}

function Game({game, match, path, canManage, supportsFaceit, confirmation, names, refresh}) {
  const [importResult, setImportResult] = useState(null);
  const endpoint = path + '/games/' + game.gameNumber;
  const active = canManage && match.status === 'LIVE' && ['LIVE', 'PENDING'].includes(game.status);
  const needsConfirmation = canManage && supportsFaceit && confirmation && confirmation.faceitId === game.faceitId &&
    ['SCHEDULED', 'LIVE'].includes(match.status) && ['PENDING', 'LIVE'].includes(game.status);

  async function importGame(body) {
    const result = await api(endpoint + '/faceit/import', {method: 'POST', body});
    setImportResult(result);
    if (result.status === 'IMPORTED' || result.status === 'NEEDS_SIDE_CONFIRMATION') refresh();
  }

  return <article className="panel stack">
    <div className="row between wrap"><div className="row wrap"><h3>Игра {game.gameNumber}</h3><Badge value={game.status}>{label(game.status)}</Badge></div><strong className="game-score">{game.score1 ?? '–'} : {game.score2 ?? '–'}</strong></div>
    {game.faceitId && <p className="muted">FACEIT ID: {game.faceitId}</p>}
    {needsConfirmation && <ActionForm key={confirmation.faceitId} submit="Подтвердить стороны"
      run={body => importGame({...body, faceitId: confirmation.faceitId})}>
      <Notice>FACEIT вернул счёт. Подтвердите стороны, чтобы записать результат.</Notice>
      <Field label={'Какая сторона FACEIT соответствует ' + (confirmation.participant1Name || 'первому участнику') + '?'}>
        <select name="participant1Side" defaultValue="" required>
          <option value="" disabled>Выберите сторону</option>
          {confirmation.sides.map(side => <option key={side.key} value={side.key}>{side.name} · {side.score ?? '–'}</option>)}
        </select>
      </Field>
    </ActionForm>}
    {active && <div className="form-grid">
      <div className="stack">
        {game.status === 'PENDING' && <ActionForm submit="Начать игру" run={async () => {await api(endpoint + '/start', {method: 'POST'}); refresh();}}/>}
        {game.status === 'LIVE' && <ActionForm submit="Сохранить результат" run={async body => {
          await api(endpoint + '/result', {method: 'PUT', body: {score1: Number(body.score1), score2: Number(body.score2)}}); refresh();
        }}><div className="form-grid">
          <Field label={names.get(match.participant1Id) || 'Сторона 1'} name="score1" type="number" min="0" required/>
          <Field label={names.get(match.participant2Id) || 'Сторона 2'} name="score2" type="number" min="0" required/>
        </div></ActionForm>}
      </div>
      {supportsFaceit && <details>
        <summary>Импорт FACEIT</summary>
        <ActionForm submit="Загрузить результат" run={body => importGame({faceitId: body.faceitId.trim() || null})}>
          <Field label="FACEIT ID игры" name="faceitId" defaultValue={game.faceitId || ''} required={!game.faceitId}/>
        </ActionForm>
        {!game.faceitId && <ActionForm submit="Привязать для автоимпорта" run={async body => {
          await api(endpoint + '/faceit', {method: 'PUT', body: {faceitId: body.faceitId.trim()}}); refresh();
        }}><Field label="FACEIT ID для привязки" name="faceitId" required/></ActionForm>}
        {importResult?.faceitId === game.faceitId && importResult?.status !== 'NEEDS_SIDE_CONFIRMATION' &&
          <Notice>{label(importResult?.status)}</Notice>}
      </details>}
    </div>}
  </article>;
}

function ProtocolForm({path, match, name, refresh}) {
  const [eventType, setType] = useState('CANCEL');
  if (match.status === 'FINISHED' || match.bye || !match.participant1Id || !match.participant2Id) return null;
  return <details>
    <summary>Оформить решение</summary>
    <ActionForm submit="Сохранить протокол" run={async body => {
      if (!window.confirm('Применить техническое решение?')) return;
      await api(path + '/protocols', {method: 'POST', body: {
        ...body, participantId: Number(body.participantId) || null, newStartDate: body.newStartDate || null,
      }}); refresh();
    }}>
      <Field label="Решение"><select name="eventType" value={eventType} onChange={event => setType(event.target.value)}>{['CANCEL','TECH_LOSS','DISQUALIFICATION'].map(value => <option key={value} value={value}>{label(value)}</option>)}</select></Field>
      {eventType === 'CANCEL' ? <Field label="Новое время матча" type="datetime-local" name="newStartDate" required/> :
        <Field label="К кому применяется"><select name="participantId" required>{[match.participant1Id, match.participant2Id].map(id => <option key={id} value={id}>{name(id)}</option>)}</select></Field>}
      <Field label="Причина"><textarea name="description" rows={3} required/></Field>
    </ActionForm>
  </details>;
}
