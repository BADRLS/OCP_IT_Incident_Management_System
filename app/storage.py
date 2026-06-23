import os
import shutil
from fastapi import UploadFile
from dotenv import load_dotenv

load_dotenv()

class StorageClient:
    def __init__(self):
        self.storage_type = os.getenv("STORAGE_TYPE", "local").lower()
        self.upload_dir = os.getenv("UPLOAD_DIR", "uploads")
        self.base_url = os.getenv("BASE_URL", "http://127.0.0.1:8000").rstrip("/")
        
        if self.storage_type == "local":
            os.makedirs(self.upload_dir, exist_ok=True)

    def save_file(self, file: UploadFile, unique_filename: str) -> str:
        """
        Saves the file to the configured storage backend and returns the public serving URL.
        """
        if self.storage_type == "local":
            file_path = os.path.join(self.upload_dir, unique_filename)
            try:
                with open(file_path, "wb") as buffer:
                    shutil.copyfileobj(file.file, buffer)
            except Exception as e:
                raise IOError(f"Could not save file to disk: {str(e)}")
            
            return f"{self.base_url}/{self.upload_dir}/{unique_filename}"
            
        elif self.storage_type == "s3":
            # Future extension placeholder
            raise NotImplementedError("S3 storage client is not implemented yet.")
            
        else:
            raise ValueError(f"Unsupported storage type: {self.storage_type}")

# Singleton instance
storage_client = StorageClient()
