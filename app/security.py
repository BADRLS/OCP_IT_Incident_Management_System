# [EN] Import modules for handling authentication, tokens, and environment variables
# [FR] Importer les modules pour gérer l'authentification, les jetons et les variables d'environnement
import os
from datetime import datetime, timedelta
import jwt
from passlib.context import CryptContext
from dotenv import load_dotenv

# [EN] Load environment variables
# [FR] Charger les variables d'environnement
load_dotenv()

# [EN] JWT Secret key and signing algorithm
# [FR] Clé secrète JWT et algorithme de signature
SECRET_KEY = os.getenv("SECRET_KEY")
ALGORITHM = "HS256"

# [EN] Configure password hashing context using bcrypt
# [FR] Configurer le contexte de hachage des mots de passe en utilisant bcrypt
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# [EN] Hash a plain text password
# [FR] Hacher un mot de passe en texte clair
def getPasswordHash(password: str):
    return pwd_context.hash(password)

# [EN] Verify a plain text password against a hashed password
# [FR] Vérifier un mot de passe en texte clair par rapport à un mot de passe haché
def verifyPassword(password: str, hashed_password: str):
    return pwd_context.verify(password, hashed_password)

# [EN] Create a JWT access token with a 30-minute expiration
# [FR] Créer un jeton d'accès JWT avec une expiration de 30 minutes
def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.now() + timedelta(minutes=30)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt