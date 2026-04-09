import { useState } from "react";

function fmt(ms) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function FeatureBar({ label, value, color }) {
  return (
    <div className="feat-bar">
      <span className="feat-label">{label}</span>
      <div className="feat-track">
        <div className="feat-fill" style={{ width: `${Math.round((value||0)*100)}%`, background: color }} />
      </div>
      <span className="feat-val">{Math.round((value||0)*100)}</span>
    </div>
  );
}

function SongCard({ song, isCurrent, feedback, playlists, onPlay, onSimilar, onFeedback, onAddToPlaylist, accentColor }) {
  const fb = feedback[song.id];
  const [showPlaylists, setShowPlaylists] = useState(false);
  const customPlaylists = (playlists || []).filter(p => !p.is_liked_playlist);

  return (
    <div className={`song-card ${isCurrent ? "song-card--playing" : ""}`}>
      <div className="song-card__art" onClick={() => onPlay(song)}>
        {song.image
          ? <img src={song.image} alt={song.name} />
          : <div className="art-blank" />
        }
        <div className="art-overlay">
          {isCurrent ? <span className="playing-bars">▮▮</span> : <span className="play-btn">▶</span>}
        </div>
      </div>

      <div className="song-card__body">
        <p className="song-name">{song.name}</p>
        <p className="song-artist">{song.artist}</p>

        <div className="song-features">
          <FeatureBar label="Energy" value={song.energy}       color={accentColor} />
          <FeatureBar label="Mood"   value={song.valence}      color={accentColor} />
          <FeatureBar label="Dance"  value={song.danceability} color={accentColor} />
        </div>

        <div className="song-card__footer">
          <span className="song-duration">{fmt(song.duration_ms)}</span>
          <div className="song-actions">
            <button
              className={`btn-fb ${fb === "like" ? "btn-fb--liked" : ""}`}
              onClick={() => onFeedback(song.id, fb === "like" ? null : "like", song)}
              title="Like"
            >♥</button>
            <button
              className={`btn-fb ${fb === "dislike" ? "btn-fb--disliked" : ""}`}
              onClick={() => onFeedback(song.id, fb === "dislike" ? null : "dislike", song)}
              title="Dislike"
            >✕</button>
            <button className="btn-similar" onClick={() => onSimilar(song)}>≈</button>

            {customPlaylists.length > 0 && (
              <div className="playlist-add-wrap">
                <button
                  className="btn-add"
                  onClick={() => setShowPlaylists(!showPlaylists)}
                  title="Add to playlist"
                >+</button>
                {showPlaylists && (
                  <div className="playlist-dropdown">
                    {customPlaylists.map(pl => (
                      <button
                        key={pl.id}
                        className="playlist-dropdown-item"
                        onClick={() => { onAddToPlaylist(pl.id, song); setShowPlaylists(false); }}
                      >
                        ♪ {pl.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {song.spotify_url && (
              <a href={song.spotify_url} target="_blank" rel="noreferrer" className="btn-open">↗</a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

const ACCENT_MAP = {
  morning:   "#FCD34D",
  afternoon: "#F59E0B",
  evening:   "#F97316",
  night:     "#818CF8",
  workout:   "#34D399",
  party:     "#F472B6",
};

export default function SongGrid({ songs, loading, context, currentSong, feedback, playlists, onPlay, onSimilar, onFeedback, onAddToPlaylist }) {
  const accent = ACCENT_MAP[context] || "#38BDF8";

  if (loading) {
    return (
      <div className="song-grid">
        {Array(12).fill(0).map((_, i) => (
          <div key={i} className="skeleton-card">
            <div className="skeleton-art" />
            <div className="skeleton-lines">
              <div className="skeleton-line skeleton-line--wide" />
              <div className="skeleton-line" />
              <div className="skeleton-line skeleton-line--short" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (!songs.length) return <p className="empty-msg">No songs yet — pick a vibe!</p>;

  return (
    <div className="song-grid">
      {songs.map(song => (
        <SongCard
          key={song.id}
          song={song}
          isCurrent={currentSong?.id === song.id}
          feedback={feedback}
          playlists={playlists}
          onPlay={onPlay}
          onSimilar={onSimilar}
          onFeedback={onFeedback}
          onAddToPlaylist={onAddToPlaylist}
          accentColor={accent}
        />
      ))}
    </div>
  );
}