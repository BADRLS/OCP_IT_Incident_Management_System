"""
[EN]
ml_models.py — Abstract model interface and stub implementations.

ARCHITECTURE
------------
BaseTicketModel defines the contract every model must satisfy:
  • data_count(db)  — how many usable training samples exist right now
  • is_ready(db)    — True when data_count >= MIN_SAMPLES
  • predict(db, …)  — run the model (stub or real)
  • status(db)      — structured readiness report for the /predictions/models endpoint

Three concrete stubs live here. Each one:
  1. Runs the heuristic logic from predictions.py while data is thin.
  2. Declares MIN_SAMPLES so the dashboard knows when to nudge you to graduate.
  3. Carries a detailed GRADUATION PATH docstring explaining exactly which
     library to install and which lines to change.

REGISTRY
--------
REGISTRY is the single list the /predictions/models endpoint iterates.
Adding a new model = append one instance. Nothing else changes.

[FR]
ml_models.py — Interface de modèle abstraite et implémentations de stub.

ARCHITECTURE
------------
BaseTicketModel définit le contrat que chaque modèle doit respecter :
  • data_count(db)  — combien d'échantillons d'apprentissage utilisables existent actuellement
  • is_ready(db)    — Vrai lorsque data_count >= MIN_SAMPLES
  • predict(db, …)  — exécute le modèle (stub ou réel)
  • status(db)      — rapport de préparation structuré pour le endpoint /predictions/models

Trois stubs concrets se trouvent ici. Chacun :
  1. Exécute la logique heuristique de predictions.py tant que les données sont faibles.
  2. Déclare MIN_SAMPLES pour que le tableau de bord sache quand suggérer de graduer.
  3. Contient une documentation détaillée sur le PARCOURS DE GRADUATION expliquant exactement quelle
     bibliothèque installer et quelles lignes modifier.

REGISTRE
--------
REGISTRY est la liste unique que le endpoint /predictions/models parcourt.
Ajouter un nouveau modèle = ajouter une instance. Rien d'autre ne change.
"""

from __future__ import annotations

import abc
import math
from collections import Counter, defaultdict
from datetime import datetime, timedelta
from sqlalchemy.orm import Session
from . import models
from .ml_features import extract_all_features, priority_to_int


# ============================================================================
# Abstract base
# ============================================================================

class BaseTicketModel(abc.ABC):
    """
    Contract that every prediction model must satisfy.

    Class attributes to set in subclasses
    --------------------------------------
    MODEL_NAME    str   Human-readable name shown in /predictions/models.
    DESCRIPTION   str   One sentence on what this model predicts.
    MIN_SAMPLES   int   Minimum data points needed before the real model is
                        meaningful. Stubs run below this threshold.
    LIBRARY_HINT  str   pip install … string shown in the status dashboard.
    """

    MODEL_NAME:   str = "Base Model"
    DESCRIPTION:  str = ""
    MIN_SAMPLES:  int = 50
    LIBRARY_HINT: str = ""

    # Subclasses flip this to True once a real model is integrated.
    _USE_REAL_MODEL: bool = False

    # ------------------------------------------------------------------
    # Must implement
    # ------------------------------------------------------------------

    @abc.abstractmethod
    def data_count(self, db: Session) -> int:
        """Return current number of usable training samples in the DB."""

    @abc.abstractmethod
    def _predict_stub(self, db: Session, **kwargs) -> dict:
        """Heuristic fallback — runs when not enough data or stub mode."""

    # ------------------------------------------------------------------
    # May override
    # ------------------------------------------------------------------

    def _predict_real(self, db: Session, **kwargs) -> dict:
        """
        # [EN] Override this with actual model inference once the library is installed
        # [FR] Remplacez ceci par l'inférence du modèle réel une fois la bibliothèque installée
        # [EN] and the model is trained. Must return a dict with at least 'status'.
        # [FR] et le modèle entraîné. Doit retourner un dict avec au moins 'status'.
        """
        raise NotImplementedError("Real model not yet integrated — flip _USE_REAL_MODEL after implementing.")

    # ------------------------------------------------------------------
    # Framework (do not override)
    # ------------------------------------------------------------------

    def is_ready(self, db: Session) -> bool:
        """
        # [EN] True when enough data has accumulated for the real model.
        # [FR] Vrai lorsque suffisamment de données se sont accumulées pour le modèle réel.
        """
        return self.data_count(db) >= self.MIN_SAMPLES

    def predict(self, db: Session, **kwargs) -> dict:
        """
        Dispatch to real model or stub depending on readiness and _USE_REAL_MODEL flag.
        Adds a 'model_mode' key so callers always know which path ran.
        """
        if self._USE_REAL_MODEL and self.is_ready(db):
            result = self._predict_real(db, **kwargs)
            result.setdefault("model_mode", "ml_model")
        else:
            result = self._predict_stub(db, **kwargs)
            result.setdefault("model_mode", "heuristic_stub")
        return result

    def status(self, db: Session) -> dict:
        """Structured readiness report for the /predictions/models dashboard."""
        count = self.data_count(db)
        ready = count >= self.MIN_SAMPLES
        return {
            "model":              self.MODEL_NAME,
            "description":        self.DESCRIPTION,
            "status":             "ready_to_upgrade" if (ready and not self._USE_REAL_MODEL)
                                  else ("active" if self._USE_REAL_MODEL else "accumulating_data"),
            "samples_collected":  count,
            "samples_required":   self.MIN_SAMPLES,
            "percent_ready":      round(min(count / self.MIN_SAMPLES * 100, 100), 1),
            "using_real_model":   self._USE_REAL_MODEL,
            "install_when_ready": self.LIBRARY_HINT,
            "note": (
                f"✅ Enough data collected. Install the library and flip _USE_REAL_MODEL to True."
                if (ready and not self._USE_REAL_MODEL)
                else (
                    "🤖 Real model active."
                    if self._USE_REAL_MODEL
                    else f"⏳ Collecting data — need {self.MIN_SAMPLES - count} more sample(s)."
                )
            ),
        }


# ============================================================================
# Model 1 — Resolution time predictor
# ============================================================================

class ResolutionTimeModel(BaseTicketModel):
    """
    Predicts how many hours a new ticket will take to resolve.

    Input features used
    -------------------
    category_id, priority_numeric, department, hour_of_day, day_of_week,
    description_length, word_count, ai_escalated

    Target
    ------
    resolution_hours  (closed_at − created_at, in hours)

    GRADUATION PATH
    ---------------
    1. pip install xgboost scikit-learn joblib
    2. Build training set:
         from app.ml_features import extract_all_features
         rows = extract_all_features(db, closed_only=True)
         # rows is a list[dict] — convert to DataFrame and one-hot encode 'department'
    3. Train:
         from xgboost import XGBRegressor
         model = XGBRegressor(n_estimators=200, max_depth=4)
         model.fit(X_train, y_train)   # y = resolution_hours column
    4. Persist:
         import joblib; joblib.dump(model, "models/resolution_time.joblib")
    5. Load on startup, replace _predict_real() with model.predict([features])[0]
    6. Set _USE_REAL_MODEL = True
    """

    MODEL_NAME   = "Resolution Time Predictor"
    DESCRIPTION  = "Predicts how many hours a ticket will take to resolve."
    MIN_SAMPLES  = 30    # 30 closed tickets with closed_at timestamps
    LIBRARY_HINT = "pip install xgboost scikit-learn joblib"

    def data_count(self, db: Session) -> int:
        return (
            db.query(models.Ticket)
            .filter(
                models.Ticket.status == "Closed",
                models.Ticket.closed_at.isnot(None),
            )
            .count()
        )

    def _predict_stub(self, db: Session, category_id: int = 0, priority: str = "P4 - Low", **_) -> dict:
        """
        # [EN] Stub: returns the historical average resolution time for this
        # [FR] Stub : retourne le temps de résolution moyen historique pour cette
        # [EN] category + priority combination (falls back to overall average).
        # [FR] combinaison catégorie + priorité (se rabat sur la moyenne globale).
        # [EN] Replace the body of _predict_real() with XGBoost inference.
        # [FR] Remplacez le corps de _predict_real() par l'inférence XGBoost.
        """
        def _avg_hours(rows):
            hours = [
                (closed - created).total_seconds() / 3600
                for created, closed in rows
                if created and closed
            ]
            return (sum(hours) / len(hours), len(hours)) if hours else (None, 0)

        # Try narrow filter first (same category + priority)
        specific = (
            db.query(models.Ticket.created_at, models.Ticket.closed_at)
            .filter(
                models.Ticket.category_id == category_id,
                models.Ticket.priority == priority,
                models.Ticket.status == "Closed",
                models.Ticket.closed_at.isnot(None),
            )
            .all()
        )
        avg, n = _avg_hours(specific)

        if avg is None:
            # Fall back to overall average
            all_closed = (
                db.query(models.Ticket.created_at, models.Ticket.closed_at)
                .filter(models.Ticket.status == "Closed", models.Ticket.closed_at.isnot(None))
                .all()
            )
            avg, n = _avg_hours(all_closed)

        if avg is None:
            return {
                "status": "no_closed_tickets",
                "predicted_resolution_hours": None,
                "message": "No closed tickets with timestamps yet.",
            }

        return {
            "status": "ok",
            "predicted_resolution_hours": round(avg, 1),
            "based_on_tickets": n,
            "method": "category+priority average (stub)",
        }


# ============================================================================
# Model 2 — Volume forecaster
# ============================================================================

class VolumeForecaster(BaseTicketModel):
    """
    Forecasts daily ticket volume for the next N days.

    GRADUATION PATH
    ---------------
    1. pip install prophet pandas
    2. Build a DataFrame:
         from sqlalchemy import func
         rows = db.query(func.date(Ticket.created_at), func.count()).group_by(...).all()
         df = pd.DataFrame(rows, columns=["ds", "y"])
         df["ds"] = pd.to_datetime(df["ds"])
    3. Fit:
         from prophet import Prophet
         m = Prophet(weekly_seasonality=True, daily_seasonality=False)
         m.fit(df)
    4. Forecast:
         future = m.make_future_dataframe(periods=days_ahead)
         forecast = m.predict(future)
         # forecast[["ds","yhat","yhat_lower","yhat_upper"]] is your output
         # yhat_lower / yhat_upper give free confidence intervals — the stub cannot do this
    5. Set _USE_REAL_MODEL = True
    """

    MODEL_NAME   = "Volume Forecaster"
    DESCRIPTION  = "Forecasts how many tickets will be submitted each day."
    MIN_SAMPLES  = 60    # 60 distinct days for reliable day-of-week patterns
    LIBRARY_HINT = "pip install prophet pandas"

    def data_count(self, db: Session) -> int:
        from sqlalchemy import func
        result = db.query(
            func.count(func.distinct(func.date(models.Ticket.created_at)))
        ).scalar()
        return result or 0

    def _predict_stub(self, db: Session, days_ahead: int = 7, **_) -> dict:
        """
        # [EN] Delegates to the existing day-of-week average implementation.
        # [FR] Délègue à l'implémentation existante de la moyenne par jour de la semaine.
        """
        from . import predictions
        return predictions.get_volume_forecast(db, days_ahead)


# ============================================================================
# Model 3 — Recurring issue clusterer
# ============================================================================

class RecurringIssueClusterer(BaseTicketModel):
    """
    Detects recurring issues by clustering similar ticket titles using
    text similarity, then predicts when the next occurrence is due.

    Current stub clusters by category only — so "VPN not working" and
    "VPN keeps dropping" are treated as different tickets even though
    they describe the same recurring problem. TF-IDF fixes that.

    GRADUATION PATH
    ---------------
    1. pip install scikit-learn
    2. Vectorise titles:
         from sklearn.feature_extraction.text import TfidfVectorizer
         from sklearn.metrics.pairwise import cosine_similarity
         titles = [t.title for t in db.query(Ticket).all()]
         tfidf  = TfidfVectorizer(stop_words="english")
         matrix = tfidf.fit_transform(titles)
         sim    = cosine_similarity(matrix)
    3. Cluster: group ticket pairs where sim > 0.6 (adjust threshold as needed).
    4. For each cluster, run the same interval analysis already in
       predictions.detect_recurring_issues() but on the cluster's timestamps
       instead of per-category timestamps.
    5. Set _USE_REAL_MODEL = True

    Similarity threshold guide
    --------------------------
    > 0.8  very tight match  (near-duplicate wording)
    > 0.6  recommended start (same problem, different phrasing)
    > 0.4  loose match       (same topic area)
    """

    MODEL_NAME       = "Recurring Issue Clusterer"
    DESCRIPTION      = "Detects repeating incidents and predicts their next occurrence."
    MIN_SAMPLES      = 20    # 20 tickets so TF-IDF has enough vocabulary
    LIBRARY_HINT     = "pip install scikit-learn"
    _USE_REAL_MODEL  = True

    def data_count(self, db: Session) -> int:
        return db.query(models.Ticket).count()

    def _predict_stub(self, db: Session, **_) -> dict:
        """
        # [EN] Delegates to the existing category-based implementation.
        # [FR] Délègue à l'implémentation existante basée sur la catégorie.
        """
        from . import predictions
        return predictions.detect_recurring_issues(db)

    def _predict_real(self, db: Session, **_) -> dict:
        """
        # [EN] TF-IDF clustering: groups tickets by title similarity (cosine > 0.6)
        # [FR] Clustering TF-IDF : regroupe les tickets par similarité de titre (cosinus > 0,6)
        # [EN] rather than category, then runs interval analysis per cluster.
        # [FR] plutôt que par catégorie, puis exécute l'analyse d'intervalle par cluster.
        # [EN] This catches "VPN not working" and "VPN keeps dropping" as one pattern.
        # [FR] Cela capte "VPN ne fonctionne pas" et "VPN n'arrête pas de tomber" comme un seul modèle.
        """
        from sklearn.feature_extraction.text import TfidfVectorizer
        from sklearn.metrics.pairwise import cosine_similarity
        import numpy as np

        rows = (
            db.query(
                models.Ticket.ticket_id,
                models.Ticket.title,
                models.Ticket.created_at,
                models.Category.category_name,
            )
            .outerjoin(models.Category, models.Ticket.category_id == models.Category.category_id)
            .order_by(models.Ticket.created_at)
            .all()
        )

        if len(rows) < 3:
            return {"status": "insufficient_data", "recurring_issues": [],
                    "note": "Need at least 3 tickets for clustering."}

        titles     = [r.title or "" for r in rows]
        timestamps = [r.created_at for r in rows]
        categories = [r.category_name or "Unknown" for r in rows]

        try:
            vectorizer   = TfidfVectorizer(stop_words="english", min_df=1)
            tfidf_matrix = vectorizer.fit_transform(titles)
        except ValueError:
            return self._predict_stub(db)

        sim_matrix = cosine_similarity(tfidf_matrix)

        # Union-Find to group tickets whose titles are ≥60 % similar
        parent = list(range(len(rows)))

        def find(x):
            while parent[x] != x:
                parent[x] = parent[parent[x]]
                x = parent[x]
            return x

        def union(x, y):
            px, py = find(x), find(y)
            if px != py:
                parent[px] = py

        n = len(rows)
        for i in range(n):
            for j in range(i + 1, n):
                if sim_matrix[i, j] >= 0.6:
                    union(i, j)

        clusters: dict = defaultdict(list)
        for i in range(n):
            clusters[find(i)].append(i)

        def _human_interval(hours: float) -> str:
            if hours < 24:
                return f"every ~{round(hours)} hour{'s' if round(hours) != 1 else ''}"
            elif hours < 168:
                return f"every ~{round(hours / 24)} day{'s' if round(hours / 24) != 1 else ''}"
            return f"every ~{round(hours / 168)} week{'s' if round(hours / 168) != 1 else ''}"

        results = []
        for root, members in clusters.items():
            member_ts = sorted([timestamps[i] for i in members if timestamps[i]])
            if len(member_ts) < 3:
                continue

            intervals_h = [
                (member_ts[i] - member_ts[i - 1]).total_seconds() / 3600
                for i in range(1, len(member_ts))
            ]
            avg_h   = sum(intervals_h) / len(intervals_h)
            variance = sum((x - avg_h) ** 2 for x in intervals_h) / len(intervals_h)
            cv      = math.sqrt(variance) / avg_h if avg_h > 0 else float("inf")
            confidence = max(0.0, min(1.0, 1.0 - cv)) * 100

            last_date       = member_ts[-1]
            next_predicted  = last_date + timedelta(hours=avg_h)
            days_until_next = (next_predicted - datetime.utcnow()).total_seconds() / 86400

            # Label: most common category + representative title (closest to centroid)
            most_common_cat = Counter(categories[i] for i in members).most_common(1)[0][0]
            centroid        = np.asarray(tfidf_matrix[members].mean(axis=0))
            sims_to_center  = cosine_similarity(centroid, tfidf_matrix[members])[0]
            rep_title       = titles[members[int(sims_to_center.argmax())]]
            label           = f"{most_common_cat} — {rep_title[:50]}{'…' if len(rep_title) > 50 else ''}"

            results.append({
                "category":            label,
                "ticket_count":        len(member_ts),
                "avg_interval":        _human_interval(avg_h),
                "avg_interval_hours":  round(avg_h, 1),
                "last_ticket_date":    last_date.strftime("%Y-%m-%d %H:%M"),
                "next_predicted_date": next_predicted.strftime("%Y-%m-%d %H:%M"),
                "days_until_next":     round(days_until_next, 1),
                "confidence_percent":  round(confidence, 1),
                "overdue":             days_until_next < 0,
            })

        results.sort(key=lambda x: x["confidence_percent"], reverse=True)

        return {
            "status": "ok",
            "recurring_issues": results,
            "note": (
                "Real model active — TF-IDF clusters similar ticket titles "
                "(cosine similarity ≥ 0.6) before running interval analysis. "
                "Confidence reflects how consistent the recurrence interval is."
            ),
        }


# ============================================================================
# Registry — the only list the endpoints need to know about
# ============================================================================

REGISTRY: list[BaseTicketModel] = [
    ResolutionTimeModel(),
    VolumeForecaster(),
    RecurringIssueClusterer(),
]
