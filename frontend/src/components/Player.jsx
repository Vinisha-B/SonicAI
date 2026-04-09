import { useState, useRef, useEffect } from "react";

const ACCENT_MAP = {
  morning:   "#FCD34D",
  afternoon: "#F59E0B",
  evening:   "#F97316",
  night:     "#818CF8",
  workout:   "#34D399",
  party:     "#F472B6",
};

function fmt(s) {
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
}

export default function Player({ song, context, onNext, onEnded, onFeedback, feedback, queue }) {
  const audioRef                    = useRef(null);
  const [playing, setPlaying]       = useState(false);
  const [progress, setProgress]     = useState(0);
  const [duration, setDuration]     = useState(0);
  const [volume, setVolume]         = useState(0.8);
  const accent                      = ACCENT_MAP[context] || "#38BDF8";
  const fb                          = feedback?.[song?.id];

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !song?.preview_url) return;
    audio.src = song.preview_url;
    audio.volume = volume;
    audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    setProgress(0);
  }, [song]);

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) { audio.pause(); setPlaying(false); }
    else { audio.play(); setPlaying(true); }
  };

  const onTimeUpdate = () => {
    const audio = audioRef.current;
    if (!audio || !audio.duration) return;
    setProgress(audio.currentTime);
    setDuration(audio.duration);
  };

  const seek = (e) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = parseFloat(e.target.value);
    setProgress(audio.currentTime);
  };

  const changeVolume = (e) => {
    const v = parseFloat(e.target.value);
    setVolume(v);
    if (audioRef.current) audioRef.current.volume = v;
  };

  const handleNext = () => {
    if (!queue || queue.length === 0) { onNext?.(); return; }
    const idx  = queue.findIndex(s => s.id === song?.id);
    const next = queue[idx + 1] || queue[0];
    if (next?.preview_url) onNext?.(next);
  };

  const handlePrev = () => {
    if (!queue || queue.length === 0) return;
    const idx  = queue.findIndex(s => s.id === song?.id);
    const prev = queue[idx - 1] || queue[queue.length - 1];
    if (prev?.preview_url) onNext?.(prev);
  };

  if (!song) {
    return (
      <footer className="player player--idle">
        <p className="player__idle-msg">◈ SonicAI — Pick a vibe to start listening</p>
      </footer>
    );
  }

  const pct = duration ? (progress / duration) * 100 : 0;

  return (
    <footer className="player" style={{ "--accent": accent }}>
      <audio
        ref={audioRef}
        onTimeUpdate={onTimeUpdate}
        onLoadedMetadata={onTimeUpdate}
        onEnded={() => { setPlaying(false); handleNext(); }}
      />

      <div className="player__info">
        {song.image
          ? <img src={song.image} alt={song.name} className="player__thumb" />
          : <div className="player__thumb player__thumb--blank" />
        }
        <div className="player__meta">
          <p className="player__title">{song.name}</p>
          <p className="player__artist">{song.artist}</p>
        </div>
        {onFeedback && (
          <div className="player__feedback">
            <button
              className={`player__fb-btn ${fb === "like" ? "player__fb-btn--liked" : ""}`}
              onClick={() => onFeedback(song.id, fb === "like" ? null : "like", song)}
              title="Like"
            >♥</button>
            <button
              className={`player__fb-btn ${fb === "dislike" ? "player__fb-btn--disliked" : ""}`}
              onClick={() => onFeedback(song.id, fb === "dislike" ? null : "dislike", song)}
              title="Dislike"
            >✕</button>
          </div>
        )}
      </div>

      <div className="player__controls">
        <div className="player__btns">
          <button className="ctrl-btn" onClick={handlePrev}>⏮</button>
          <button className="ctrl-btn ctrl-btn--play" onClick={toggle}>
            {playing ? "⏸" : "▶"}
          </button>
          <button className="ctrl-btn" onClick={handleNext}>⏭</button>
        </div>
        <div className="player__progress-row">
          <span className="player__time">{fmt(progress)}</span>
          <input
            type="range" min={0} max={duration || 30} step={0.1}
            value={progress} onChange={seek}
            className="player__seek"
            style={{ background: `linear-gradient(to right, var(--accent) ${pct}%, #333 ${pct}%)` }}
          />
          <span className="player__time">{fmt(duration || 30)}</span>
        </div>
      </div>

      <div className="player__volume-wrap">
        <span className="vol-icon">🔊</span>
        <input
          type="range" min={0} max={1} step={0.02}
          value={volume} onChange={changeVolume}
          className="player__volume"
          style={{ background: `linear-gradient(to right, var(--accent) ${volume*100}%, #333 ${volume*100}%)` }}
        />
      </div>
    </footer>
  );
}