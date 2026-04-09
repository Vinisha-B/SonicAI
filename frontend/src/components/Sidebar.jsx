const TIME_CONTEXTS = [
  { key: "morning",   icon: "🌅", label: "Morning",   desc: "Calm focus",       time: "6am–12pm" },
  { key: "afternoon", icon: "☀️",  label: "Afternoon", desc: "Upbeat productive", time: "12pm–5pm" },
  { key: "evening",   icon: "🌆", label: "Evening",   desc: "Wind down",         time: "5pm–9pm"  },
  { key: "night",     icon: "🌙", label: "Night",     desc: "Soothing relax",    time: "9pm–6am"  },
];

const ACTIVITY_CONTEXTS = [
  { key: "workout", icon: "💪", label: "Workout", desc: "High energy"  },
  { key: "party",   icon: "🎉", label: "Party",   desc: "Dance & hype" },
];

function getAutoContext() {
  const h = new Date().getHours();
  if (h >= 6  && h < 12) return "morning";
  if (h >= 12 && h < 17) return "afternoon";
  if (h >= 17 && h < 21) return "evening";
  return "night";
}

export { getAutoContext };

export default function Sidebar({ context, onContext, playlists, onPlaylist, activePlaylist, onCreatePlaylist }) {
  const auto = getAutoContext();

  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <span className="logo-mark">◈</span>
        <span className="logo-text">SonicAI</span>
      </div>

      <nav className="sidebar-nav">
        <div className="nav-group">
          <p className="nav-group-label">Time of Day</p>
          {TIME_CONTEXTS.map(item => (
            <button
              key={item.key}
              className={`nav-btn ${context === item.key && !activePlaylist ? "nav-btn--active" : ""}`}
              onClick={() => onContext(item.key)}
            >
              <span className="nav-icon">{item.icon}</span>
              <div className="nav-text">
                <span className="nav-label-text">
                  {item.label}
                  {item.key === auto && <span className="nav-auto-badge">Now</span>}
                </span>
                <span className="nav-desc">{item.desc}</span>
              </div>
            </button>
          ))}
        </div>

        <div className="nav-group">
          <p className="nav-group-label">Activity</p>
          {ACTIVITY_CONTEXTS.map(item => (
            <button
              key={item.key}
              className={`nav-btn ${context === item.key && !activePlaylist ? "nav-btn--active" : ""}`}
              onClick={() => onContext(item.key)}
            >
              <span className="nav-icon">{item.icon}</span>
              <div className="nav-text">
                <span className="nav-label-text">{item.label}</span>
                <span className="nav-desc">{item.desc}</span>
              </div>
            </button>
          ))}
        </div>

        <div className="nav-group">
          <div className="nav-group-header">
            <p className="nav-group-label">Playlists</p>
            <button className="nav-create-btn" onClick={onCreatePlaylist} title="New playlist">+</button>
          </div>
          {playlists.map(pl => (
            <button
              key={pl.id}
              className={`nav-btn ${activePlaylist?.id === pl.id ? "nav-btn--active" : ""}`}
              onClick={() => onPlaylist(pl)}
            >
              <span className="nav-icon">{pl.is_liked_playlist ? "♥" : "♪"}</span>
              <div className="nav-text">
                <span className="nav-label-text">{pl.name}</span>
                <span className="nav-desc">{pl.songs?.length || 0} songs</span>
              </div>
            </button>
          ))}
        </div>
      </nav>

      <div className="sidebar-ml-badge">
        <p className="ml-title">ML Engine</p>
        <p className="ml-line">KNN · Cosine Similarity</p>
        <p className="ml-line">SVD · Collaborative Filter</p>
        <p className="ml-line">ReccoBeats Audio Features</p>
      </div>
    </aside>
  );
}