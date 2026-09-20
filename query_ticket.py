from app.database import SessionLocal
from app import models

db = SessionLocal()
ticket = db.query(models.Ticket).filter(models.Ticket.ticket_id == 12).first()
if ticket:
    print("TICKET DETAILS:")
    print(f"Ticket ID: {ticket.ticket_id}")
    print(f"Priority: {ticket.priority}")
    print(f"AI Escalated: {ticket.ai_escalated}")
    print(f"Category ID: {ticket.category_id}")
    print(f"Description: {ticket.description}")
else:
    print("Ticket not found")
db.close()
