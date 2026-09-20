"""
[EN]
ml_features.py — Single source of truth for ticket feature extraction.

WHY THIS FILE EXISTS
--------------------
Every ML model needs the same raw data turned into the same numbers.
Defining that transformation once here means:
  • All future models consume an identical feature schema — no drift.
  • When you swap a stub for a real model you only change the model, not the feature logic.
  • You can export features right now for offline experimentation.

FEATURE SCHEMA (v1)
-------------------
Time features        (capture when tickets arrive — strongest signal for forecasting)
  hour_of_day        int   0–23
  day_of_week        int   0 = Monday … 6 = Sunday
  month              int   1–12

Ticket metadata      (drive priority and category models)
  category_id        int   foreign key; 0 when NULL
  priority_numeric   int   1 = P1 Critical … 4 = P4 Low
  ai_escalated       int   0 or 1

Text-derived         (cheap proxies for description complexity)
  title_length       int   character count
  description_length int   character count
  word_count         int   whitespace-split word count

Requester features   (help predict department-level patterns)
  department         str   raw string — needs one-hot encoding for sklearn

Target variables     (only available once a ticket is closed)
  resolution_hours   float | None   hours from created_at → closed_at

UPGRADING THE SCHEMA
--------------------
Add new fields here and bump the version comment. Old model artefacts will be invalidated.

[FR]
ml_features.py — Source unique de vérité pour l'extraction des caractéristiques des tickets.

POURQUOI CE FICHIER EXISTE
--------------------------
Chaque modèle ML a besoin des mêmes données brutes transformées en les mêmes nombres.
Définir cette transformation une seule fois ici signifie :
  • Tous les futurs modèles consomment un schéma identique — pas de dérive.
  • Lorsque vous remplacez un stub par un modèle réel, vous ne changez que le modèle.
  • Vous pouvez exporter les caractéristiques pour une expérimentation hors ligne.

SCHÉMA DES CARACTÉRISTIQUES (v1)
--------------------------------
Caractéristiques temporelles (capturent quand les tickets arrivent)
  hour_of_day        int   0–23
  day_of_week        int   0 = Lundi … 6 = Dimanche
  month              int   1–12

Métadonnées de ticket        (alimentent les modèles de priorité et de catégorie)
  category_id        int   clé étrangère ; 0 quand NULL
  priority_numeric   int   1 = P1 Critique … 4 = P4 Faible
  ai_escalated       int   0 ou 1

Dérivées du texte            (proxies simples de la complexité de la description)
  title_length       int   nombre de caractères
  description_length int   nombre de caractères
  word_count         int   nombre de mots séparés par des espaces

Caractéristiques du demandeur (aident à prédire les modèles au niveau du département)
  department         str   chaîne brute — nécessite un encodage one-hot pour sklearn

Variables cibles             (disponibles uniquement lorsqu'un ticket est fermé)
  resolution_hours   float | None   heures de created_at → closed_at

MISE À NIVEAU DU SCHÉMA
-----------------------
Ajoutez de nouveaux champs ici et mettez à jour le commentaire de version.
"""

from datetime import datetime
from typing import Optional

from sqlalchemy.orm import Session

from . import models


_PRIORITY_MAP: dict[str, int] = {
    "P1 - Critical": 1,
    "P2 - High":     2,
    "P3 - Medium":   3,
    "P4 - Low":      4,
}


def priority_to_int(priority: str) -> int:
    """
    # [EN] Map a priority label string to an ordinal integer (1 = most urgent).
    # [FR] Mapper une chaîne d'étiquette de priorité à un entier ordinal (1 = le plus urgent).
    """
    return _PRIORITY_MAP.get(priority, 4)


def extract_features(
    ticket: models.Ticket,
    requester: Optional[models.User] = None,
) -> dict:
    """
    # [EN] Convert a single Ticket ORM object into a flat feature dictionary.
    # [FR] Convertir un seul objet ORM Ticket en un dictionnaire de caractéristiques plat.

    # [EN] Parameters
    # [FR] Paramètres
    # [EN] ----------
    # [FR] ----------
    # [EN] ticket    : The Ticket ORM instance.
    # [FR] ticket    : L'instance ORM du Ticket.
    # [EN] requester : The corresponding User ORM instance (optional).
    # [FR] requester : L'instance ORM de l'Utilisateur correspondant (optionnel).
    # [EN]             Pass it to populate the 'department' feature; omit and it defaults to "Unknown".
    # [FR]             Passez-la pour renseigner la caractéristique 'department'; par défaut "Inconnu".

    # [EN] Returns
    # [FR] Retours
    # [EN] -------
    # [FR] -------
    # [EN] dict with keys matching the feature schema above.
    # [FR] dict avec des clés correspondant au schéma de caractéristiques ci-dessus.
    """
    created: datetime = ticket.created_at or datetime.utcnow()

    resolution_hours: Optional[float] = None
    if ticket.closed_at and ticket.created_at:
        delta = ticket.closed_at - ticket.created_at
        resolution_hours = round(delta.total_seconds() / 3600, 2)

    return {
        # [EN] Time
        # [FR] Temps
        "hour_of_day":         created.hour,
        "day_of_week":         created.weekday(),
        "month":               created.month,
        
        # [EN] Ticket metadata
        # [FR] Métadonnées du ticket
        "category_id":         ticket.category_id or 0,
        "priority_numeric":    priority_to_int(ticket.priority),
        "ai_escalated":        int(ticket.ai_escalated or False),
        
        # [EN] Text-derived
        # [FR] Dérivées du texte
        "title_length":        len(ticket.title or ""),
        "description_length":  len(ticket.description or ""),
        "word_count":          len((ticket.description or "").split()),
        
        # [EN] Requester
        # [FR] Demandeur
        "department":          (requester.department or "Unknown") if requester else "Unknown",
        
        # [EN] Target variable (None for open tickets)
        # [FR] Variable cible (None pour les tickets ouverts)
        "resolution_hours":    resolution_hours,
    }


def extract_all_features(db: Session, closed_only: bool = False) -> list[dict]:
    """
    # [EN] Extract features for every ticket in the database.
    # [FR] Extraire les caractéristiques de chaque ticket de la base de données.

    # [EN] Parameters
    # [FR] Paramètres
    # [EN] ----------
    # [FR] ----------
    # [EN] db          : Active SQLAlchemy session.
    # [FR] db          : Session SQLAlchemy active.
    # [EN] closed_only : When True, only returns tickets that are Closed AND have a
    # [FR] closed_only : Si Vrai, retourne uniquement les tickets fermés AVEC un
    # [EN]               closed_at timestamp — i.e. the rows usable as a training set
    # [FR]               horodatage closed_at — c'est-à-dire les lignes utilisables comme
    # [EN]               for the resolution time predictor.
    # [FR]               ensemble d'apprentissage pour le prédicteur de temps de résolution.

    # [EN] Returns
    # [FR] Retours
    # [EN] -------
    # [FR] -------
    # [EN] List of feature dicts, one per ticket.
    # [FR] Liste de dicts de caractéristiques, un par ticket.
    """
    query = db.query(models.Ticket, models.User).outerjoin(
        models.User, models.Ticket.requester_id == models.User.user_id
    )
    if closed_only:
        query = query.filter(
            models.Ticket.status == "Closed",
            models.Ticket.closed_at.isnot(None),
        )

    return [extract_features(ticket, user) for ticket, user in query.all()]
