from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from enum import Enum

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

class ImpactEnum(str, Enum):
    just_me = "Just Me"
    department = "My Department"
    company = "Whole Company"

class UrgencyEnum(str, Enum):
    cannot_work = "Cannot Work"
    impaired = "Can Work but Impaired"

class TicketCreate(BaseModel):
    title: str
    description: str
    impact: ImpactEnum   
    urgency: UrgencyEnum 

class TicketResponse(TicketBase):
    ticket_id: int
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True

class TicketUpdate(BaseModel):
    status: Optional[str] = "Closed"
    assigned_technician_id: Optional[int] = None

class UserCreate(BaseModel):
    first_name: str
    last_name: str
    email: str
    password: str
    department: str

class UserResponse(BaseModel):
    user_id: int
    first_name: str
    last_name: str
    email: str
    department: str
    role_id: Optional[int] = None # Added for frontend role verification
    created_at: Optional[datetime] = None
    class Config:
        from_attributes = True
    
class RoleCreate(BaseModel):
    role_name: str

class RoleResponse(BaseModel):
    role_id: int
    role_name: str
    class Config:
        from_attributes = True


