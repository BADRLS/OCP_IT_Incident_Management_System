import jwt
import os
import uuid
import shutil
from fastapi import FastAPI, Depends, HTTPException, status, File, UploadFile, Form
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
from sqlalchemy import text

models.Base.metadata.create_all(bind=engine)

# Ensure uploads directory exists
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
    # Attempt to add ai_escalated column if it doesn't exist
    try:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE tickets ADD COLUMN IF NOT EXISTS ai_escalated BOOLEAN DEFAULT FALSE NOT NULL;"))
    except Exception:
        # Catch errors if database dialect doesn't support IF NOT EXISTS (e.g. older SQLite, postgres)
        try:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE tickets ADD COLUMN ai_escalated BOOLEAN DEFAULT FALSE NOT NULL;"))
        except Exception:
            pass

    # Seed initial categories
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
    
@app.get("/")
def read_root():
    return {"message": "Welcome to the OCP IT Helpdesk API"}

@app.post("/tickets", response_model=schemas.TicketResponse)
def create_ticket(ticket: schemas.TicketCreate, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    # Step 1: NLP Categorization via spaCy
    guessed_category_name = ai.classify_ticket_category(ticket.description)
    category = db.query(models.Category).filter(models.Category.category_name == guessed_category_name).first()
    category_id = category.category_id if category else None

    # Step 2: NLP Sentiment analysis & urgency calculation
    base_priority = calculate_priority(ticket.impact, ticket.urgency)
    panic_score = ai.analyze_ticket_urgency(ticket.description)
    
    # If standard logic computes P3, but sentiment score <= -0.4, override to P2 and set ai_escalated flag
    priority = base_priority
    ai_escalated = False
    if base_priority == "P3 - Medium" and panic_score <= -0.4:
        priority = "P2 - High"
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
    
    # Security check: only the ticket owner (requester) or IT technician/admin can upload/modify
    if ticket.requester_id != current_user.user_id and current_user.role_id not in [1, 2]:
        raise HTTPException(status_code=403, detail="Not authorized to edit this ticket")
        
    # Validate mime-type
    if not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Only image uploads are allowed")
        
    # Validate file size (max 5MB)
    MAX_FILE_SIZE = 5 * 1024 * 1024  # 5MB
    file.file.seek(0, 2)
    file_size = file.file.tell()
    file.file.seek(0)
    
    if file_size > MAX_FILE_SIZE:
        raise HTTPException(status_code=400, detail="File size exceeds the 5MB limit")
        
    # Generate unique filename using uuid
    file_extension = os.path.splitext(file.filename)[1]
    if not file_extension:
        file_extension = ".png"
    unique_filename = f"{uuid.uuid4()}{file_extension}"
    
    # Save the file using the storage abstraction client
    try:
        attachment_url = storage_client.save_file(file, unique_filename)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Could not save file: {str(e)}")
        
    # Update the ticket's attachment_url
    ticket.attachment_url = attachment_url
    
    db.commit()
    db.refresh(ticket)
    return ticket

@app.get("/tickets/queue", response_model=List[schemas.TicketResponse])
# --- Modified for Frontend Integration & Security: Enforce JWT validation ---
def get_tickets(db:Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    tickets = db.query(models.Ticket).filter(models.Ticket.status != "Closed").order_by(models.Ticket.priority).all()
    return tickets

@app.patch("/tickets/{ticket_id}", response_model=schemas.TicketResponse)
# --- Modified for Frontend Integration & Security: Enforce JWT validation ---
def update_ticket_status(ticket_id: int,updated_ticket: schemas.TicketUpdate, db: Session = Depends(get_db),current_user: models.User = Depends(get_current_user)):
    ticket = db.query(models.Ticket).filter(models.Ticket.ticket_id == ticket_id).first()
    if ticket is None:
        raise HTTPException(status_code=404, detail="Ticket not found")
    ticket.status = updated_ticket.status
    ticket.assigned_technician_id = updated_ticket.assigned_technician_id
    db.commit()
    db.refresh(ticket)
    return ticket

@app.post("/users", response_model = schemas.UserResponse)
def createUser(user: schemas.UserCreate, db: Session = Depends(get_db)):
    secure_hash = getPasswordHash(user.password)
    new_user = models.User(
        email=user.email,
        password_hash=secure_hash,
        first_name=user.first_name,
        last_name=user.last_name,
        # --- Modified for Least Privilege Role: Default to None (Standard Employee) ---
        role_id=None,
        # -------------------------------------------------------------------------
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


# --- Added for Frontend Integration ---
@app.get("/users/me", response_model=schemas.UserResponse)
def get_current_user_profile(current_user: models.User = Depends(get_current_user)):
    """
    Returns the currently logged-in user profile details (ID, name, email, department, role).
    """
    return current_user

@app.get("/users", response_model=List[schemas.UserResponse])
def list_all_users(db: Session = Depends(get_db), token: str = Depends(oauth2_scheme)):
    """
    Returns a list of all users, useful for assigning technicians to incidents.
    """
    return db.query(models.User).all()

# --- Added for Least Privilege & Manager Elevation Workflow ---
def verify_manager(current_user: models.User = Depends(get_current_user)):
    """
    Dependency that enforces that only users with role_id == 2 (IT technician/Manager role) can access endpoints.
    """
    if current_user.role_id != 2:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only IT Managers/Administrators are authorized to perform this action."
        )
    return current_user

@app.patch("/users/{target_user_id}/role", response_model=schemas.UserResponse)
def upgrade_user_role(
    target_user_id: int, 
    new_role_id: int, 
    db: Session = Depends(get_db),
    manager: models.User = Depends(verify_manager)
):
    """
    Elevates or modifies a user's role. Restricted to IT Managers/Administrators.
    """
    target_user = db.query(models.User).filter(models.User.user_id == target_user_id).first()
    if target_user is None:
        raise HTTPException(status_code=404, detail="User not found")
        
    if new_role_id == 0:
        # Role ID 0 is a special indicator to demote the user to standard Employee (role_id = None)
        target_user.role_id = None
    else:
        role = db.query(models.Role).filter(models.Role.role_id == new_role_id).first()
        if role is None:
            raise HTTPException(status_code=400, detail="Invalid role ID")
        target_user.role_id = new_role_id
        
    db.commit()
    db.refresh(target_user)
    return target_user
# -------------------------------------------------------------

