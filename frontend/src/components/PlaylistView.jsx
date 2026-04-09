function fmt(ms) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export default function PlaylistView({ playlist, currentSong, feedback, playlists, onPlay, onFeedback, onDelete, onAddToPlaylist }) {
  const songs = playlist.songs || [];
  const fb    = feedback || {};

  return (
    <div className="playlist-view">
      <div className="playlist-view__header">
        <div className="playlist-view__icon">{playlist.is_liked_playlist ? "♥" : "♪"}</div>
        <div>
          <p className="playlist-view__name">{playlist.name}</p>
          <p className="playlist-view__count">{songs.length} songs</p>
        </div>
        {!playlist.is_liked_playlist && (
          <button className="playlist-delete-btn" onClick={onDelete} title="Delete playlist">Delete</button>
        )}
      </div>

      {songs.length === 0 ? (
        <div className="playlist-empty">
          <p>{playlist.is_liked_playlist ? "Like songs to add them here" : "Add songs to this playlist"}</p>
        </div>
      ) : (
        <div className="playlist-tracks">
          {songs.map((song, i) => (
            <div
              key={song.id}
              className={`playlist-track ${currentSong?.id === song.id ? "playlist-track--active" : ""}`}
              onClick={() => onPlay(song)}
            >
              <span className="track-num">{i + 1}</span>
              <img src={song.image} alt="" className="track-img" />
              <div className="track-info">
                <p className="track-name">{song.name}</p>
                <p className="track-artist">{song.artist}</p>
              </div>
              <span className="track-dur">{fmt(song.duration_ms)}</span>
              <div className="track-actions">
                <button
                  className={`btn-fb ${fb[song.id] === "like" ? "btn-fb--liked" : ""}`}
                  onClick={e => { e.stopPropagation(); onFeedback(song.id, fb[song.id]==="like" ? null : "like", song); }}
                >♥</button>
                {playlists.filter(p => !p.is_liked_playlist).map(pl => (
                  <button
                    key={pl.id}
                    className="btn-add-playlist"
                    onClick={e => { e.stopPropagation(); onAddToPlaylist(pl.id, song); }}
                    title={`Add to ${pl.name}`}
                  >+ {pl.name}</button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}