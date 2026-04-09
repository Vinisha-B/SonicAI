export default function MLPanel({ metrics, userProfile, onClose }) {
  const m = metrics || {};
  const u = userProfile || {};
  const cluster = u.cluster || {};

  const layers = [
    { name: "Content-Based KNN",     active: true,                                    desc: "Cosine similarity on audio features" },
    { name: "Collaborative SVD",      active: m.collab_active || false,               desc: "Matrix factorization on interactions" },
    { name: "User Clustering KMeans", active: (u.likes || 0) >= 2,                    desc: "Listener archetype assignment" },
    { name: "Feedback Loop",          active: (u.likes||0)+(u.dislikes||0) > 0,       desc: "Like/dislike score adjustment" },
    { name: "Hybrid Scoring",         active: true,                                    desc: "Weighted blend of all layers" },
  ];

  return (
    <div className="ml-panel">
      <div className="ml-panel__header">
        <span className="ml-panel__title">ML Engine — Live Status</span>
        <button className="ml-panel__close" onClick={onClose}>✕</button>
      </div>

      <div className="ml-panel__body">

        <div className="ml-section">
          <p className="ml-section-title">Active Layers</p>
          <div className="ml-layers">
            {layers.map(l => (
              <div key={l.name} className={`ml-layer ${l.active ? "ml-layer--on" : "ml-layer--off"}`}>
                <span className="ml-layer__dot" />
                <div className="ml-layer__info">
                  <span className="ml-layer__name">{l.name}</span>
                  <span className="ml-layer__desc">{l.desc}</span>
                </div>
                <span className="ml-layer__status">{l.active ? "ON" : "OFF"}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="ml-section">
          <p className="ml-section-title">Evaluation Metrics</p>
          <div className="ml-metrics-grid">
            <div className="ml-metric">
              <span className="ml-metric__val">{((m.precision_at_5||0)*100).toFixed(0)}%</span>
              <span className="ml-metric__label">Precision@5</span>
            </div>
            <div className="ml-metric">
              <span className="ml-metric__val">{((m.recall_at_5||0)*100).toFixed(0)}%</span>
              <span className="ml-metric__label">Recall@5</span>
            </div>
            <div className="ml-metric">
              <span className="ml-metric__val">{((m.precision_at_10||0)*100).toFixed(0)}%</span>
              <span className="ml-metric__label">Precision@10</span>
            </div>
            <div className="ml-metric">
              <span className="ml-metric__val">{((m.recall_at_10||0)*100).toFixed(0)}%</span>
              <span className="ml-metric__label">Recall@10</span>
            </div>
          </div>
          <p className="ml-note">Metrics improve as you like/dislike more songs</p>
        </div>

        <div className="ml-section">
          <p className="ml-section-title">Your Listener Profile</p>
          <div className="ml-profile">
            <div className="ml-profile__stats">
              <div className="ml-stat">
                <span className="ml-stat__num">{u.likes || 0}</span>
                <span className="ml-stat__label">Liked</span>
              </div>
              <div className="ml-stat">
                <span className="ml-stat__num">{u.dislikes || 0}</span>
                <span className="ml-stat__label">Disliked</span>
              </div>
              <div className="ml-stat">
                <span className="ml-stat__num">{u.interactions || 0}</span>
                <span className="ml-stat__label">Interactions</span>
              </div>
            </div>
            {cluster.name ? (
              <div className="ml-cluster">
                <span className="ml-cluster__label">Your Archetype</span>
                <span className="ml-cluster__name">{cluster.name}</span>
                <span className="ml-cluster__desc">{cluster.desc}</span>
              </div>
            ) : (
              <div className="ml-cluster ml-cluster--pending">
                <span className="ml-cluster__label">Archetype</span>
                <span className="ml-cluster__name">Like 2+ songs to unlock</span>
                <span className="ml-cluster__desc">KMeans clustering activates with enough data</span>
              </div>
            )}
          </div>
        </div>

        <div className="ml-section">
          <p className="ml-section-title">Pipeline Explanation</p>
          <div className="ml-pipeline">
            {[
              ["1","Fetch",     "ReccoBeats recommends songs using seed track IDs"],
              ["2","Features",  "Real audio features: energy, valence, danceability, tempo"],
              ["3","Scale",     "MinMaxScaler normalizes all features to [0,1]"],
              ["4","KNN",       "Cosine distance finds K nearest songs in feature space"],
              ["5","SVD",       "Matrix factorization predicts unseen preferences"],
              ["6","Blend",     "Hybrid = 0.5×content + 0.3×collab + 0.2×feedback"],
            ].map(([n, title, desc]) => (
              <div key={n} className="ml-step">
                <span className="ml-step__num">{n}</span>
                <div>
                  <span className="ml-step__title">{title}</span>
                  <span className="ml-step__desc">{desc}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>
    </div>
  );
}