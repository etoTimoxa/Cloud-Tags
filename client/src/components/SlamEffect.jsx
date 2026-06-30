import { useEffect, useRef, useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { TAG_COLORS } from '../constants';
import './SlamEffect.css';

function hashString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return Math.abs(hash);
}

function getColor(word) {
  return TAG_COLORS[hashString(word) % TAG_COLORS.length];
}

function ParticleCanvas({ active }) {
  const canvasRef = useRef(null);
  const animRef = useRef(null);

  useEffect(() => {
    if (!active) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;

    const resize = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const particles = Array.from({ length: 120 }, () => {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 8;
      return {
        x: window.innerWidth / 2,
        y: window.innerHeight / 2,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 2 + Math.random() * 5,
        color: TAG_COLORS[Math.floor(Math.random() * TAG_COLORS.length)],
        alpha: 0.6 + Math.random() * 0.4,
        decay: 0.008 + Math.random() * 0.012,
      };
    });

    const animate = () => {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      let alive = false;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.05;
        p.alpha -= p.decay;
        if (p.alpha <= 0) continue;
        alive = true;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (alive) animRef.current = requestAnimationFrame(animate);
    };

    animRef.current = requestAnimationFrame(animate);
    return () => {
      window.removeEventListener('resize', resize);
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [active]);

  if (!active) return null;
  return <canvas ref={canvasRef} className="slam-particles" />;
}

export default function SlamEffect({ top, active, onComplete }) {
  const [phase, setPhase] = useState('idle');
  const [revealedCount, setRevealedCount] = useState(0);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const ranked = useMemo(
    () =>
      (top || []).slice(0, 5).map((item, idx) => ({
        ...item,
        place: idx + 1,
      })),
    [top]
  );

  const winner = ranked[0] || null;
  const revealSequence = useMemo(() => [...ranked.slice(1)].reverse(), [ranked]);

  useEffect(() => {
    if (!active || ranked.length === 0) {
      setPhase('idle');
      setRevealedCount(0);
      return;
    }

    setPhase('intro');
    setRevealedCount(0);

    const timers = [];

    timers.push(setTimeout(() => setPhase('reveal'), 1200));

    if (revealSequence.length === 0) {
      timers.push(setTimeout(() => setPhase('winner'), 2000));
      timers.push(setTimeout(() => onCompleteRef.current?.(), 10000));
    } else {
      for (let i = 1; i <= revealSequence.length; i++) {
        timers.push(setTimeout(() => setRevealedCount(i), 1200 + i * 700));
      }
      const winnerAt = 1200 + revealSequence.length * 700 + 800;
      timers.push(setTimeout(() => setPhase('winner'), winnerAt));
      timers.push(setTimeout(() => onCompleteRef.current?.(), winnerAt + 8000));
    }

    return () => timers.forEach(clearTimeout);
  }, [active, ranked, revealSequence.length]);

  if (!active || ranked.length === 0) return null;

  const visibleItems = revealSequence.slice(0, phase === 'winner' ? 0 : revealedCount);
  const showTitle = phase === 'intro';
  const showPodium = phase === 'reveal' && !showTitle;
  const showWinner = phase === 'winner';

  return (
    <div className="slam-overlay">
      <ParticleCanvas active={showWinner} />

      <AnimatePresence>
        {showTitle && (
          <motion.h2
            key="title"
            className="slam-title"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, y: -20 }}
          >
            Финальный слэм!
          </motion.h2>
        )}
      </AnimatePresence>

      {showPodium && (
        <div className="slam-podium">
          <AnimatePresence mode="popLayout">
            {visibleItems.map((item) => (
              <motion.div
                key={item.place}
                layout
                className="slam-rank"
                initial={{ opacity: 0, scale: 0, y: 40 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 300, damping: 22 }}
                style={{
                  '--rank-color': getColor(item.word),
                  '--rank-size': `${Math.max(1.2, 2.8 - item.place * 0.25)}rem`,
                }}
              >
                <span className="slam-rank-place">#{item.place}</span>
                <span className="slam-rank-word">{item.word}</span>
                <span className="slam-rank-count">{item.count}</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      <AnimatePresence>
        {showWinner && winner && (
          <motion.div
            key="winner"
            className="slam-winner"
            initial={{ opacity: 0, scale: 0 }}
            animate={{ opacity: 1, scale: [0, 1.25, 1] }}
            transition={{ duration: 0.9, times: [0, 0.55, 1] }}
          >
            <motion.div
              className="slam-winner-glow"
              style={{ color: getColor(winner.word) }}
              animate={{
                textShadow: [
                  `0 0 20px ${getColor(winner.word)}`,
                  `0 0 80px ${getColor(winner.word)}`,
                  `0 0 40px ${getColor(winner.word)}`,
                ],
              }}
              transition={{ duration: 2, repeat: Infinity, repeatType: 'reverse' }}
            >
              <span className="slam-winner-label">🏆 Победитель</span>
              <span className="slam-winner-word">{winner.word}</span>
              <span className="slam-winner-count">{winner.count} голосов</span>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
