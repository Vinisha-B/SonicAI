import { useState, useCallback, useEffect, useRef } from "react";
import Sidebar, { getAutoContext } from "./components/Sidebar.jsx";
import SongGrid from "./components/SongGrid.jsx";
import Player from "./components/Player.jsx";
import SearchBar from "./components/SearchBar.jsx";
import MLPanel from "./components/MLPanel.jsx";
import PlaylistView from "./components/PlaylistView.jsx";
import "./index.css";

const API      = "http://localhost:8000";
const USER_ID  = "user_vinisha";

const CONTEXT_COLORS = {
  morning:   "#FCD34D",
  afternoon: "#F59E0B",
  evening:   "#F97316",
  night:     "#818CF8",
  workout:   "#34D399",
  party:     "#F472B6",
};

export default function App() {
  const [context, setContext]           = useState(getAutoContext());
  const [songs, setSongs]               = useState([]);
  const [loading, setLoading]           = useState(false);
  const [error, setError]               = useState("");
  const [currentSong, setCurrentSong]   = useState(null);
  const [currentContext, setCurrentContext] = useState(getAutoContext());
  const [queue, setQueue]               = useState([]);
  const [feedback, setFeedback]         = useState({});
  const [metrics, setMetrics]           = useState(null);
  const [userProfile, setUserProfile]   = useState(null);
  const [showML, setShowML]             = useState(false);
  const [playlists, setPlaylists]       = useState([]);
  const [activePlaylist, setActivePlaylist] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState("");

  // ── Fetch recommendations ───────────────────────────────────
  const fetchRecs = useCallback(async (ctx, seedId = null) => {
    setLoading(true);
    setError("");
    setActivePlaylist(null);
    try {
      const params = new URLSearchParams({ context: ctx, limit: 12, user_id: USER_ID });
      if (seedId) params.append("song_id", seedId);
      const res  = await fetch(`${API}/recommendations?${params}`);
      if (!res.ok) throw new Error("API error");
      const data = await res.json();
      setSongs(data.songs);
      setQueue(data.songs);
      setMetrics(data.metrics);
    } catch {
      setError("Cannot reach backend. Make sure Terminal 1 is running uvicorn.");
    } finally {
      setLoading(false);
    }
  }, []);

  // ── Fetch playlists ─────────────────────────────────────────
  const fetchPlaylists = useCallback(async () => {
    try {
      const res  = await fetch(`${API}/playlists/${USER_ID}`);
      const data = await res.json();
      setPlaylists(data.playlists || []);
    } catch {}
  }, []);

  const fetchProfile = useCallback(async () => {
    try {
      const res  = await fetch(`${API}/user/${USER_ID}/profile`);
      const data = await res.json();
      setUserProfile(data);
    } catch {}
  }, []);

  useEffect(() => {
    fetchRecs(context);
    fetchPlaylists();
  }, [context]);

  // ── Play song ───────────────────────────────────────────────
  const playSong = (song, ctx) => {
    if (!song?.preview_url) { alert("No 30s preview available."); return; }
    setCurrentSong(song);
    if (ctx) setCurrentContext(ctx);
  };

  const playNext = (specificSong) => {
    if (specificSong) { playSong(specificSong); return; }
    if (!currentSong || queue.length === 0) return;
    const idx  = queue.findIndex(s => s.id === currentSong.id);
    const next = queue[idx + 1] || queue[0];
    if (next?.preview_url) playSong(next);
  };

  // ── Feedback + auto-save to liked playlist ──────────────────
  const sendFeedback = async (songId, action, songData) => {
    if (!action) {
      setFeedback(prev => { const n = {...prev}; delete n[songId]; return n; });
    } else {
      setFeedback(prev => ({ ...prev, [songId]: action }));
    }
    await fetch(`${API}/feedback`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({
        song_id:   songId,
        action:    action || "dislike",
        user_id:   USER_ID,
        context,
        song_data: action === "like" ? songData : null,
      }),
    }).catch(() => {});
    fetchPlaylists();
    fetchProfile();
  };

  // ── Add to custom playlist ──────────────────────────────────
  const addToPlaylist = async (playlistId, song) => {
    await fetch(`${API}/playlists/add-song`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ user_id: USER_ID, playlist_id: playlistId, song }),
    }).catch(() => {});
    fetchPlaylists();
  };

  // ── Create playlist ─────────────────────────────────────────
  const createPlaylist = async () => {
    if (!newPlaylistName.trim()) return;
    await fetch(`${API}/playlists`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ user_id: USER_ID, name: newPlaylistName.trim() }),
    }).catch(() => {});
    setNewPlaylistName("");
    setShowCreateModal(false);
    fetchPlaylists();
  };

  // ── Delete playlist ─────────────────────────────────────────
  const deletePlaylist = async (playlistId) => {
    await fetch(`${API}/playlists/${USER_ID}/${playlistId}`, { method: "DELETE" })
      .catch(() => {});
    if (activePlaylist?.id === playlistId) setActivePlaylist(null);
    fetchPlaylists();
  };

  const findSimilar = (song) => { fetchRecs(context, song.id); };

  const accent = CONTEXT_COLORS[currentContext] || "#38BDF8";

  return (
    <div className="app-shell">
      <Sidebar
        context={context}
        onContext={(ctx) => { setContext(ctx); setCurrentContext(ctx); }}
        playlists={playlists}
        onPlaylist={(pl) => {
          setActivePlaylist(pl);
          setQueue(pl.songs || []);
          setSongs(pl.songs || []);
        }}
        activePlaylist={activePlaylist}
        onCreatePlaylist={() => setShowCreateModal(true)}
      />

      <div className="main-area">
        <header className="topbar">
          <div className="brand">
            <span className="brand-wave" style={{ color: accent }}>◈</span>
            <span className="brand-name">SonicAI</span>
            <span className="brand-version">v5.0</span>
          </div>
          <div className="topbar-right">
            <button
              className={`ml-toggle ${showML ? "ml-toggle--active" : ""}`}
              onClick={() => { setShowML(!showML); fetchProfile(); }}
            >
              ML Insights
            </button>
            <SearchBar api={API} onPlay={(song) => playSong(song, context)} />
          </div>
        </header>

        <div className="content-scroll">
          {error && <div className="error-banner">{error}</div>}

          {showML && (
            <MLPanel
              metrics={metrics}
              userProfile={userProfile}
              onClose={() => setShowML(false)}
            />
          )}

          {activePlaylist ? (
            <PlaylistView
              playlist={activePlaylist}
              currentSong={currentSong}
              feedback={feedback}
              playlists={playlists}
              onPlay={(song) => { playSong(song, context); setQueue(activePlaylist.songs); }}
              onFeedback={sendFeedback}
              onDelete={() => deletePlaylist(activePlaylist.id)}
              onAddToPlaylist={addToPlaylist}
            />
          ) : (
            <SongGrid
              songs={songs}
              loading={loading}
              context={context}
              currentSong={currentSong}
              feedback={feedback}
              playlists={playlists}
              onPlay={(song) => playSong(song, context)}
              onSimilar={findSimilar}
              onFeedback={sendFeedback}
              onAddToPlaylist={addToPlaylist}
            />
          )}
        </div>
      </div>

      <Player
        song={currentSong}
        context={currentContext}
        queue={queue}
        feedback={feedback}
        onFeedback={sendFeedback}
        onNext={(song) => playNext(song)}
        onEnded={() => playNext()}
      />

      {/* Create Playlist Modal */}
      {showCreateModal && (
        <div className="modal-overlay" onClick={() => setShowCreateModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <p className="modal-title">New Playlist</p>
            <input
              className="modal-input"
              placeholder="Playlist name..."
              value={newPlaylistName}
              onChange={e => setNewPlaylistName(e.target.value)}
              onKeyDown={e => e.key === "Enter" && createPlaylist()}
              autoFocus
            />
            <div className="modal-btns">
              <button className="modal-btn modal-btn--cancel" onClick={() => setShowCreateModal(false)}>Cancel</button>
              <button className="modal-btn modal-btn--create" onClick={createPlaylist}>Create</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}