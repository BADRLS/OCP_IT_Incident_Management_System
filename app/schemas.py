# [EN] Import Pydantic BaseModel for data validation and typing modules
# [FR] Importer Pydantic BaseModel pour la validation des données et les modules de typage
from pydantic import BaseModel, EmailStr
from typing import Optional
from datetime import datetime
from enum import Enum

# [EN] Base schema for a ticket, containing common fields
# [FR] Schéma de base pour un ticket, contenant les champs communs
class TicketBase(BaseModel):
    title: str
    description: str
    ticket_type: str = "Incident"
    priority: str = "P4"
    status: Optional[str] = "Open"
    requester_id: Optional[int] = None
    assigned_technician_id: Optional[int] = None
    category_id: Optional[int] = None
    attachment_url: Optional[str] = None
    ai_escalated: Optional[bool] = False

# [EN] Enumeration for impact levels of an incident
# [FR] Énumération pour les niveaux d'impact d'un incident
class ImpactEnum(str, Enum):
    just_me = "Just Me"
    department = "My Department"
    company = "Whole Company"

# [EN] Enumeration for urgency levels of an incident
# [FR] Énumération pour les niveaux d'urgence d'un incident
class UrgencyEnum(str, Enum):
    cannot_work = "Cannot Work"
    impaired = "Can Work but Impaired"

# [EN] Schema for creating a new ticket, inheriting impact and urgency
# [FR] Schéma pour la création d'un nouveau ticket, incluant l'impact et l'urgence
class TicketCreate(BaseModel):
    title: str
    description: str
    impact: ImpactEnum   
    urgency: UrgencyEnum 

# [EN] Schema for ticket responses, extending TicketBase with database fields
# [FR] Schéma pour les réponses de ticket, étendant TicketBase avec les champs de la base de données
class TicketResponse(TicketBase):
    ticket_id: int
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    closed_at: Optional[datetime] = None

    class Config:
        from_attributes = True

# [EN] Schema for updating a ticket (e.g., status or assigned technician)
# [FR] Schéma pour la mise à jour d'un ticket (ex: statut ou technicien assigné)
class TicketUpdate(BaseModel):
    status: Optional[str] = "Closed"
    assigned_technician_id: Optional[int] = None

# [EN] Schema for user registration/creation
# [FR] Schéma pour l'inscription/création d'un utilisateur
class UserCreate(BaseModel):
    first_name: str
    last_name: str
    email: EmailStr
    password: str
    department: str

# [EN] Schema for user responses, excluding sensitive data like passwords
# [FR] Schéma pour les réponses utilisateur, excluant les données sensibles comme les mots de passe
class UserResponse(BaseModel):
    user_id: int
    first_name: str
    last_name: str
    email: str
    department: str
    role_id: Optional[int] = None 
    created_at: Optional[datetime] = None
    
    class Config:
        from_attributes = True
    
# [EN] Brief schema for technician information in ticket responses
# [FR] Schéma résumé pour les informations du technicien dans les réponses de ticket
class TechnicianBriefResponse(BaseModel):
    user_id: int
    first_name: str
    last_name: str
    department: Optional[str] = None
    role_id: Optional[int] = None
    
    class Config:
        from_attributes = True

# [EN] Schema for adding a new comment to a ticket
# [FR] Schéma pour ajouter un nouveau commentaire à un ticket
class CommentCreate(BaseModel):
    comment_text: str
    is_internal_only: bool = False

# [EN] Schema for returning comment data
# [FR] Schéma pour renvoyer les données d'un commentaire
class CommentResponse(BaseModel):
    comment_id: int
    ticket_id: Optional[int] = None
    author_id: Optional[int] = None
    comment_text: str
    is_internal_only: bool = False
    created_at: Optional[datetime] = None
    
    class Config:
        from_attributes = True

# [EN] Schema for creating user roles
# [FR] Schéma pour créer des rôles utilisateur
class RoleCreate(BaseModel):
    role_name: str

# [EN] Schema for returning role data
# [FR] Schéma pour renvoyer les données d'un rôle
class RoleResponse(BaseModel):
    role_id: int
    role_name: str
    
    class Config:
        from_attributes = True
