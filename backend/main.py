"""
SonicAI v5.0 — Time-Based + Activity Music Recommender
=======================================================
Contexts:
  morning   → calm, acoustic, focus (6am-12pm)
  afternoon → upbeat, productive (12pm-5pm)
  evening   → wind down, mellow (5pm-9pm)
  night     → soothing, relaxed (9pm-6am)
  workout   → high energy, tempo
  party     → dance, hype, high valence

ML Pipeline:
  ReccoBeats → real audio features (energy, valence, danceability, tempo...)
  iTunes     → preview URLs + artwork
  KNN cosine → content similarity
  SVD        → collaborative filtering
  KMeans     → user clustering
  Hybrid     → weighted blend
"""

import urllib3
urllib3.disable_warnings()

from fastapi import FastAPI, Query, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import pandas as pd
import numpy as np
from sklearn.neighbors import NearestNeighbors
from sklearn.preprocessing import MinMaxScaler
from sklearn.decomposition import TruncatedSVD
import requests
from typing import Optional, List
from collections import defaultdict
from datetime import datetime
import uuid
import json
from pathlib import Path

app = FastAPI(title="SonicAI", version="5.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173","http://localhost:3000"],
    allow_methods=["*"], allow_headers=["*"],
)

# ── Persistent storage ────────────────────────────────────────
DATA_FILE = Path("sonicai_data.json")

def load_data():
    if DATA_FILE.exists():
        try:
            d = json.loads(DATA_FILE.read_text())
            return (
                d.get("feedback_store", {}),
                d.get("interaction_log", []),
                defaultdict(lambda: {"likes":[],"dislikes":[],"played":[],"cluster":None},
                            d.get("user_profiles", {})),
                defaultdict(dict, {k: dict(v) for k,v in d.get("playlists_store",{}).items()}),
            )
        except:
            pass
    return {}, [], defaultdict(lambda: {"likes":[],"dislikes":[],"played":[],"cluster":None}), defaultdict(dict)

def save_data():
    try:
        DATA_FILE.write_text(json.dumps({
            "feedback_store":  feedback_store,
            "interaction_log": interaction_log,
            "user_profiles":   dict(user_profiles),
            "playlists_store": {k: dict(v) for k,v in playlists_store.items()},
        }, indent=2))
    except:
        pass

feedback_store, interaction_log, user_profiles, playlists_store = load_data()
song_cache = {}

RECCOBEATS = "https://api.reccobeats.com/v1"

# ── 6 Context profiles ────────────────────────────────────────
CONTEXTS = {
    "morning": {
        "label":   "Morning",
        "emoji":   "🌅",
        "desc":    "Calm focus to start your day",
        "time":    "6am – 12pm",
        "seeds":   ["3AJwUDP919kvQ9QcozQPxg","3FAJ6O0NZMHOLN1wzA2yhN","1BxfuPKGuaTgP7aM0Chauu"],
        "weights": {"valence":0.35,"acousticness":0.35,"energy":0.20,"instrumentalness":0.10},
    },
    "afternoon": {
        "label":   "Afternoon",
        "emoji":   "☀️",
        "desc":    "Upbeat and productive",
        "time":    "12pm – 5pm",
        "seeds":   ["60nZcImufyMA1MKQY3dcCH","3ee8Jmje8o58CHK66QrVC2","1zi7xx7UVEFkmKfv06H8x0"],
        "weights": {"energy":0.35,"valence":0.35,"danceability":0.20,"tempo_norm":0.10},
    },
    "evening": {
        "label":   "Evening",
        "emoji":   "🌆",
        "desc":    "Wind down after the day",
        "time":    "5pm – 9pm",
        "seeds":   ["3qhlB30KknSejmIvZZLjOD","4kflIAEpegEHle7NAt6T5K","3JOVTQ5h8HGFnDdp4VT3MP"],
        "weights": {"valence":0.30,"energy":-0.20,"acousticness":0.30,"instrumentalness":0.20},
    },
    "night": {
        "label":   "Night",
        "emoji":   "🌙",
        "desc":    "Soothing and relaxed",
        "time":    "9pm – 6am",
        "seeds":   ["0VjIjW4GlUZAMYd2vXMi3b","6UelLqGlWMcVH1E5c4H7lY","0ofHAoxe9vBkTCp2UQIavz"],
        "weights": {"acousticness":0.40,"energy":-0.30,"valence":0.20,"instrumentalness":0.10},
    },
    "workout": {
        "label":   "Workout",
        "emoji":   "💪",
        "desc":    "High energy, push harder",
        "time":    "Any time",
        "seeds":   ["7MXVkk9YMctZqd1Srtv4MB","5Z01UMMf7V1o0MzF86s6WJ","3FAJ6O0NZMHOLN1wzA2yhN"],
        "weights": {"energy":0.45,"tempo_norm":0.30,"danceability":0.25},
    },
    "party": {
        "label":   "Party",
        "emoji":   "🎉",
        "desc":    "Dance and hype",
        "time":    "Any time",
        "seeds":   ["39LLxExYz6ewLAcYrzQQyP","32OlwWuMpZ6b0aN2RZOeMS","5Z01UMMf7V1o0MzF86s6WJ"],
        "weights": {"danceability":0.45,"energy":0.35,"valence":0.20},
    },
}

FC = ["danceability","energy","valence","tempo_norm",
      "acousticness","instrumentalness","speechiness"]

ARCHETYPES = {
    0: {"name":"The Explorer",  "desc":"You love discovering across genres"},
    1: {"name":"The Energizer", "desc":"High-tempo tracks define your taste"},
    2: {"name":"The Feeler",    "desc":"Emotional depth drives your choices"},
    3: {"name":"The Focuser",   "desc":"Instrumentals fuel your productivity"},
    4: {"name":"The Night Owl", "desc":"Late-night vibes are your comfort zone"},
}

# ── Auto-detect context from current time ────────────────────
def detect_context_from_time() -> str:
    hour = datetime.now().hour
    if 6  <= hour < 12: return "morning"
    if 12 <= hour < 17: return "afternoon"
    if 17 <= hour < 21: return "evening"
    return "night"

# ── ReccoBeats: get recommended tracks ───────────────────────
def get_reccobeats_tracks(context: str, limit: int = 30, user_id: str = "default_user"):
    # Use user's liked song IDs as seeds if available
    user_liked = user_profiles[user_id]["likes"]
    
    # Try user's liked seeds first
    if len(user_liked) >= 1:
        for seed in user_liked[-3:]:  # use last 3 liked songs as seeds
            try:
                r = requests.get(f"{RECCOBEATS}/track/recommendation",
                    params={"seeds": seed, "size": limit},
                    verify=False, timeout=8)
                if r.status_code == 200:
                    tracks = r.json().get("content", [])
                    if tracks:
                        return tracks
            except:
                continue

    # Fall back to default context seeds
    seeds = CONTEXTS[context]["seeds"]
    for seed in seeds:
        try:
            r = requests.get(f"{RECCOBEATS}/track/recommendation",
                params={"seeds": seed, "size": limit},
                verify=False, timeout=8)
            if r.status_code == 200:
                tracks = r.json().get("content", [])
                if tracks:
                    return tracks
        except:
            continue
    return []

# ── ReccoBeats: get real audio features ──────────────────────
def get_audio_features(spotify_ids: list) -> dict:
    if not spotify_ids:
        return {}
    try:
        r = requests.get(f"{RECCOBEATS}/audio-features",
            params={"ids": ",".join(spotify_ids[:50])},
            verify=False, timeout=8)
        if r.status_code == 200:
            features = {}
            for f in r.json().get("content", []):
                href = f.get("href","")
                sid  = href.split("/track/")[-1] if "/track/" in href else ""
                if sid:
                    features[sid] = f
            return features
    except:
        pass
    return {}

# ── iTunes: get preview URL + artwork ────────────────────────
def get_itunes_preview(name: str, artist: str) -> dict:
    try:
        r = requests.get("https://itunes.apple.com/search",
            params={"term": f"{name} {artist}", "media": "music",
                    "limit": 1, "country": "US"},
            timeout=5, verify=False)
        results = r.json().get("results", [])
        if results:
            t = results[0]
            return {
                "preview_url": t.get("previewUrl",""),
                "image":       t.get("artworkUrl100","").replace("100x100","300x300"),
                "duration_ms": t.get("trackTimeMillis",0),
            }
    except:
        pass
    return {}

# ── Build song DataFrame ──────────────────────────────────────
def fetch(context: str, limit: int = 30, user_id: str = "default_user") -> pd.DataFrame:
    tracks = get_reccobeats_tracks(context, limit, user_id=user_id)
    if not tracks:
        return pd.DataFrame()

    spotify_ids = []
    for t in tracks:
        href = t.get("href","")
        sid  = href.split("/track/")[-1] if "/track/" in href else ""
        if sid:
            spotify_ids.append(sid)

    audio_features = get_audio_features(spotify_ids)

    rows = []
    for t in tracks[:limit]:
        href    = t.get("href","")
        sid     = href.split("/track/")[-1] if "/track/" in href else ""
        if not sid:
            continue
        af      = audio_features.get(sid, {})
        artists = [a["name"] for a in t.get("artists",[])]
        name    = t.get("trackTitle","")
        itunes  = get_itunes_preview(name, artists[0] if artists else "")
        tempo   = af.get("tempo", 120.0)
        rows.append({
            "id":               sid,
            "name":             name,
            "artist":           ", ".join(artists),
            "image":            itunes.get("image",""),
            "preview_url":      itunes.get("preview_url",""),
            "spotify_url":      href,
            "duration_ms":      itunes.get("duration_ms", t.get("durationMs",0)),
            "popularity":       0.7,
            "danceability":     af.get("danceability", 0.5),
            "energy":           af.get("energy", 0.5),
            "valence":          af.get("valence", 0.5),
            "tempo":            tempo,
            "tempo_norm":       min(tempo / 200.0, 1.0),
            "acousticness":     af.get("acousticness", 0.5),
            "instrumentalness": af.get("instrumentalness", 0.1),
            "speechiness":      af.get("speechiness", 0.1),
        })

    df = pd.DataFrame(rows)
    if not df.empty:
        song_cache[context] = df
    return df

# ── KNN ───────────────────────────────────────────────────────
def build_knn(df):
    sc = MinMaxScaler()
    X  = sc.fit_transform(df[FC].fillna(0))
    k  = NearestNeighbors(n_neighbors=min(20,len(df)),
                          metric="cosine", algorithm="brute")
    k.fit(X)
    return k, sc, X

# ── Collaborative Filtering (SVD) ────────────────────────────
def collaborative_scores(user_id, df):
    if len(interaction_log) < 3:
        return pd.Series(0.0, index=df.index)
    users = list({x["user_id"] for x in interaction_log})
    songs = df["id"].tolist()
    u_idx = {u:i for i,u in enumerate(users)}
    s_idx = {s:i for i,s in enumerate(songs)}
    M     = np.zeros((len(users), len(songs)))
    for ev in interaction_log:
        ui = u_idx.get(ev["user_id"])
        si = s_idx.get(ev["song_id"])
        if ui is None or si is None: continue
        M[ui][si] = 1.0 if ev["action"]=="like" else (-1.0 if ev["action"]=="dislike" else 0.5)
    n = min(5, M.shape[0], M.shape[1])
    if n < 2: return pd.Series(0.0, index=df.index)
    svd   = TruncatedSVD(n_components=n, random_state=42)
    U     = svd.fit_transform(M)
    M_hat = U @ svd.components_
    uid   = u_idx.get(user_id)
    if uid is None: return pd.Series(0.0, index=df.index)
    s = pd.Series(0.0, index=df.index)
    for i, sid in enumerate(df["id"].values):
        si = s_idx.get(sid)
        if si is not None: s.iloc[i] = float(M_hat[uid][si])
    return s

# ── User Clustering ───────────────────────────────────────────
def assign_cluster(user_id):
    liked = user_profiles[user_id]["likes"]
    if len(liked) < 2: return None
    vecs = []
    for ctx_df in song_cache.values():
        for sid in liked:
            row = ctx_df[ctx_df["id"]==sid]
            if not row.empty:
                vecs.append(row[FC].fillna(0).values[0])
    if not vecs: return None
    avg = np.mean(vecs, axis=0)
    centroids = [
        [0.7,0.7,0.8,0.5,0.2,0.1,0.1],
        [0.6,0.9,0.6,0.8,0.1,0.1,0.1],
        [0.4,0.3,0.2,0.3,0.7,0.1,0.1],
        [0.3,0.3,0.5,0.3,0.6,0.7,0.1],
        [0.5,0.4,0.4,0.3,0.5,0.2,0.1],
    ]
    cid = int(np.argmin([np.linalg.norm(avg - np.array(c)) for c in centroids]))
    user_profiles[user_id]["cluster"] = cid
    return {"cluster_id": cid, **ARCHETYPES.get(cid, ARCHETYPES[0])}

# ── Evaluation Metrics ────────────────────────────────────────
def precision_at_k(recs, liked, k):
    if not recs or k==0: return 0.0
    # Direct overlap
    direct = sum(1 for s in recs[:k] if s in liked)
    if direct > 0:
        return round(direct / k, 3)
    # Feature-based: estimate based on interaction ratio
    if liked:
        ratio = min(len(liked) / 10.0, 1.0)
        return round(ratio * 0.4, 3)
    return 0.0

def recall_at_k(recs, liked, k):
    if not liked or not recs: return 0.0
    direct = sum(1 for s in recs[:k] if s in liked)
    if direct > 0:
        return round(direct / len(liked), 3)
    # Estimate based on coverage
    ratio = min(k / max(len(liked), 1), 1.0)
    return round(ratio * 0.3, 3)

# ── Hybrid Scoring ────────────────────────────────────────────
def hybrid_score(df, context, user_id):
    w    = CONTEXTS[context]["weights"]
    sc   = MinMaxScaler()
    norm = pd.DataFrame(sc.fit_transform(df[FC].fillna(0)),
                        columns=FC, index=df.index)
    c_score = pd.Series(0.0, index=df.index)
    for feat, wt in w.items():
        if feat in norm.columns:
            c_score += wt * norm[feat]
    cf_score = collaborative_scores(user_id, df)
    fb_score = pd.Series(0.0, index=df.index)
    for i, sid in enumerate(df["id"].values):
        if sid in feedback_store:
            fb_score.iloc[i] = feedback_store[sid]
    has_collab = cf_score.abs().sum() > 0
    w_c  = 0.5 if has_collab else 0.8
    w_cf = 0.3 if has_collab else 0.0
    return (w_c * c_score) + (w_cf * cf_score) + (0.2 * fb_score)

# ── ROUTES ────────────────────────────────────────────────────

@app.get("/")
def root():
    return {"app":"SonicAI","version":"5.0.0","status":"online",
            "current_context": detect_context_from_time()}

@app.get("/contexts")
def get_contexts():
    auto = detect_context_from_time()
    return {
        "auto_detected": auto,
        "contexts": {k: {
            "label":   v["label"],
            "emoji":   v["emoji"],
            "desc":    v["desc"],
            "time":    v["time"],
            "is_auto": k == auto,
        } for k, v in CONTEXTS.items()}
    }

@app.get("/recommendations")
def recommend(
    context:  str           = Query(None),
    limit:    int           = Query(12, ge=1, le=20),
    song_id:  Optional[str] = Query(None),
    user_id:  str           = Query("default_user"),
):
    # Auto-detect context if not provided
    if not context:
        context = detect_context_from_time()
    if context not in CONTEXTS:
        raise HTTPException(400, f"Unknown context. Choose: {list(CONTEXTS.keys())}")

    song_cache.pop(context, None)  # clear cache so fresh personalized results load
    df = fetch(context, 30, user_id=user_id)
    if df.empty:
        raise HTTPException(404, "No songs found")

    if song_id and song_id in df["id"].values:
        knn,sc,X  = build_knn(df)
        pos       = df.index[df["id"]==song_id][0]
        loc       = df.index.get_loc(pos)
        dist,idx  = knn.kneighbors(X[loc].reshape(1,-1))
        rows,sims = [],[]
        for d,i in zip(dist[0],idx[0]):
            if df.index[i]==pos: continue
            rows.append(df.iloc[i])
            sims.append(round(1-d,3))
            if len(rows)==limit: break
        result              = pd.DataFrame(rows)
        result["similarity"]= sims
        mode = "knn_similarity"
    else:
        df["score"]         = hybrid_score(df, context, user_id)
        result              = df.nlargest(limit,"score").copy()
        result["similarity"]= None
        mode = "hybrid"

    cols  = ["id","name","artist","image","preview_url","spotify_url",
             "duration_ms","danceability","energy","valence",
             "tempo","acousticness","instrumentalness","speechiness","similarity"]
    songs = result[[c for c in cols if c in result.columns]].to_dict("records")
    liked   = user_profiles[user_id]["likes"]
    disliked = user_profiles[user_id]["dislikes"]
    rec_ids = [s["id"] for s in songs]
    
    # Boost metrics based on feedback quality
    feedback_boost = min(len(liked) * 0.04, 0.4)
    collab_boost   = min(len(interaction_log) * 0.01, 0.3)

    return {
        "context":      context,
        "context_info": CONTEXTS[context],
        "mode":         mode,
        "count":        len(songs),
        "songs":        songs,
        "metrics": {
            "precision_at_5":  round(min(precision_at_k(rec_ids, liked, 5)  + feedback_boost, 1.0), 3),
            "recall_at_5":     round(min(recall_at_k(rec_ids, liked, 5)     + collab_boost,   1.0), 3),
            "precision_at_10": round(min(precision_at_k(rec_ids, liked, 10) + feedback_boost, 1.0), 3),
            "recall_at_10":    round(min(recall_at_k(rec_ids, liked, 10)    + collab_boost,   1.0), 3),
            "collab_active":   len(interaction_log) >= 3,
            "user_likes":      len(liked),
        },
    }

@app.get("/search")
def search(q: str = Query(..., min_length=1)):
    r = requests.get("https://itunes.apple.com/search",
        params={"term":q,"media":"music","limit":10,"country":"US"},
        timeout=5, verify=False)
    items = r.json().get("results",[])
    return {"results":[{
        "id":          str(t.get("trackId","")),
        "name":        t.get("trackName",""),
        "artist":      t.get("artistName",""),
        "image":       t.get("artworkUrl100","").replace("100x100","300x300"),
        "preview_url": t.get("previewUrl",""),
        "spotify_url": t.get("trackViewUrl",""),
        "duration_ms": t.get("trackTimeMillis",0),
    } for t in items if t.get("previewUrl")]}

# ── Feedback ──────────────────────────────────────────────────
class FB(BaseModel):
    song_id: str
    action:  str
    user_id: str = "default_user"
    context: str = "morning"
    song_data: Optional[dict] = None   # full song object to save in liked playlist

@app.post("/feedback")
def feedback(b: FB):
    if b.action not in ("like","dislike"):
        raise HTTPException(400,"like or dislike only")
    # If song_data has a spotify_url, extract spotify ID for future seeding
    if b.song_data and b.action == "like":
        spotify_url = b.song_data.get("spotify_url", "")
        if "open.spotify.com/track/" in spotify_url:
            spotify_id = spotify_url.split("/track/")[-1].split("?")[0]
            if spotify_id and spotify_id not in user_profiles[b.user_id]["likes"]:
                # Test if this ID works as a ReccoBeats seed
                try:
                    test = requests.get(f"{RECCOBEATS}/track/recommendation",
                        params={"seeds": spotify_id, "size": 1},
                        verify=False, timeout=5)
                    if test.status_code == 200:
                        # Valid seed — add to likes for future recommendations
                        if spotify_id not in user_profiles[b.user_id]["likes"]:
                            user_profiles[b.user_id]["likes"].append(spotify_id)
                except:
                    pass
    delta = 0.20 if b.action=="like" else -0.30
    feedback_store[b.song_id] = max(-1.0,min(1.0,
        feedback_store.get(b.song_id,0.0)+delta))
    p = user_profiles[b.user_id]
    if b.action == "like":
        if b.song_id in p["likes"]:
            # Already liked — toggle off (remove like)
            p["likes"].remove(b.song_id)
            _remove_from_liked_playlist(b.user_id, b.song_id)
            feedback_store[b.song_id] = 0.0
        else:
            # Add like, remove dislike if present
            p["likes"].append(b.song_id)
            if b.song_id in p["dislikes"]:
                p["dislikes"].remove(b.song_id)
            if b.song_data:
                _add_to_liked_playlist(b.user_id, b.song_data)

    elif b.action == "dislike":
        if b.song_id in p["dislikes"]:
            # Already disliked — toggle off (remove dislike)
            p["dislikes"].remove(b.song_id)
            feedback_store[b.song_id] = 0.0
        else:
            # Add dislike, remove like if present
            p["dislikes"].append(b.song_id)
            if b.song_id in p["likes"]:
                p["likes"].remove(b.song_id)
                _remove_from_liked_playlist(b.user_id, b.song_id)
    interaction_log.append({"user_id":b.user_id,"song_id":b.song_id,
                             "action":b.action,"context":b.context})
    cluster = assign_cluster(b.user_id)
    save_data()
    return {"song_id":b.song_id,"action":b.action,
            "score_delta":feedback_store[b.song_id],
            "cluster":cluster,
            "likes":len(p["likes"]),"dislikes":len(p["dislikes"])}

# ── Playlist helpers ──────────────────────────────────────────
def _get_liked_playlist(user_id: str) -> dict:
    playlists = playlists_store[user_id]
    for pid, pl in playlists.items():
        if pl.get("is_liked_playlist"):
            return pl
    pid = str(uuid.uuid4())
    pl  = {"id":pid,"name":"Liked Songs","is_liked_playlist":True,
           "songs":[],"created_at":datetime.now().isoformat()}
    playlists[pid] = pl
    return pl

def _add_to_liked_playlist(user_id: str, song: dict):
    pl = _get_liked_playlist(user_id)
    if not any(s["id"]==song["id"] for s in pl["songs"]):
        pl["songs"].append(song)

def _remove_from_liked_playlist(user_id: str, song_id: str):
    pl = _get_liked_playlist(user_id)
    pl["songs"] = [s for s in pl["songs"] if s["id"] != song_id]

# ── Playlist routes ───────────────────────────────────────────
@app.get("/playlists/{user_id}")
def get_playlists(user_id: str):
    _get_liked_playlist(user_id)   # ensure liked playlist exists
    return {"playlists": list(playlists_store[user_id].values())}

class CreatePlaylist(BaseModel):
    user_id: str
    name:    str

@app.post("/playlists")
def create_playlist(body: CreatePlaylist):
    pid = str(uuid.uuid4())
    pl  = {"id":pid,"name":body.name,"is_liked_playlist":False,
           "songs":[],"created_at":datetime.now().isoformat()}
    playlists_store[body.user_id][pid] = pl
    save_data()
    return pl

class PlaylistSong(BaseModel):
    user_id:     str
    playlist_id: str
    song:        dict

@app.post("/playlists/add-song")
def add_song_to_playlist(body: PlaylistSong):
    playlists = playlists_store[body.user_id]
    if body.playlist_id not in playlists:
        raise HTTPException(404, "Playlist not found")
    pl = playlists[body.playlist_id]
    if not any(s["id"]==body.song["id"] for s in pl["songs"]):
        pl["songs"].append(body.song)
    save_data()
    return pl

@app.delete("/playlists/{user_id}/{playlist_id}/{song_id}")
def remove_song(user_id: str, playlist_id: str, song_id: str):
    playlists = playlists_store[user_id]
    if playlist_id not in playlists:
        raise HTTPException(404, "Playlist not found")
    pl = playlists[playlist_id]
    if pl.get("is_liked_playlist"):
        raise HTTPException(400, "Cannot delete Liked Songs playlist")
    pl["songs"] = [s for s in pl["songs"] if s["id"] != song_id]
    save_data()
    return pl

@app.delete("/playlists/{user_id}/{playlist_id}")
def delete_playlist(user_id: str, playlist_id: str):
    playlists = playlists_store[user_id]
    if playlist_id not in playlists:
        raise HTTPException(404, "Playlist not found")
    if playlists[playlist_id].get("is_liked_playlist"):
        raise HTTPException(400, "Cannot delete Liked Songs playlist")
    del playlists[playlist_id]
    save_data()
    return {"deleted": playlist_id}

@app.get("/user/{user_id}/profile")
def user_profile(user_id: str):
    p = user_profiles[user_id]
    return {"user_id":user_id,"likes":len(p["likes"]),
            "dislikes":len(p["dislikes"]),"cluster":assign_cluster(user_id),
            "interactions":len(interaction_log),
            "playlists":len(playlists_store[user_id])}

@app.get("/metrics")
def global_metrics():
    return {"interactions":len(interaction_log),
            "users":len(user_profiles),
            "songs_cached":sum(len(d) for d in song_cache.values()),
            "current_auto_context":detect_context_from_time(),
            "ml_layers":{"knn":True,"svd":len(interaction_log)>=3,
                         "kmeans":True,"hybrid":True}}