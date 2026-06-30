import { FiWifi } from 'react-icons/fi';
import './OnlineCounter.css';

export default function OnlineCounter({ count }) {
  return (
    <div className="online-counter">
      <FiWifi className="online-counter__icon" />
      <span>Онлайн: {count}</span>
    </div>
  );
}
