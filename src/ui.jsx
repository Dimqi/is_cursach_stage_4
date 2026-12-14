import {useId, useState} from 'react';
import {ChevronLeft, ChevronRight, Eye, EyeOff, Inbox} from 'lucide-react';

export function Notice({children, error = false}) {
  return children ? <div className={'notice ' + (error ? 'error' : '')} role={error ? 'alert' : 'status'}>{children}</div> : null;
}

export function Empty({children}) {
  return <div className="empty"><Inbox size={26} aria-hidden="true"/><p>{children}</p></div>;
}

export function Resource({source, children}) {
  if (source.error) return <div className="panel stack"><Notice error>{source.error}</Notice><button className="secondary" onClick={source.refresh}>Повторить</button></div>;
  if (source.data === null) return source.loading ? <div className="empty" role="status">Загрузка…</div> : null;
  return children(source.data);
}

export function Pager({data, onPage}) {
  if (data.totalPages < 2) return null;
  return <nav className="pager" aria-label="Страницы">
    <button className="icon-btn" disabled={data.number === 0} onClick={() => onPage(data.number - 1)} aria-label="Предыдущая страница"><ChevronLeft size={18}/></button>
    <span>{data.number + 1} / {data.totalPages}</span>
    <button className="icon-btn" disabled={data.number + 1 >= data.totalPages} onClick={() => onPage(data.number + 1)} aria-label="Следующая страница"><ChevronRight size={18}/></button>
  </nav>;
}

export function Field({label, children, ...props}) {
  return <label className="field">{label}{children || <input {...props}/>}</label>;
}

const passwordPattern = String.raw`(?=.*\p{Uppercase})(?=.*\p{Nd})(?=.*[\p{P}\p{S}]).{8,}`;
const passwordHint = 'Минимум 8 символов, включая заглавную букву, цифру и спецсимвол.';

export function Password({label = 'Пароль', autoComplete = 'current-password', confirmation = false}) {
  const [visible, setVisible] = useState(false);
  const hintId = useId();

  return <label className="field">{label}<span className="password">
    <input required name={confirmation ? 'passwordConfirmation' : 'password'} maxLength={72}
      type={visible ? 'text' : 'password'} autoComplete={autoComplete}
      pattern={confirmation ? undefined : passwordPattern}
      title={confirmation ? undefined : passwordHint}
      aria-describedby={confirmation ? undefined : hintId}/>
    <button type="button" className="icon-btn"
      aria-label={`${visible ? 'Скрыть' : 'Показать'} ${confirmation ? 'повтор пароля' : 'пароль'}`}
      onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={17}/> : <Eye size={17}/>}</button>
  </span>{!confirmation && <span id={hintId} className="muted">{passwordHint}</span>}</label>;
}

export function ActionForm({run, children, submit, submitDisabled = false, className = '', success = ''}) {
  const [state, setState] = useState({busy: false, error: '', done: false});
  async function onSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    setState({busy: true, error: '', done: false});
    try {
      await run(Object.fromEntries(values), values, form);
      setState({busy: false, error: '', done: true});
    } catch (error) {
      setState({busy: false, error: error.message, done: false});
    }
  }
  return <form className={'stack ' + className} onSubmit={onSubmit}>
    <fieldset disabled={state.busy} className="stack">
      {children}
      <button type="submit" disabled={submitDisabled}>{state.busy ? 'Подождите…' : submit}</button>
    </fieldset>
    <Notice error>{state.error}</Notice>
    <Notice>{state.done && success}</Notice>
  </form>;
}

export function Tabs({tabs, value, onChange}) {
  return <div className="tabs" aria-label="Разделы">{tabs.map(([key, title]) =>
    <button key={key} type="button" aria-pressed={key === value} onClick={() => onChange(key)}>{title}</button>
  )}</div>;
}

export function Badge({value, children}) {
  return <span className={'badge status-' + value}>{children}</span>;
}
