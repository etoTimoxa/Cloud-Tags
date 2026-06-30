import { useState, useRef, useEffect } from 'react';

import { useParams, Link } from 'react-router-dom';

import { motion, AnimatePresence } from 'framer-motion';

import { useSocket } from '../hooks/useSocket';
import RoomClosed from '../components/RoomClosed';

import { MAX_WORD_LENGTH, SUBMIT_COOLDOWN_MS, THANK_YOU_DURATION_MS } from '../constants';

import './InputPage.css';



export default function InputPage() {

  const { roomId } = useParams();

  const { connected, state, submitWord, roomError } = useSocket(roomId);

  const [word, setWord] = useState('');

  const [cooldown, setCooldown] = useState(0);

  const [showThanks, setShowThanks] = useState(false);

  const [flyingWord, setFlyingWord] = useState(null);

  const [error, setError] = useState('');

  const [submitting, setSubmitting] = useState(false);

  const cooldownRef = useRef(null);



  useEffect(() => {

    return () => {

      if (cooldownRef.current) clearInterval(cooldownRef.current);

    };

  }, []);



  const startCooldown = () => {

    setCooldown(SUBMIT_COOLDOWN_MS / 1000);

    if (cooldownRef.current) clearInterval(cooldownRef.current);



    cooldownRef.current = setInterval(() => {

      setCooldown((prev) => {

        if (prev <= 1) {

          clearInterval(cooldownRef.current);

          cooldownRef.current = null;

          return 0;

        }

        return prev - 1;

      });

    }, 1000);

  };



  const handleSubmit = async (e) => {

    e.preventDefault();

    if (submitting || cooldown > 0 || !word.trim()) return;



    setSubmitting(true);

    setError('');



    const submitted = word.trim();

    const result = await submitWord(submitted);



    if (result.success) {

      setFlyingWord(submitted);

      setWord('');

      setShowThanks(true);

      startCooldown();

      setTimeout(() => setFlyingWord(null), 600);

      setTimeout(() => setShowThanks(false), THANK_YOU_DURATION_MS);

    } else {

      const messages = {

        cooldown: 'Подождите 3 секунды перед следующей отправкой',

        profanity: 'Слово не прошло модерацию',

        empty: 'Введите слово или эмодзи',

        too_long: `Максимум ${MAX_WORD_LENGTH} символов`,

        disconnected: 'Нет соединения с сервером',

        timeout: 'Сервер не ответил, попробуйте снова',

      };

      setError(messages[result.reason] || 'Не удалось отправить');

      if (result.reason === 'cooldown') startCooldown();

    }



    setSubmitting(false);

  };



  if (roomError) {
    return (
      <div className="input-page">
        <RoomClosed reason={roomError} roomId={roomId} className="room-closed--light" />
      </div>
    );
  }



  const disabled = submitting || cooldown > 0 || !connected;



  return (

    <div className="input-page">

      <div className="input-container">

        <p className="input-room">Комната: {roomId}</p>

        <h1 className="input-question">{state.question}</h1>



        <form className="input-form" onSubmit={handleSubmit}>

          <div className="input-field-wrapper">

            <AnimatePresence>

              {flyingWord && (

                <motion.span

                  className="flying-word"

                  initial={{ opacity: 1, y: 0 }}

                  animate={{ opacity: 0, y: -100 }}

                  exit={{ opacity: 0 }}

                  transition={{ duration: 0.5, ease: 'easeOut' }}

                >

                  {flyingWord}

                </motion.span>

              )}

            </AnimatePresence>



            <input

              type="text"

              className={`input-field ${disabled ? 'input-field--disabled' : ''}`}

              value={word}

              onChange={(e) => setWord(e.target.value.slice(0, MAX_WORD_LENGTH))}

              placeholder="Ваше слово…"

              maxLength={MAX_WORD_LENGTH}

              disabled={disabled}

              autoComplete="off"

              autoFocus

            />



            {cooldown > 0 && (

              <div className="cooldown-bar">

                <motion.div

                  className="cooldown-fill"

                  initial={{ width: '100%' }}

                  animate={{ width: '0%' }}

                  transition={{ duration: SUBMIT_COOLDOWN_MS / 1000, ease: 'linear' }}

                />

              </div>

            )}

          </div>



          <motion.button

            type="submit"

            className="input-submit"

            disabled={disabled || !word.trim()}

            whileTap={{ scale: 0.95 }}

            transition={{ type: 'spring', stiffness: 400, damping: 17 }}

          >

            {cooldown > 0 ? `Подождите ${cooldown} сек.` : 'Отправить'}

          </motion.button>

        </form>



        <p className="input-hint">

          Одно слово или эмодзи. Можно отправить ещё через 3 сек.

        </p>



        <AnimatePresence>

          {showThanks && (

            <motion.p

              className="input-thanks"

              initial={{ opacity: 0, scale: 0.8 }}

              animate={{ opacity: 1, scale: 1 }}

              exit={{ opacity: 0, scale: 0.8 }}

            >

              ✓ Спасибо!

            </motion.p>

          )}

        </AnimatePresence>



        {error && <p className="input-error">{error}</p>}

        {!connected && <p className="input-disconnected">Подключение к серверу…</p>}

      </div>

    </div>

  );

}


