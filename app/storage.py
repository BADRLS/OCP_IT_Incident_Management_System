# [EN] Import modules for file operations, fastAPI uploads, and environment variables
# [FR] Importer les modules pour les opérations de fichiers, les téléchargements fastAPI et les variables d'environnement
import os
import shutil
from fastapi import UploadFile
from dotenv import load_dotenv

# [EN] Load environment variables
# [FR] Charger les variables d'environnement
load_dotenv()

# [EN] StorageClient class to handle saving files (locally or on cloud storage)
# [FR] Classe StorageClient pour gérer l'enregistrement des fichiers (localement ou sur le cloud)
class StorageClient:
    def __init__(self):
        # [EN] Configure storage type, upload directory, and base URL from environment
        # [FR] Configurer le type de stockage, le répertoire de téléchargement et l'URL de base depuis l'environnement
        self.storage_type = os.getenv("STORAGE_TYPE", "local").lower()
        self.upload_dir = os.getenv("UPLOAD_DIR", "uploads")
        self.base_url = os.getenv("BASE_URL", "http://127.0.0.1:8000").rstrip("/")
        
        # [EN] Ensure local upload directory exists if local storage is used
        # [FR] S'assurer que le répertoire de téléchargement local existe si le stockage local est utilisé
        if self.storage_type == "local":
            os.makedirs(self.upload_dir, exist_ok=True)

    def save_file(self, file: UploadFile, unique_filename: str) -> str:
        """
        # [EN] Saves the file to the configured storage backend and returns the public serving URL.
        # [FR] Enregistre le fichier dans le système de stockage configuré et retourne l'URL publique.
        """
        if self.storage_type == "local":
            file_path = os.path.join(self.upload_dir, unique_filename)
            try:
                with open(file_path, "wb") as buffer:
                    shutil.copyfileobj(file.file, buffer)
            except Exception as e:
                # [EN] Raise error if the file could not be saved
                # [FR] Déclencher une erreur si le fichier n'a pas pu être enregistré
                raise IOError(f"Could not save file to disk: {str(e)}")
            
            # [EN] Return the fully qualified URL to access the file
            # [FR] Retourner l'URL complète pour accéder au fichier
            return f"{self.base_url}/{self.upload_dir}/{unique_filename}"
            
        elif self.storage_type == "s3":
            # [EN] Placeholder for future AWS S3 implementation
            # [FR] Espace réservé pour une future implémentation AWS S3
            raise NotImplementedError("S3 storage client is not implemented yet.")
            
        else:
            raise ValueError(f"Unsupported storage type: {self.storage_type}")

# [EN] Singleton instance of the storage client used across the app
# [FR] Instance unique du client de stockage utilisée dans toute l'application
storage_client = StorageClient()
