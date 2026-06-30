import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { FiEye, FiEyeOff } from 'react-icons/fi';
import './QRCode.css';

export default function QRCodePanel({ inputUrl }) {
  const [visible, setVisible] = useState(true);
  const url = inputUrl || `${window.location.origin}/input`;

  return (
    <div className={`qr-panel ${visible ? '' : 'qr-panel--hidden'}`}>
      <button
        type="button"
        className="qr-toggle"
        onClick={() => setVisible((v) => !v)}
        title={visible ? 'Скрыть QR-код' : 'Показать QR-код'}
        aria-label={visible ? 'Скрыть QR-код' : 'Показать QR-код'}
      >
        {visible ? <FiEyeOff size={18} /> : <FiEye size={18} />}
      </button>

      {visible && (
        <div className="qr-content">
          <QRCodeSVG
            value={url}
            size={120}
            level="M"
            bgColor="#ffffff"
            fgColor="#1a1a2e"
            includeMargin={false}
          />
          <span className="qr-label">Сканируйте для участия</span>
        </div>
      )}
    </div>
  );
}
