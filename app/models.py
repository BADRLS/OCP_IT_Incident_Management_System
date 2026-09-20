# [EN] Import SQLAlchemy components for defining the database schema
# [FR] Importer les composants SQLAlchemy pour définir le schéma de la base de données
from sqlalchemy import Column, Integer, String, Text, ForeignKey, Boolean, DateTime, func
from .database import Base

# [EN] Role model: Defines user roles (e.g., Admin, Technician, Employee)
# [FR] Modèle Role : Définit les rôles des utilisateurs (ex: Admin, Technicien, Employé)
class Role(Base):
    __tablename__ = "roles"
    role_id = Column(Integer, primary_key=True, index=True)
    role_name = Column(String(50), nullable=False)

# [EN] User model: Stores user accounts, including credentials and their assigned role
# [FR] Modèle User : Stocke les comptes utilisateurs, y compris les identifiants et le rôle assigné
class User(Base):
    __tablename__ = "users"
    user_id = Column(Integer, primary_key=True, index=True)
    first_name = Column(String(100), nullable=False)
    last_name = Column(String(100), nullable=False)
    email = Column(String(150), index=True, unique=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    department = Column(String(100), nullable=True)
    role_id = Column(Integer, ForeignKey("roles.role_id"), nullable=True)
    created_at = Column(DateTime, server_default=func.now())

# [EN] Category model: Classifications for IT incidents (e.g., Hardware, Software)
# [FR] Modèle Category : Classifications pour les incidents informatiques (ex: Matériel, Logiciel)
class Category(Base):
    __tablename__ = "categories"
    category_id = Column(Integer, primary_key=True, index=True)
    category_name = Column(String(100), nullable=False)

# [EN] Ticket model: Represents an IT incident report submitted by a user
# [FR] Modèle Ticket : Représente un rapport d'incident informatique soumis par un utilisateur
class Ticket(Base):
    __tablename__ = "tickets"
    ticket_id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), index=True, nullable=False)
    description = Column(Text, nullable=False)
    ticket_type = Column(String(50), nullable=False)
    priority = Column(String(20), nullable=False)
    status = Column(String(50), default="Open")
    requester_id = Column(Integer, ForeignKey("users.user_id"), nullable=True)
    assigned_technician_id = Column(Integer, ForeignKey("users.user_id"), nullable=True)
    category_id = Column(Integer, ForeignKey("categories.category_id"), nullable=True)
    attachment_url = Column(String(500), nullable=True)
    ai_escalated = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())
    closed_at = Column(DateTime, nullable=True)

# [EN] Ticket Comment model: Stores messages and internal notes for a specific ticket
# [FR] Modèle Ticket_Comment : Stocke les messages et notes internes pour un ticket spécifique
class Ticket_Comment(Base):
    __tablename__ = "ticket_comments"
    comment_id = Column(Integer, primary_key=True, index=True)
    ticket_id = Column(Integer, ForeignKey("tickets.ticket_id"), nullable=True)
    author_id = Column(Integer, ForeignKey("users.user_id"), nullable=True)
    comment_text = Column(Text, nullable=False)
    is_internal_only = Column(Boolean, default=False)
    created_at = Column(DateTime, server_default=func.now())