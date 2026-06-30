import { useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { TagCloud } from 'react-tagcloud';
import { TAG_COLORS, MIN_FONT_SIZE, MAX_FONT_SIZE } from '../constants';
import './WordCloud.css';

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

export default function WordCloud({ cloud, hidden }) {
  const tags = useMemo(() => {
    if (!cloud?.length) return [];
    const maxCount = Math.max(...cloud.map((w) => w.count), 1);
    return cloud.map(({ word, count }) => ({
      value: word,
      count,
      color: getColor(word),
      size: MIN_FONT_SIZE + ((count / maxCount) * (MAX_FONT_SIZE - MIN_FONT_SIZE)),
    }));
  }, [cloud]);

  const customRenderer = (tag, size) => {
    const color = tag.color || getColor(tag.value);
    const fontSize = tag.size || size;
    const delay = (hashString(tag.value) % 20) * 0.05;

    return (
      <motion.span
        key={tag.value}
        className="tag-item float-animation"
        style={{
          color,
          fontSize: `${fontSize}px`,
          animationDelay: `${delay}s`,
        }}
        initial={{ opacity: 0, scale: 0 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 20 }}
      >
        {tag.value}
      </motion.span>
    );
  };

  if (hidden) return null;

  return (
    <div className="word-cloud-container">
      <AnimatePresence mode="wait">
        {tags.length > 0 ? (
          <motion.div
            key="cloud"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="word-cloud-inner"
          >
            <TagCloud
              tags={tags}
              minSize={MIN_FONT_SIZE}
              maxSize={MAX_FONT_SIZE}
              renderer={customRenderer}
              className="tag-cloud"
            />
          </motion.div>
        ) : (
          <motion.p
            key="empty"
            className="word-cloud-empty"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
          >
            Ожидаем первые слова…
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
