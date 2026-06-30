import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FiExternalLink, FiCopy, FiRefreshCw, FiZap, FiMonitor, FiTrash2 } from 'react-icons/fi';
import { QRCodeSVG } from 'qrcode.react';
import { useSocket, apiRequest } from '../hooks/useSocket';
import RoomClosed from '../components/RoomClosed';
import './HostPage.css';

export default function HostPage() {
  const { roomId, hostToken } = useParams();
  const navigate = useNavigate();
  const { connected, state, roomError } = useSocket(roomId);
  const [question, setQuestion] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState('');

  useEffect(() => {
    setQuestion(state.question);
  }, [state.question]);

  useEffect(() => {
    if (roomError) {
      setStatus('');
    }
  }, [roomError]);

  const displayUrl = `${window.location.origin}/room/${roomId}`;
  const inputUrl = `${window.location.origin}/room/${roomId}/input`;

  const copy = async (text, label) => {
    await navigator.clipboard.writeText(text);
    setCopied(label);
    setTimeout(() => setCopied(''), 2000);
  };

  const handleQuestion = async (e) => {
    e.preventDefault();
    setLoading(true);
    setStatus('');
    const res = await apiRequest(`/api/rooms/${roomId}/question`, {
      method: 'POST',
      body: JSON.stringify({ question, hostToken }),
    });
    setStatus(res.success ? 'Вопрос сохранён' : 'Ошибка сохранения');
    setLoading(false);
  };

  const handleReset = async () => {
    if (!confirm('Сбросить все слова в облаке?')) return;
    setLoading(true);
    const res = await apiRequest(`/api/rooms/${roomId}/reset?hostToken=${hostToken}`);
    setStatus(res.success ? 'Облако сброшено' : 'Ошибка сброса');
    setLoading(false);
  };

  const handleSlam = async () => {
    if (state.cloud.length === 0) {
      setStatus('Нет слов для слэма — дождитесь ответов участников');
      return;
    }
    if (!confirm('Запустить финальный слэм? После него комната автоматически закроется.')) return;
    setLoading(true);
    const res = await apiRequest(`/api/rooms/${roomId}/slam`, {
      method: 'POST',
      body: JSON.stringify({ hostToken }),
    });
    setStatus(
      res.success
        ? 'Слэм запущен! Комната закроется через ~35 секунд после окончания шоу.'
        : res.error || 'Ошибка запуска'
    );
    setLoading(false);
  };

  const handleDelete = async () => {
    if (!confirm('Удалить комнату навсегда? Все участники будут отключены.')) return;
    setLoading(true);
    const res = await apiRequest(`/api/rooms/${roomId}/delete`, {
      method: 'POST',
      body: JSON.stringify({ hostToken }),
    });
    if (res.success) {
      navigate('/');
    } else {
      setStatus('Не удалось удалить комнату');
      setLoading(false);
    }
  };

  if (roomError) {
    return (
      <div className="host-page">
        <div className="host-container">
          <RoomClosed reason={roomError} roomId={roomId} className="room-closed--light" />
        </div>
      </div>
    );
  }

  return (
    <div className="host-page">
      <div className="host-container">
        <header className="host-header">
          <h1>Панель организатора</h1>
          <div className="host-room-badge">
            Комната: <strong>{roomId}</strong>
            <button type="button" onClick={() => copy(roomId, 'code')} title="Копировать код">
              <FiCopy size={14} />
            </button>
          </div>
          {copied === 'code' && <span className="host-copied">Скопировано!</span>}
        </header>

        <section className="host-section">
          <h2><FiMonitor size={18} /> Ссылки</h2>
          <div className="host-links">
            <div className="host-link-row">
              <span>Экран проектора</span>
              <a href={displayUrl} target="_blank" rel="noreferrer">
                Открыть <FiExternalLink size={14} />
              </a>
              <button type="button" onClick={() => copy(displayUrl, 'display')}>Копировать</button>
            </div>
            <div className="host-link-row">
              <span>Страница ввода</span>
              <a href={inputUrl} target="_blank" rel="noreferrer">
                Открыть <FiExternalLink size={14} />
              </a>
              <button type="button" onClick={() => copy(inputUrl, 'input')}>Копировать</button>
            </div>
          </div>
          {copied === 'display' || copied === 'input' ? (
            <span className="host-copied">Ссылка скопирована!</span>
          ) : null}
        </section>

        <section className="host-section host-qr-section">
          <h2>QR-код для участников</h2>
          <div className="host-qr">
            <QRCodeSVG value={inputUrl} size={160} level="M" bgColor="#fff" fgColor="#1a1a2e" />
            <p>Участники сканируют и отправляют слова</p>
          </div>
        </section>

        <section className="host-section">
          <h2>Управление</h2>
          <form onSubmit={handleQuestion} className="host-form">
            <label htmlFor="host-question">Вопрос мероприятия</label>
            <input
              id="host-question"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={200}
            />
            <button type="submit" className="host-btn host-btn--primary" disabled={loading}>
              Сохранить вопрос
            </button>
          </form>

          <div className="host-stats">
            <span>Онлайн: {state.online}</span>
            <span>Уникальных слов: {state.cloud.length}</span>
            <span className={connected ? 'host-live' : 'host-offline'}>
              {connected ? '● Подключено' : '○ Нет связи'}
            </span>
          </div>

          <p className="host-hint">
            Пустая комната без слов удаляется автоматически через 2 часа неактивности.
          </p>

          {state.cloud.length > 0 && (
            <div className="host-top-preview">
              <span className="host-top-label">Топ сейчас:</span>
              {state.cloud.slice(0, 5).map((item, i) => (
                <span key={item.word} className="host-top-item">
                  {i + 1}. {item.word} ({item.count})
                </span>
              ))}
            </div>
          )}

          <div className="host-actions">
            <button
              type="button"
              className="host-btn host-btn--danger"
              onClick={handleReset}
              disabled={loading}
            >
              <FiRefreshCw size={16} /> Сбросить облако
            </button>
            <motion.button
              type="button"
              className="host-btn host-btn--slam"
              onClick={handleSlam}
              disabled={loading || state.cloud.length === 0}
              whileTap={{ scale: 0.97 }}
            >
              <FiZap size={16} /> Финальный слэм
            </motion.button>
            <button
              type="button"
              className="host-btn host-btn--delete"
              onClick={handleDelete}
              disabled={loading}
            >
              <FiTrash2 size={16} /> Удалить комнату
            </button>
          </div>
        </section>

        {status && <p className="host-status">{status}</p>}

        <Link to="/" className="host-back">← На главную</Link>
      </div>
    </div>
  );
}
