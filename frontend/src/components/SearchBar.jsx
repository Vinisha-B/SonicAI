import { useState, useRef } from "react";

export default function SearchBar({ api, onPlay }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const timerRef = useRef(null);

  const handleChange = (val) => {
    setQ(val);
    clearTimeout(timerRef.current);
    if (!val.trim()) { setResults([]); return; }
    setLoading(true);
    timerRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`${api}/search?q=${encodeURIComponent(val)}`);
        const data = await res.json();
        setResults(data.results || []);
      } finally { setLoading(false); }
    }, 380);
  };

  const pick = (song) => {
    onPlay(song);
    setQ("");
    setResults([]);
  };

  return (
    <div className="searchbar">
      <div className="searchbar__inner">
        <span className="searchbar__icon">⊕</span>
        <input
          className="searchbar__input"
          placeholder="Search songs or artists…"
          value={q}
          onChange={e => handleChange(e.target.value)}
        />
        {loading && <span className="searchbar__spin">↻</span>}
      </div>
      {results.length > 0 && (
        <div className="searchbar__dropdown">
          {results.map(s => (
            <button key={s.id} className="search-result" onClick={() => pick(s)}>
              {s.image
                ? <img src={s.image} alt="" className="search-result__img" />
                : <div className="search-result__img search-result__img--blank" />
              }
              <div className="search-result__meta">
                <span className="search-result__name">{s.name}</span>
                <span className="search-result__artist">{s.artist}</span>
              </div>
              {s.preview_url && <span className="search-result__play">▶</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}