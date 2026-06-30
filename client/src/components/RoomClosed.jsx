import { Link } from 'react-router-dom';
import { getRoomStatusMessage } from '../utils/roomMessages';
import './RoomClosed.css';

export default function RoomClosed({ reason, roomId, className = '' }) {
  const { title, text } = getRoomStatusMessage(reason, roomId);

  return (
    <div className={`room-closed ${className}`.trim()}>
      <h1>{title}</h1>
      <p>{text}</p>
      <Link to="/" className="room-closed-link">← Создать новую комнату</Link>
    </div>
  );
}
