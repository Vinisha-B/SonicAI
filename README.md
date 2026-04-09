# SonicAI — Complete Music Recommender

> KNN + Cosine Similarity · FastAPI · React · Spotify API

---

## Project Structure

```
SonicAI/
├── backend/
│   ├── main.py            ← FastAPI + full ML pipeline
│   ├── requirements.txt
│   ├── .env.example
│   └── .env               ← you create this (Step 2)
└── frontend/
    ├── src/
    │   ├── App.jsx              ← root component
    │   ├── index.css            ← dark theme styles
    │   ├── main.jsx             ← React entry point
    │   └── components/
    │       ├── Sidebar.jsx      ← mood/context navigation
    │       ├── SearchBar.jsx    ← live search
    │       ├── SongGrid.jsx     ← song cards + feedback
    │       └── Player.jsx       ← audio player
    ├── index.html
    ├── package.json
    └── vite.config.js
```

---

## Step 1 — Install Prerequisites (starting fresh)

### Python
- Download from https://www.python.org/downloads/
- During install: CHECK "Add Python to PATH"
- Verify: open terminal and type `python --version`

### Node.js
- Download LTS from https://nodejs.org/
- Verify: `node --version` and `npm --version`

---

## Step 2 — Get Spotify API Keys (free, 5 mins)

1. Go to https://developer.spotify.com/dashboard
2. Log in with your Spotify account (free account works)
3. Click **"Create app"**
4. Fill in:
   - App name: `SonicAI`
   - Redirect URI: `http://localhost:3000`
5. Click **Save**
6. Click **Settings** → copy **Client ID** and **Client Secret**
7. In the `backend/` folder, create a file called `.env`:

```
SPOTIFY_CLIENT_ID=paste_your_client_id_here
SPOTIFY_CLIENT_SECRET=paste_your_client_secret_here
```

---

## Step 3 — Run the Backend

```bash
# Go into backend folder
cd SonicAI/backend

# Create a virtual environment (isolates packages)
python -m venv venv

# Activate it
source venv/bin/activate          # Mac / Linux
venv\Scripts\activate             # Windows

# Install all packages
pip install -r requirements.txt

# Start the server
uvicorn main:app --reload
```

✅ Backend running at: http://localhost:8000
✅ Auto-generated API docs: http://localhost:8000/docs

---

## Step 4 — Run the Frontend

Open a NEW terminal window:

```bash
cd SonicAI/frontend
npm install
npm run dev
```

✅ App running at: http://localhost:5173

---

## Features

| Feature | How it works |
|---|---|
| Mood recommendations | Score songs by valence/energy/danceability weights |
| Workout / Sleep modes | Different feature weight sets per activity |
| Morning / Focus / Night | Time-of-day audio feature targets |
| Song search | Spotify Search API, live debounced |
| 30s song preview | HTML5 `<audio>` + Spotify preview URLs |
| Find similar songs | KNN cosine search from seed song vector |
| Like / Dislike | Stored in memory, boosts/reduces future scores |

---

## ML Pipeline — Whiteboard This End to End

### The 4-step pipeline (memorise this order)

```
Raw Data → Feature Extraction → Scaling → KNN → Ranked Results
```

### Step 1 — Raw Data
- Spotify Search API returns track metadata (name, artist, album, image, preview URL)
- One extra API call fetches **audio features** for each track

### Step 2 — Feature Extraction
Each song becomes a 7-number vector:

| Feature | Meaning | Range |
|---|---|---|
| danceability | How suitable for dancing | 0 → 1 |
| energy | Intensity and activity | 0 → 1 |
| valence | Musical positiveness (sad→happy) | 0 → 1 |
| acousticness | Acoustic confidence | 0 → 1 |
| instrumentalness | No vocals confidence | 0 → 1 |
| speechiness | Amount of spoken words | 0 → 1 |
| tempo_norm | BPM normalised to 0–1 (÷200) | 0 → 1 |

So "Happy" by Pharrell might look like: [0.83, 0.77, 0.96, 0.02, 0.0, 0.05, 0.62]

### Step 3 — Scaling (MinMaxScaler)
Even though most features are already 0–1, tempo in raw form is 60–200 BPM.
MinMaxScaler rescales every feature to exactly [0, 1] so no feature dominates.
Formula: `x_scaled = (x - min) / (max - min)`

### Step 4a — Mood Scoring (no seed song)
We compute a weighted sum score for each song:
`score = w1*valence + w2*energy + w3*danceability + w4*popularity`
Weights are different per context. Happy: valence=0.4, energy=0.3. Sleep: energy=-0.35.
Top-N songs by score are returned.

### Step 4b — KNN Similarity (seed song provided)
When user clicks "Find Similar":
1. Build feature matrix X (50 songs × 7 features)
2. Fit KNN with `metric='cosine'`, k=11
3. Get seed song's row from X
4. `knn.kneighbors(seed_vector)` → returns indices of 10 nearest songs
5. Return those songs (excluding the seed itself)

### Why Cosine over Euclidean?
Cosine similarity measures the **angle** between vectors, not their length.
A quiet acoustic song and a loud acoustic song point in the same direction —
cosine calls them similar. Euclidean would call them far apart because of magnitude.
In music, the pattern of features matters more than their raw values.

### Feedback Loop
Liked songs get +0.05 score boost in future requests.
Disliked songs get -0.07 score penalty.
Interview name: "lightweight online learning / implicit user signal."

---

## API Endpoints

| Method | URL | What it does |
|---|---|---|
| GET | `/` | Health check |
| GET | `/contexts` | All moods/contexts with metadata |
| GET | `/recommendations?context=happy&limit=12` | Browse by context |
| GET | `/recommendations?context=happy&song_id=xyz` | KNN similar songs |
| GET | `/search?q=adele` | Search Spotify |
| POST | `/feedback` | Send like/dislike `{"song_id":"x","action":"like"}` |
| GET | `/feedback/summary` | All stored feedback |

---

## Interview Q&A (practise these)

**Q: What ML model did you use?**
A: KNN — K Nearest Neighbours — with cosine similarity as the distance metric. Each song is a 7-dimensional feature vector from Spotify's audio analysis API. KNN finds the K songs whose vectors are closest to the seed song in angle.

**Q: Why KNN and not a neural network?**
A: KNN is interpretable, requires no training data from users, and works well with the high-quality features Spotify already provides. I can explain exactly why any song was recommended. Neural networks are a black box and need large datasets.

**Q: Why cosine similarity?**
A: It measures the angle between two vectors, not magnitude. Two acoustic songs — one quiet, one loud — have the same musical shape. Cosine calls them similar (small angle). Euclidean distance would call them far apart.

**Q: How does MinMaxScaler help?**
A: Tempo is 60–200 BPM while other features are 0–1. Without scaling, tempo would dominate the distance calculation. MinMaxScaler puts every feature on the same [0,1] scale so each feature contributes equally.

**Q: How do you handle the cold start problem?**
A: New users get context-based recommendations using Spotify's audio feature targets. No user history needed. Once they like/dislike songs, the feedback loop personalises future scores.

**Q: How would you evaluate the model?**
A: Precision@K — of the top K recommended songs, how many does the user actually play or like? Also track skip rate (immediate skip = bad recommendation). Collect implicit signals (play duration, replay count).

**Q: How would you scale this to millions of users?**
A: Replace in-memory feedback with PostgreSQL. Cache audio features so we don't call Spotify every request. Replace sklearn KNN with Faiss for million-scale approximate nearest neighbour search. Add a proper user table and store interaction history for collaborative filtering.

**Q: What is your tech stack and why?**
A: FastAPI for the backend — it gives automatic API docs, is async-ready, and is the modern Python API standard. React for the frontend because it is component-based and easy to update UI state. Spotify API for data because it provides free, production-quality audio features. scikit-learn because it is the industry standard ML library and every interviewer knows it.