# [EN] Import necessary modules for environment variables and SQLAlchemy setup
# [FR] Importer les modules nécessaires pour les variables d'environnement et la configuration de SQLAlchemy
import os
from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker

# [EN] Load environment variables from a .env file if present
# [FR] Charger les variables d'environnement depuis un fichier .env s'il est présent
load_dotenv()

# [EN] Retrieve the database connection URL from the environment
# [FR] Récupérer l'URL de connexion à la base de données depuis l'environnement
SQLALCHEMY_DATABASE_URL = os.getenv("DATABASE_URL")

# [EN] Ensure the database URL is provided, otherwise raise a critical error
# [FR] S'assurer que l'URL de la base de données est fournie, sinon déclencher une erreur critique
if not SQLALCHEMY_DATABASE_URL:
    raise ValueError("CRITICAL ERROR: DATABASE_URL environment variable is missing!")

# [EN] Create the SQLAlchemy engine which manages the database connection
# [FR] Créer le moteur SQLAlchemy qui gère la connexion à la base de données
if SQLALCHEMY_DATABASE_URL.startswith("sqlite"):
    engine = create_engine(
        SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False}
    )
else:
    engine = create_engine(SQLALCHEMY_DATABASE_URL)

# [EN] Create a configured "SessionLocal" class for creating database sessions
# [FR] Créer une classe "SessionLocal" configurée pour la création de sessions de base de données
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# [EN] Create a base class for our declarative ORM models
# [FR] Créer une classe de base pour nos modèles ORM déclaratifs
Base = declarative_base()