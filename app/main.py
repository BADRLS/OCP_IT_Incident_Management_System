import jwt
import os
import sys
import uuid
import shutil
from datetime import datetime
from fastapi import FastAPI, Depends, HTTPException, status, File, UploadFile, Form, BackgroundTasks
from fastapi.responses import FileResponse
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from app import models, schemas
from .database import engine, SessionLocal
from sqlalchemy.orm import Session
from typing import List
from .security import getPasswordHash, verifyPassword, create_access_token
from .storage import storage_client
from . import security
from . import ai
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text, func
import smtplib
from email.message import EmailMessage
from dotenv import load_dotenv

load_dotenv()

SENDER_EMAIL = os.getenv("EMAIL")
SENDER_PASSWORD = os.getenv("PASSWORD")

models.Base.metadata.create_all(bind=engine)

# [EN] Ensure uploads directory exists
# [FR] S'assurer que le répertoire de téléchargements existe
os.makedirs("uploads", exist_ok=True)

app = FastAPI(title="OCP IT Helpdesk API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"], 
    allow_credentials=True,
    allow_methods=["*"], 
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")

@app.on_event("startup")
def startup_event():
    # [EN] Attempt to add ai_escalated column if it doesn't exist
    # [FR] Tenter d'ajouter la colonne ai_escalated si elle n'existe pas
    for ddl_if_not_exists, ddl_fallback in [
        (
            "ALTER TABLE tickets ADD COLUMN IF NOT EXISTS ai_escalated BOOLEAN DEFAULT FALSE NOT NULL;",
            "ALTER TABLE tickets ADD COLUMN ai_escalated BOOLEAN DEFAULT FALSE NOT NULL;",
        ),
        (
            "ALTER TABLE tickets ADD COLUMN IF NOT EXISTS closed_at TIMESTAMP NULL;",
            "ALTER TABLE tickets ADD COLUMN closed_at TIMESTAMP NULL;",
        ),
        (
            # Enforces one account per email at the DB level. Fails harmlessly (caught below)
            # if duplicate emails already exist — those must be resolved manually first.
            "CREATE UNIQUE INDEX IF NOT EXISTS ix_users_email_unique ON users (email);",
            "CREATE UNIQUE INDEX ix_users_email_unique ON users (email);",
        ),
    ]:
        try:
            with engine.begin() as conn:
                conn.execute(text(ddl_if_not_exists))
        except Exception:
            try:
                with engine.begin() as conn:
                    conn.execute(text(ddl_fallback))
            except Exception:
                pass

    # [EN] Seed initial categories
    # [FR] Initialiser les catégories par défaut
    db = SessionLocal()
    try:
        for cat_name in ["Network", "Hardware", "Software"]:
            exists = db.query(models.Category).filter(models.Category.category_name == cat_name).first()
            if not exists:
                db.add(models.Category(category_name=cat_name))
        db.commit()
    except Exception as e:
        print(f"Error seeding categories: {e}")
    finally:
        db.close()

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="login")

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

VALID_TICKET_STATUSES = {"Open", "In Progress", "Resolved", "Closed"}

def calculate_priority(impact: schemas.ImpactEnum, urgency: schemas.UrgencyEnum) -> str:
    imp = impact.value
    urg = urgency.value

    if imp == "Whole Company" and urg == "Cannot Work":
        return "P1 - Critical"
    elif (imp == "My Department" and urg == "Cannot Work") or (imp == "Whole Company" and urg == "Can Work but Impaired"):
        return "P2 - High"
    elif (imp == "Just Me" and urg == "Cannot Work") or (imp == "My Department" and urg == "Can Work but Impaired"):
        return "P3 - Medium"
    else:
        return "P4 - Low"
def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    try:
        payload = jwt.decode(token, security.SECRET_KEY, algorithms=security.ALGORITHM)
        user_id: str = payload.get("sub")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid Keycard")

    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Keycard has expired. Please log in again.")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Forged or invalid Keycard.")

    user = db.query(models.User).filter(models.User.user_id == int(user_id)).first()
    if user is None:
        raise HTTPException(status_code=401, detail="User no longer exists")

    return user

# [EN] Role-based access dependencies
# [FR] Dépendances d'accès basées sur les rôles
# [EN] Defined here (before any route) so FastAPI can resolve Depends() at import time.
# [FR] Définies ici (avant toute route) pour que FastAPI puisse résoudre Depends() lors de l'importation.

def verify_technician(current_user: models.User = Depends(get_current_user)):
    """
    # [EN] Allows both Technicians (role_id=1) and Admins (role_id=2).
    # [FR] Autorise à la fois les Techniciens (role_id=1) et les Administrateurs (role_id=2).
    # [EN] Used for read-heavy endpoints like analytics and predictions.
    # [FR] Utilisé pour les points de terminaison à forte lecture comme les analyses et les prédictions.
    """
    if current_user.role_id not in [1, 2]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only IT Technicians and Administrators can access this resource."
        )
    return current_user

def verify_manager(current_user: models.User = Depends(get_current_user)):
    """
    # [EN] Allows Admins only (role_id=2).
    # [FR] Autorise uniquement les Administrateurs (role_id=2).
    # [EN] Used for destructive/administrative actions like user role management.
    # [FR] Utilisé pour les actions destructrices/administratives comme la gestion des rôles des utilisateurs.
    """
    if current_user.role_id != 2:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only IT Administrators are authorized to perform this action."
        )
    return current_user

def send_confirmation_email(user_email: str, ticket: schemas.TicketResponse, category_name: str = ""):
    if not SENDER_EMAIL or not SENDER_PASSWORD:
        print("Email credentials not configured. Skipping confirmation email.")
        return

    suggestions = ai.generate_self_help_suggestions(ticket.title, ticket.description, category_name)

    suggestions_block = ""
    if suggestions:
        items_html = "".join(f'<li style="margin-bottom:6px;">{s}</li>' for s in suggestions)
        suggestions_block = f"""
        <div style="margin-top:24px;padding:16px 20px;background-color:#f0fdf4;border-left:4px solid #16a34a;border-radius:6px;">
          <h3 style="margin:0 0 8px 0;color:#15803d;font-size:1rem;font-weight:bold;">&#128161; While You Wait — Self-Help Steps</h3>
          <p style="margin:0 0 12px 0;color:#166534;font-size:0.9em;">These steps may help resolve your issue while our team reviews your ticket:</p>
          <ol style="margin:0;padding-left:20px;color:#1f2937;line-height:1.8;">
            {items_html}
          </ol>
          <p style="margin:12px 0 0 0;font-size:0.78em;color:#6b7280;font-style:italic;">AI-generated suggestions — your ticket is still being handled by IT support.</p>
        </div>"""

    priority_is_high = "High" in ticket.priority or "Critical" in ticket.priority
    priority_bg = "#fee2e2" if priority_is_high else "#e0f2fe"
    priority_color = "#991b1b" if priority_is_high else "#0369a1"

    msg = EmailMessage()
    msg["Subject"] = f"Ticket {ticket.ticket_id} - Confirmation"
    msg["From"] = SENDER_EMAIL
    msg["To"] = user_email
    msg.set_content(f"Your ticket #{ticket.ticket_id} has been created.\nTitle: {ticket.title}\nStatus: {ticket.status}\nPriority: {ticket.priority}")

    html_content = f"""
    <html>
      <body style="font-family: Arial, sans-serif; color: #333; line-height: 1.6; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eaeaea; border-radius: 8px;">
        <h2 style="color: #2563eb; margin-bottom: 5px;">Ticket #{ticket.ticket_id} Created</h2>
        <p style="font-size: 16px; margin-top: 0;">Thank you for using our IT Helpdesk System. We have received your request.</p>

        <table style="width: 100%; border-collapse: collapse; margin-top: 20px;">
          <tr style="background-color: #f8fafc;">
            <td style="padding: 12px; border-bottom: 1px solid #e2e8f0; font-weight: bold; width: 35%; color: #475569;">Title</td>
            <td style="padding: 12px; border-bottom: 1px solid #e2e8f0; font-weight: 500;">{ticket.title}</td>
          </tr>
          <tr>
            <td style="padding: 12px; border-bottom: 1px solid #e2e8f0; font-weight: bold; color: #475569;">Description</td>
            <td style="padding: 12px; border-bottom: 1px solid #e2e8f0;">{ticket.description}</td>
          </tr>
          <tr style="background-color: #f8fafc;">
            <td style="padding: 12px; border-bottom: 1px solid #e2e8f0; font-weight: bold; color: #475569;">Priority</td>
            <td style="padding: 12px; border-bottom: 1px solid #e2e8f0;">
              <span style="background-color: {priority_bg}; color: {priority_color}; padding: 4px 8px; border-radius: 4px; font-weight: bold; font-size: 0.9em;">
                {ticket.priority}
              </span>
            </td>
          </tr>
          <tr>
            <td style="padding: 12px; border-bottom: 1px solid #e2e8f0; font-weight: bold; color: #475569;">Status</td>
            <td style="padding: 12px; border-bottom: 1px solid #e2e8f0;">{ticket.status}</td>
          </tr>
          <tr style="background-color: #f8fafc;">
            <td style="padding: 12px; border-bottom: 1px solid #e2e8f0; font-weight: bold; color: #475569;">Category</td>
            <td style="padding: 12px; border-bottom: 1px solid #e2e8f0;">{category_name or ticket.category_id}</td>
          </tr>
        </table>

        {suggestions_block}

        <p style="margin-top: 25px; font-size: 0.85em; color: #94a3b8; text-align: center;">
          Requester ID: {ticket.requester_id} &bull; AI Escalated: {'Yes' if ticket.ai_escalated else 'No'}
        </p>
      </body>
    </html>
    """
    msg.add_alternative(html_content, subtype='html')
    try:
        with smtplib.SMTP("smtp.gmail.com", 587) as smtp:
            smtp.starttls()
            smtp.login(SENDER_EMAIL, SENDER_PASSWORD)
            smtp.send_message(msg)
    except Exception as e:
        print(f"Error sending email: {e}")

def send_closure_email(user_email: str, ticket: schemas.TicketResponse):
    if not SENDER_EMAIL or not SENDER_PASSWORD:
        print("Email credentials not configured. Skipping closure email.")
        return
    msg = EmailMessage()
    msg["Subject"] = f"Ticket {ticket.ticket_id} - Closure"
    msg["From"] = SENDER_EMAIL
    msg["To"] = user_email
    msg.set_content(f"Your ticket #{ticket.ticket_id} has been closed. Problem solved! \nTitle: {ticket.title}\nStatus: {ticket.status}\nPriority: {ticket.priority}")
    html_content = f"""
    <html>
      <body style="font-family: Arial, sans-serif; color: #333; line-height: 1.6; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eaeaea; border-radius: 8px;">
        <h2 style="color: #2563eb; margin-bottom: 5px;">Ticket #{ticket.ticket_id} Closed</h2>
        <p style="font-size: 16px; margin-top: 0;">Your ticket has been closed. Problem solved!</p>
        <table style="width: 100%; border-collapse: collapse; margin-top: 20px;">
          <tr style="background-color: #f8fafc;">
            <td style="padding: 12px; border-bottom: 1px solid #e2e8f0; font-weight: bold; width: 35%; color: #475569;">Title</td>
            <td style="padding: 12px; border-bottom: 1px solid #e2e8f0; font-weight: 500;">{ticket.title}</td>
          </tr>
          <tr>
            <td style="padding: 12px; border-bottom: 1px solid #e2e8f0; font-weight: bold; color: #475569;">Description</td>
            <td style="padding: 12px; border-bottom: 1px solid #e2e8f0;">{ticket.description}</td>
          </tr>
          <tr style="background-color: #f8fafc;">
            <td style="padding: 12px; border-bottom: 1px solid #e2e8f0; font-weight: bold; color: #475569;">Priority</td>
            <td style="padding: 12px; border-bottom: 1px solid #e2e8f0;">
              <span style="background-color: {'#fee2e2' if 'High' in ticket.priority or 'Critical' in ticket.priority else '#e0f2fe'}; color: {'#991b1b' if 'High' in ticket.priority or 'Critical' in ticket.priority else '#0369a1'}; padding: 4px 8px; border-radius: 4px; font-weight: bold; font-size: 0.9em;">
                {ticket.priority}
              </span>
            </td>
          </tr>
          <tr>
            <td style="padding: 12px; border-bottom: 1px solid #e2e8f0; font-weight: bold; color: #475569;">Status</td>
            <td style="padding: 12px; border-bottom: 1px solid #e2e8f0;">{ticket.status}</td>
          </tr>
          <tr style="background-color: #f8fafc;">
            <td style="padding: 12px; border-bottom: 1px solid #e2e8f0; font-weight: bold; color: #475569;">Category ID</td>
            <td style="padding: 12px; border-bottom: 1px solid #e2e8f0;">{ticket.category_id}</td>
          </tr>
        </table>
        <p style="margin-top: 25px; font-size: 0.85em; color: #94a3b8; text-align: center;">
          Requester ID: {ticket.requester_id} &bull; AI Escalated: {'Yes' if ticket.ai_escalated else 'No'}
        </p>
      </body>
    </html>
    """
    msg.add_alternative(html_content, subtype='html')
    try:
        with smtplib.SMTP("smtp.gmail.com", 587) as smtp:
            smtp.starttls()
            smtp.login(SENDER_EMAIL, SENDER_PASSWORD)
            smtp.send_message(msg)
    except Exception as e:
        print(f"Error sending email: {e}")




@app.post("/tickets", response_model=schemas.TicketResponse)
def create_ticket(ticket: schemas.TicketCreate, background_tasks: BackgroundTasks, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    
    guessed_category_name = ai.classify_ticket_category(ticket.description)
    category = db.query(models.Category).filter(models.Category.category_name == guessed_category_name).first()
    category_id = category.category_id if category else None

    base_priority = calculate_priority(ticket.impact, ticket.urgency)
    panic_score = ai.analyze_ticket_urgency(ticket.description)
    has_urgency = ai.has_urgency_signals(ticket.title, ticket.description)

    priority = base_priority
    ai_escalated = False
    # Require both a strongly negative sentiment AND explicit urgency keywords so that
    # routine "something is broken" negativity does not trigger escalation on its own.
    if base_priority == "P3 - Medium" and panic_score <= -0.6 and has_urgency:
        priority = "P2 - High"
        ai_escalated = True

    if base_priority == "P4 - Low" and panic_score <= -0.6 and has_urgency:
        priority = "P3 - Medium"
        ai_escalated = True
        
    new_ticket = models.Ticket(
        title=ticket.title,
        description=ticket.description,
        ticket_type="Incident",
        priority=priority,
        status="Open",
        requester_id=current_user.user_id,
        category_id=category_id,
        ai_escalated=ai_escalated
    )
    db.add(new_ticket)
    db.commit()
    db.refresh(new_ticket)
    background_tasks.add_task(send_confirmation_email, current_user.email, new_ticket, guessed_category_name)
    return new_ticket

@app.post("/tickets/{ticket_id}/screenshot", response_model=schemas.TicketResponse)
def upload_ticket_screenshot(
    ticket_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    ticket = db.query(models.Ticket).filter(models.Ticket.ticket_id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    
    # [EN] Security check: only the ticket owner (requester) or IT technician/admin can upload/modify
    # [FR] Contrôle de sécurité : seul le créateur du ticket ou le technicien/admin IT peut modifier
    if ticket.requester_id != current_user.user_id and current_user.role_id not in [1, 2]:
        raise HTTPException(status_code=403, detail="Not authorized to edit this ticket")
        
    # [EN] Validate mime-type
    # [FR] Valider le type MIME
    if not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Only image uploads are allowed")
        
    # [EN] Validate file size (max 5MB)
    # [FR] Valider la taille du fichier (max 5 Mo)
    MAX_FILE_SIZE = 5 * 1024 * 1024  # 5MB
    file.file.seek(0, 2)
    file_size = file.file.tell()
    file.file.seek(0)
    
    if file_size > MAX_FILE_SIZE:
        raise HTTPException(status_code=400, detail="File size exceeds the 5MB limit")
        
    # [EN] Generate unique filename using uuid
    # [FR] Générer un nom de fichier unique avec uuid
    file_extension = os.path.splitext(file.filename)[1]
    if not file_extension:
        file_extension = ".png"
    unique_filename = f"{uuid.uuid4()}{file_extension}"
    
    # [EN] Save the file using the storage abstraction client
    # [FR] Enregistrer le fichier en utilisant le client d'abstraction de stockage
    try:
        attachment_url = storage_client.save_file(file, unique_filename)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Could not save file: {str(e)}")
        
    # [EN] Update the ticket's attachment_url
    # [FR] Mettre à jour l'URL de la pièce jointe du ticket
    ticket.attachment_url = attachment_url
    
    db.commit()
    db.refresh(ticket)
    return ticket

@app.get("/tickets/my", response_model=List[schemas.TicketResponse])
def get_my_tickets(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """
    # [EN] Returns only the tickets submitted by the currently logged-in user.
    # [FR] Retourne uniquement les tickets soumis par l'utilisateur actuellement connecté.
    """
    return (
        db.query(models.Ticket)
        .filter(models.Ticket.requester_id == current_user.user_id)
        .order_by(models.Ticket.created_at.desc())
        .all()
    )

@app.get("/tickets/queue", response_model=List[schemas.TicketResponse])
def get_tickets(
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(verify_technician)
):
    """
    # [EN] Returns the open ticket queue. Restricted to Technicians/Admins. Supports pagination.
    # [FR] Retourne la file d'attente des tickets ouverts. Réservé aux Techniciens/Admins. Prend en charge la pagination.
    """
    return (
        db.query(models.Ticket)
        .filter(models.Ticket.status != "Closed")
        .order_by(models.Ticket.priority)
        .offset(skip)
        .limit(limit)
        .all()
    )

@app.patch("/tickets/{ticket_id}", response_model=schemas.TicketResponse)
def update_ticket_status(ticket_id: int,updated_ticket: schemas.TicketUpdate, background_tasks: BackgroundTasks, db: Session = Depends(get_db),current_user: models.User = Depends(verify_technician)):
    ticket = db.query(models.Ticket).filter(models.Ticket.ticket_id == ticket_id).first()
    if ticket is None:
        raise HTTPException(status_code=404, detail="Ticket not found")
    if updated_ticket.status and updated_ticket.status not in VALID_TICKET_STATUSES:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid status '{updated_ticket.status}'. Must be one of: {', '.join(sorted(VALID_TICKET_STATUSES))}"
        )
    if updated_ticket.assigned_technician_id and ticket.assigned_technician_id != updated_ticket.assigned_technician_id:
        active_tickets_count = db.query(models.Ticket).filter(
            models.Ticket.assigned_technician_id == updated_ticket.assigned_technician_id, 
            models.Ticket.status.in_(["Open", "In Progress"]) 
        ).count()
        if active_tickets_count >= 5:
            raise HTTPException(
                status_code=400,
                detail="Technician is already assigned to 5 tickets"
            )
    if updated_ticket.status:
        ticket.status = updated_ticket.status
    if updated_ticket.assigned_technician_id:
        ticket.assigned_technician_id = updated_ticket.assigned_technician_id
    if ticket.status == "Closed":
        if ticket.closed_at is None:
            ticket.closed_at = datetime.utcnow()
        requester = db.query(models.User).filter(models.User.user_id == ticket.requester_id).first()
        background_tasks.add_task(send_closure_email, requester.email, ticket)
    db.commit()
    db.refresh(ticket)
    return ticket

@app.post("/users", response_model = schemas.UserResponse)
def createUser(user: schemas.UserCreate, db: Session = Depends(get_db)):
    existing_user = db.query(models.User).filter(models.User.email == user.email).first()
    if existing_user:
        raise HTTPException(status_code=400, detail="An account with this email already exists")

    secure_hash = getPasswordHash(user.password)
    new_user = models.User(
        email=user.email,
        password_hash=secure_hash,
        first_name=user.first_name,
        last_name=user.last_name,
        role_id=None,
        department=user.department,
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    return new_user

@app.post("/roles", response_model = schemas.RoleResponse)
def createRole(role: schemas.RoleCreate, db:Session = Depends(get_db)):
    new_role = models.Role(
        role_name=role.role_name,
    )
    db.add(new_role)
    db.commit()
    db.refresh(new_role)
    return new_role

@app.post("/login")
def login(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.email == form_data.username).first()
    if not user or not verifyPassword(form_data.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail={"msg":"incorect email or password"})
    access_token = create_access_token(data={"sub": str(user.user_id), "email": user.email})
    return {"access_token": access_token, "token_type": "bearer"}


# [EN] Added for Frontend Integration
# [FR] Ajouté pour l'intégration front-end
@app.get("/users/me", response_model=schemas.UserResponse)
def get_current_user_profile(current_user: models.User = Depends(get_current_user)):
    """
    # [EN] Returns the currently logged-in user profile details (ID, name, email, department, role).
    # [FR] Retourne les détails du profil de l'utilisateur connecté (ID, nom, email, département, rôle).
    """
    return current_user

@app.get("/users/technicians", response_model=List[schemas.TechnicianBriefResponse])
def list_technicians(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """
    # [EN] Returns id + name for every Technician/Admin user. Accessible to all authenticated users.
    # [FR] Retourne l'id et le nom pour chaque Technicien/Admin. Accessible à tous les utilisateurs authentifiés.
    """
    return (
        db.query(models.User)
        .filter(models.User.role_id.in_([1, 2]))
        .all()
    )

@app.get("/users", response_model=List[schemas.UserResponse])
def list_all_users(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(verify_technician)
):
    """
    # [EN] Returns the full user directory. Restricted to Technicians and Admins.
    # [FR] Retourne l'annuaire complet des utilisateurs. Réservé aux Techniciens et Administrateurs.
    """
    return db.query(models.User).all()

@app.patch("/users/{target_user_id}/role", response_model=schemas.UserResponse)
def upgrade_user_role(
    target_user_id: int,
    new_role_id: int,
    db: Session = Depends(get_db),
    manager: models.User = Depends(verify_manager)
):
    """
    # [EN] Elevates or modifies a user's role. Restricted to IT Administrators.
    # [FR] Élève ou modifie le rôle d'un utilisateur. Réservé aux Administrateurs IT.
    """
    target_user = db.query(models.User).filter(models.User.user_id == target_user_id).first()
    if target_user is None:
        raise HTTPException(status_code=404, detail="User not found")

    if new_role_id == 0:
        # [EN] Role ID 0 is a special indicator to demote the user to standard Employee
        # [FR] L'ID de rôle 0 indique de rétrograder l'utilisateur en Employé standard
        target_user.role_id = None
    else:
        role = db.query(models.Role).filter(models.Role.role_id == new_role_id).first()
        if role is None:
            raise HTTPException(status_code=400, detail="Invalid role ID")
        target_user.role_id = new_role_id

    db.commit()
    db.refresh(target_user)
    return target_user

@app.get("/analytics")
def get_analytics(db: Session = Depends(get_db), current_user: models.User = Depends(verify_manager)):
    # [EN] 1. Status Distribution
    # [FR] 1. Répartition des statuts
    raw_status_counts = db.query(
        models.Ticket.status, 
        func.count(models.Ticket.ticket_id)
    ).group_by(models.Ticket.status).all()
    status_counts = [{"status": status, "count": count} for status, count in raw_status_counts]
   
    # [EN] 2. Priority Distribution
    # [FR] 2. Répartition des priorités
    raw_priority_counts = db.query(
        models.Ticket.priority, 
        func.count(models.Ticket.ticket_id)
    ).group_by(models.Ticket.priority).all()
    priority_counts = [{"priority": priority, "count": count} for priority, count in raw_priority_counts]

    # [EN] 3. AI Escalation Rate
    # [FR] 3. Taux d'escalade IA
    total_tickets = db.query(func.count(models.Ticket.ticket_id)).scalar()
    ai_escalation_number = db.query(func.count(models.Ticket.ticket_id)).filter(models.Ticket.ai_escalated == True).scalar()
    
    ai_escalation_rate = (ai_escalation_number / total_tickets * 100) if total_tickets > 0 else 0
    
    # [EN] 4. Tickets by category
    # [FR] 4. Tickets par catégorie
    raw_category_counts = db.query(
        models.Category.category_name, 
        func.count(models.Ticket.ticket_id)
    ).join(models.Ticket).group_by(models.Category.category_name).all()
    category_counts = [{"category": category, "count": count} for category, count in raw_category_counts]

    return {
        "status_distribution": status_counts,
        "priority_distribution": priority_counts,
        "ai_escalation_rate": round(ai_escalation_rate, 1),
        "category_distribution": category_counts
    }


# [EN] Comment endpoints
# [FR] Points de terminaison des commentaires

@app.post("/tickets/{ticket_id}/comments", response_model=schemas.CommentResponse)
def add_comment(
    ticket_id: int,
    comment: schemas.CommentCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """
    # [EN] Add a comment to a ticket. Employees only comment on their own tickets. Technicians/Admins can post internal notes.
    # [FR] Ajouter un commentaire à un ticket. Les employés ne commentent que leurs tickets. Les techniciens/admins peuvent publier des notes internes.
    """
    ticket = db.query(models.Ticket).filter(models.Ticket.ticket_id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")

    is_staff = current_user.role_id in [1, 2]
    if not is_staff:
        if ticket.requester_id != current_user.user_id:
            raise HTTPException(status_code=403, detail="Not authorized to comment on this ticket")
        if comment.is_internal_only:
            raise HTTPException(status_code=403, detail="Employees cannot post internal-only notes")

    new_comment = models.Ticket_Comment(
        ticket_id=ticket_id,
        author_id=current_user.user_id,
        comment_text=comment.comment_text,
        is_internal_only=comment.is_internal_only,
    )
    db.add(new_comment)
    db.commit()
    db.refresh(new_comment)
    return new_comment


@app.get("/tickets/{ticket_id}/comments", response_model=List[schemas.CommentResponse])
def get_comments(
    ticket_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """
    # [EN] Retrieve comments for a ticket. Employees see public notes, Technicians see all.
    # [FR] Récupérer les commentaires d'un ticket. Les employés voient les notes publiques, les Techniciens voient tout.
    """
    ticket = db.query(models.Ticket).filter(models.Ticket.ticket_id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")

    is_staff = current_user.role_id in [1, 2]
    query = db.query(models.Ticket_Comment).filter(models.Ticket_Comment.ticket_id == ticket_id)

    if not is_staff:
        if ticket.requester_id != current_user.user_id:
            raise HTTPException(status_code=403, detail="Not authorized")
        query = query.filter(models.Ticket_Comment.is_internal_only == False)  # noqa: E712

    return query.order_by(models.Ticket_Comment.created_at.asc()).all()


# [EN] Prediction endpoints
# [FR] Points de terminaison de prédiction

from . import predictions as pred
from . import ml_models, ml_features

@app.get("/predictions/peak-hours")
def predict_peak_hours(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(verify_manager),
):
    """
    # [EN] Returns the busiest hour and day of the week based on historical submissions.
    # [FR] Retourne l'heure et le jour les plus chargés en fonction de l'historique des requêtes.
    """
    return pred.get_peak_hours_analysis(db)


@app.get("/predictions/trends")
def predict_category_trends(
    days: int = 30,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(verify_manager),
):
    """
    # [EN] Compares ticket volume per category over current vs previous periods.
    # [FR] Compare le volume de tickets par catégorie sur les périodes actuelles et précédentes.
    """
    return pred.get_category_trends(db, days)


@app.get("/predictions/recurring")
def predict_recurring_issues(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(verify_manager),
):
    """
    # [EN] Detects ticket categories that recur on a consistent time interval.
    # [FR] Détecte les catégories de tickets qui se répètent à intervalles réguliers.
    """
    return pred.detect_recurring_issues(db)


@app.get("/predictions/volume")
def predict_ticket_volume(
    days_ahead: int = 7,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(verify_manager),
):
    """
    # [EN] Forecasts daily ticket volume for the next `days_ahead` days.
    # [FR] Prévoit le volume quotidien de tickets pour les prochains jours `days_ahead`.
    """
    return pred.get_volume_forecast(db, days_ahead)


@app.get("/predictions/resolution")
def predict_resolution_time(
    category_id: int,
    priority: str = "P4 - Low",
    db: Session = Depends(get_db),
    current_user: models.User = Depends(verify_manager),
):
    """
    # [EN] Predicts resolution time based on category and priority.
    # [FR] Prédit le temps de résolution en fonction de la catégorie et de la priorité.
    """
    model = next(m for m in ml_models.REGISTRY if isinstance(m, ml_models.ResolutionTimeModel))
    return model.predict(db, category_id=category_id, priority=priority)


@app.get("/predictions/models")
def get_models_status(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(verify_manager),
):
    """
    # [EN] Dashboard showing readiness of every registered ML prediction model.
    # [FR] Tableau de bord indiquant l'état de préparation de chaque modèle ML.
    """
    return {
        "models": [m.status(db) for m in ml_models.REGISTRY],
        "note": (
            "Models with status 'ready_to_upgrade' have enough data. "
            "Follow the GRADUATION PATH in ml_models.py to activate the real model."
        ),
    }


@app.get("/predictions/export")
def export_training_data(
    closed_only: bool = False,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(verify_manager),
):
    """
    # [EN] Exports all ticket feature vectors as structured JSON for offline ML experimentation.
    # [FR] Exporte tous les vecteurs de caractéristiques sous forme JSON pour l'expérimentation ML.
    """
    features = ml_features.extract_all_features(db, closed_only=closed_only)
    return {
        "count": len(features),
        "closed_only": closed_only,
        "feature_schema_version": "v1",
        "features": features,
    }

# [EN] Frontend static files and SPA catch-all
if getattr(sys, 'frozen', False):
    base_dir = sys._MEIPASS
else:
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

frontend_dist = os.path.join(base_dir, "frontend", "dist")

assets_dir = os.path.join(frontend_dist, "assets")
if os.path.isdir(assets_dir):
    app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

@app.get("/{full_path:path}")
def serve_frontend(full_path: str):
    path = os.path.join(frontend_dist, full_path)
    if os.path.exists(path) and os.path.isfile(path):
        return FileResponse(path)
    index_path = os.path.join(frontend_dist, "index.html")
    if os.path.exists(index_path):
        return FileResponse(index_path)
    return {"message": "Welcome to the OCP IT Helpdesk API (Frontend not bundled correctly)"}