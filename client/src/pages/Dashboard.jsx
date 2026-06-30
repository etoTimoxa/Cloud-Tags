import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useSocket } from '../hooks/useSocket';
import WordCloud from '../components/WordCloud';
import QRCodePanel from '../components/QRCode';
import OnlineCounter from '../components/OnlineCounter';
import SlamEffect from '../components/SlamEffect';
import RoomClosed from '../components/RoomClosed';
import './Dashboard.css';

function freezeTop(top) {
  return top.map(({ word, count }) => ({ word, count }));
}

export default function Dashboard() {
  const { roomId } = useParams();
  const { state, roomError } = useSocket(roomId);
  const [slamActive, setSlamActive] = useState(false);
  const [slamTop, setSlamTop] = useState([]);
  const slamSessionRef = useRef(0);

  useEffect(() => {
    const slam = state.slam;
    if (slam?.active && slam?.top?.length) {
      const session = slam.startedAt || 0;
      if (session !== slamSessionRef.current) {
        slamSessionRef.current = session;
        setSlamActive(true);
        setSlamTop(freezeTop(slam.top));
      }
    }
  }, [state.slam]);

  const handleSlamComplete = useCallback(() => {
    setSlamActive(false);
    setSlamTop([]);
  }, []);

  if (roomError) {
    return (
      <div className="dashboard dashboard--error">
        <RoomClosed reason={roomError} roomId={roomId} className="room-closed--dark" />
      </div>
    );
  }

  const inputUrl = `${window.location.origin}/room/${roomId}/input`;

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <motion.h1
          className="dashboard-question"
          key={state.question}
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          {state.question}
        </motion.h1>

        <div className="dashboard-controls">
          <span className="dashboard-room-id">{roomId}</span>
          <OnlineCounter count={state.online} />
        </div>
      </header>

      <main className="dashboard-main">
        <WordCloud cloud={state.cloud} hidden={slamActive} />
      </main>

      <QRCodePanel inputUrl={inputUrl} />

      {slamActive && slamTop.length > 0 && (
        <SlamEffect
          key={slamSessionRef.current}
          top={slamTop}
          active={slamActive}
          onComplete={handleSlamComplete}
        />
      )}
    </div>
  );
}
