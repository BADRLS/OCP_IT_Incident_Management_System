"""
[EN]
predictions.py — Ticket pattern analysis and forecasting.

Four models, in order of data requirements:
  1. get_peak_hours_analysis   — works with 10+ tickets
  2. get_category_trends       — works with 2+ weeks of data
  3. detect_recurring_issues   — works with 3+ tickets per category
  4. get_volume_forecast       — works best with 30+ days of data

No external ML libraries required. All logic is standard Python + SQLAlchemy.
As more data accumulates the forecasts become progressively more accurate.

[FR]
predictions.py — Analyse des modèles de tickets et prévisions.

Quatre modèles, par ordre de besoins en données :
  1. get_peak_hours_analysis   — fonctionne avec plus de 10 tickets
  2. get_category_trends       — fonctionne avec plus de 2 semaines de données
  3. detect_recurring_issues   — fonctionne avec plus de 3 tickets par catégorie
  4. get_volume_forecast       — fonctionne le mieux avec plus de 30 jours de données

Aucune bibliothèque ML externe n'est requise. Toute la logique est en Python standard + SQLAlchemy.
À mesure que les données s'accumulent, les prévisions deviennent de plus en plus précises.
"""

import math
from collections import Counter, defaultdict
from datetime import datetime, timedelta

from sqlalchemy import func
from sqlalchemy.orm import Session

from . import models


# ---------------------------------------------------------------------------
# Helper
# ---------------------------------------------------------------------------

def _human_interval(hours: float) -> str:
    """
    # [EN] Convert a float number of hours into a readable recurrence string.
    # [FR] Convertit un nombre flottant d'heures en une chaîne de récurrence lisible.
    """
    if hours < 24:
        return f"every ~{round(hours)} hour{'s' if round(hours) != 1 else ''}"
    elif hours < 168:
        return f"every ~{round(hours / 24)} day{'s' if round(hours / 24) != 1 else ''}"
    else:
        return f"every ~{round(hours / 168)} week{'s' if round(hours / 168) != 1 else ''}"


# ---------------------------------------------------------------------------
# Model 1 — Peak hours / days analysis
# ---------------------------------------------------------------------------

def get_peak_hours_analysis(db: Session) -> dict:
    """
    # [EN] Identifies the busiest hours and days of the week based on all historical
    # [FR] Identifie les heures et les jours les plus chargés de la semaine en fonction
    # [EN] ticket submissions. Useful for scheduling IT staff coverage.
    # [FR] de l'historique des tickets. Utile pour planifier la couverture du personnel IT.
    # [EN] Requires: at least 10 tickets.
    # [FR] Requis : au moins 10 tickets.
    """
    rows = db.query(models.Ticket.created_at).all()
    tickets = [r[0] for r in rows if r[0] is not None]

    if len(tickets) < 10:
        return {
            "status": "insufficient_data",
            "message": f"Need at least 10 tickets for analysis. Currently have {len(tickets)}.",
        }

    dow_names = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

    hour_counts: Counter = Counter()
    dow_counts: Counter = Counter()

    for ts in tickets:
        hour_counts[ts.hour] += 1
        dow_counts[ts.weekday()] += 1

    peak_hour = max(hour_counts, key=hour_counts.get)
    peak_day_idx = max(dow_counts, key=dow_counts.get)

    return {
        "status": "ok",
        "total_tickets_analysed": len(tickets),
        "peak_hour": f"{peak_hour:02d}:00",
        "peak_day": dow_names[peak_day_idx],
        "recommendation": (
            f"Ensure maximum IT staff availability on {dow_names[peak_day_idx]}s "
            f"around {peak_hour:02d}:00."
        ),
        "hourly_distribution": {
            f"{h:02d}:00": hour_counts.get(h, 0) for h in range(24)
        },
        "daily_distribution": {
            dow_names[d]: dow_counts.get(d, 0) for d in range(7)
        },
    }


# ---------------------------------------------------------------------------
# Model 2 — Category trend detection (current period vs previous period)
# ---------------------------------------------------------------------------

def get_category_trends(db: Session, days: int = 30) -> dict:
    """
    # [EN] Compares ticket volume per category in the current period against the
    # [FR] Compare le volume de tickets par catégorie sur la période actuelle avec
    # [EN] previous period of the same length. Flags categories that are spiking
    # [FR] la période précédente de même durée. Signale les catégories en forte hausse
    # [EN] (>50 % increase) as potential emerging infrastructure problems.
    # [FR] (augmentation > 50 %) comme d'éventuels problèmes d'infrastructure émergents.

    # [EN] Example: a sudden spike in Network tickets could mean a router is failing.
    # [FR] Exemple : un pic soudain de tickets Réseau pourrait indiquer une panne de routeur.

    # [EN] Requires: at least 2 × `days` of historical data for meaningful comparison.
    # [FR] Requis : au moins 2 × `days` de données historiques pour une comparaison significative.
    """
    now = datetime.utcnow()
    current_start = now - timedelta(days=days)
    previous_start = current_start - timedelta(days=days)

    def _query_period(start, end):
        return (
            db.query(
                models.Category.category_name,
                func.count(models.Ticket.ticket_id).label("count"),
            )
            .join(models.Ticket, models.Category.category_id == models.Ticket.category_id)
            .filter(models.Ticket.created_at >= start, models.Ticket.created_at < end)
            .group_by(models.Category.category_name)
            .all()
        )

    current_rows = _query_period(current_start, now)
    previous_rows = _query_period(previous_start, current_start)

    if not current_rows:
        return {
            "status": "insufficient_data",
            "message": "No tickets found in the current period.",
        }

    prev_map = {row.category_name: row.count for row in previous_rows}

    trends = []
    for row in current_rows:
        prev_count = prev_map.get(row.category_name, 0)
        if prev_count == 0:
            change_pct = 100.0 if row.count > 0 else 0.0
        else:
            change_pct = ((row.count - prev_count) / prev_count) * 100

        if change_pct > 10:
            direction = "up"
        elif change_pct < -10:
            direction = "down"
        else:
            direction = "stable"

        trends.append(
            {
                "category": row.category_name,
                "current_period_tickets": row.count,
                "previous_period_tickets": prev_count,
                "change_percent": round(change_pct, 1),
                "trend": direction,
                # Alert when a category jumps more than 50 % — possible systemic issue
                "alert": change_pct > 50,
                "alert_message": (
                    f"{row.category_name} tickets increased by {round(change_pct)}% "
                    f"compared to the previous {days} days. Possible systemic issue."
                )
                if change_pct > 50
                else None,
            }
        )

    trends.sort(key=lambda x: x["change_percent"], reverse=True)
    alerts = [t for t in trends if t["alert"]]

    return {
        "status": "ok",
        "period_days": days,
        "trends": trends,
        "alerts": alerts,
        "alert_count": len(alerts),
    }


# ---------------------------------------------------------------------------
# Model 3 — Recurring issue detection
# ---------------------------------------------------------------------------

def detect_recurring_issues(db: Session) -> dict:
    """
    # [EN] Finds ticket categories (and optionally specific title keywords) that
    # [FR] Trouve les catégories de tickets (et optionnellement des mots-clés spécifiques du titre) qui
    # [EN] appear repeatedly at a consistent time interval. A low coefficient of
    # [FR] apparaissent de manière répétée à un intervalle de temps cohérent. Un faible coefficient de
    # [EN] variation (std_dev / mean) indicates a predictable recurrence.
    # [FR] variation (écart type / moyenne) indique une récurrence prévisible.

    # [EN] How to read the output:
    # [FR] Comment lire la sortie :
    # [EN]   - confidence 80 %+ → strong pattern, high confidence in next predicted date
    # [FR]   - confiance > 80 % → modèle fort, grande confiance dans la prochaine date prédite
    # [EN]   - confidence 50–80 % → moderate pattern
    # [FR]   - confiance 50-80 % → modèle modéré
    # [EN]   - confidence < 50 % → weak/random, shown for awareness only
    # [FR]   - confiance < 50 % → faible/aléatoire, affiché à titre d'information uniquement

    # [EN] Requires: at least 3 tickets in the same category.
    # [FR] Requis : au moins 3 tickets dans la même catégorie.
    """
    rows = (
        db.query(
            models.Ticket.category_id,
            models.Category.category_name,
            models.Ticket.created_at,
        )
        .join(models.Category, models.Ticket.category_id == models.Category.category_id)
        .order_by(models.Ticket.category_id, models.Ticket.created_at)
        .all()
    )

    if not rows:
        return {"status": "insufficient_data", "message": "No categorised tickets found."}

    # Group timestamps by category
    by_category: dict = defaultdict(list)
    names: dict = {}
    for r in rows:
        by_category[r.category_id].append(r.created_at)
        names[r.category_id] = r.category_name

    results = []
    for cat_id, dates in by_category.items():
        if len(dates) < 3:
            continue  # Need at least 3 data points for a meaningful interval

        intervals_h = [
            (dates[i] - dates[i - 1]).total_seconds() / 3600
            for i in range(1, len(dates))
        ]

        avg_h = sum(intervals_h) / len(intervals_h)
        variance = sum((x - avg_h) ** 2 for x in intervals_h) / len(intervals_h)
        std_dev = math.sqrt(variance)
        cv = std_dev / avg_h if avg_h > 0 else float("inf")

        # Confidence: 1 − CV, clamped to [0, 1]
        confidence = max(0.0, min(1.0, 1.0 - cv)) * 100

        last_date = dates[-1]
        next_predicted = last_date + timedelta(hours=avg_h)
        days_until_next = (next_predicted - datetime.utcnow()).total_seconds() / 86400

        results.append(
            {
                "category": names[cat_id],
                "ticket_count": len(dates),
                "avg_interval": _human_interval(avg_h),
                "avg_interval_hours": round(avg_h, 1),
                "last_ticket_date": last_date.strftime("%Y-%m-%d %H:%M"),
                "next_predicted_date": next_predicted.strftime("%Y-%m-%d %H:%M"),
                "days_until_next": round(days_until_next, 1),
                "confidence_percent": round(confidence, 1),
                "overdue": days_until_next < 0,
            }
        )

    results.sort(key=lambda x: x["confidence_percent"], reverse=True)

    return {
        "status": "ok",
        "recurring_issues": results,
        "note": (
            "Confidence reflects how consistent the recurrence interval is. "
            "80 %+ is a strong pattern. Overdue = the predicted date has already passed."
        ),
    }


# ---------------------------------------------------------------------------
# Model 4 — Ticket volume forecast
# ---------------------------------------------------------------------------

def get_volume_forecast(db: Session, days_ahead: int = 7) -> dict:
    """
    # [EN] Forecasts daily ticket volume for the next `days_ahead` days using a
    # [FR] Prévoit le volume quotidien de tickets pour les prochains jours `days_ahead` en utilisant
    # [EN] day-of-week weighted rolling average over the last 90 days.
    # [FR] une moyenne mobile pondérée par jour de la semaine sur les 90 derniers jours.

    # [EN] How it works:
    # [FR] Comment ça marche :
    # [EN]   - Calculates the average number of tickets submitted on each day of the
    # [FR]   - Calcule le nombre moyen de tickets soumis chaque jour de la
    # [EN]     week (Mon–Sun) from historical data.
    # [FR]     semaine (Lun-Dim) à partir des données historiques.
    # [EN]   - Projects those averages forward onto the requested future dates.
    # [FR]   - Projette ces moyennes sur les dates futures demandées.
    # [EN]   - Also breaks down the forecast by category.
    # [FR]   - Répartit également la prévision par catégorie.

    # [EN] Requires: at least 14 days of data for day-of-week patterns to be reliable.
    # [FR] Requis : au moins 14 jours de données pour que les modèles par jour de la semaine soient fiables.
    """
    ninety_days_ago = datetime.utcnow() - timedelta(days=90)

    rows = (
        db.query(
            func.date(models.Ticket.created_at).label("date"),
            func.count(models.Ticket.ticket_id).label("count"),
        )
        .filter(models.Ticket.created_at >= ninety_days_ago)
        .group_by(func.date(models.Ticket.created_at))
        .all()
    )

    if len(rows) < 14:
        return {
            "status": "insufficient_data",
            "message": (
                f"Need at least 14 days of ticket data for forecasting. "
                f"Currently have {len(rows)} day(s) of data."
            ),
        }

    # Build per-day-of-week averages
    dow_buckets: dict = defaultdict(list)
    for row in rows:
        date_obj = datetime.strptime(str(row.date), "%Y-%m-%d")
        dow_buckets[date_obj.weekday()].append(row.count)

    dow_averages = {
        dow: sum(counts) / len(counts) for dow, counts in dow_buckets.items()
    }
    overall_avg = sum(r.count for r in rows) / len(rows)

    # Also get category breakdown per day-of-week for richer forecasts
    cat_rows = (
        db.query(
            func.date(models.Ticket.created_at).label("date"),
            models.Category.category_name,
            func.count(models.Ticket.ticket_id).label("count"),
        )
        .join(models.Category, models.Ticket.category_id == models.Category.category_id)
        .filter(models.Ticket.created_at >= ninety_days_ago)
        .group_by(func.date(models.Ticket.created_at), models.Category.category_name)
        .all()
    )

    cat_dow_buckets: dict = defaultdict(lambda: defaultdict(list))
    for row in cat_rows:
        date_obj = datetime.strptime(str(row.date), "%Y-%m-%d")
        dow = date_obj.weekday()
        cat_dow_buckets[row.category_name][dow].append(row.count)

    cat_dow_averages = {
        cat: {
            dow: sum(counts) / len(counts) for dow, counts in dow_data.items()
        }
        for cat, dow_data in cat_dow_buckets.items()
    }

    # Build the forecast
    dow_names = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
    forecast = []

    for i in range(1, days_ahead + 1):
        future_date = datetime.utcnow() + timedelta(days=i)
        dow = future_date.weekday()
        predicted_total = round(dow_averages.get(dow, overall_avg), 1)

        # Category breakdown for this day
        by_category = {
            cat: round(avgs.get(dow, 0), 1)
            for cat, avgs in cat_dow_averages.items()
        }

        forecast.append(
            {
                "date": future_date.strftime("%Y-%m-%d"),
                "day_of_week": dow_names[dow],
                "predicted_tickets": predicted_total,
                "by_category": by_category,
            }
        )

    return {
        "status": "ok",
        "days_ahead": days_ahead,
        "based_on_days_of_data": len(rows),
        "average_daily_tickets": round(overall_avg, 1),
        "forecast": forecast,
        "note": (
            "Forecast uses day-of-week averages from the past 90 days. "
            "Accuracy improves as more data is collected."
        ),
    }
