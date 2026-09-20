import pytest
from app.models import Role, User, Ticket

@pytest.fixture(autouse=True)
def setup_roles(db_session):
    """
    Automatically sets up standard roles (ID 1: technician/employee, ID 2: IT technician) 
    in the temporary database before each integration test runs.
    """
    tech_role = Role(role_id=1, role_name="technician")
    admin_role = Role(role_id=2, role_name="admin")
    db_session.add(tech_role)
    db_session.add(admin_role)
    db_session.commit()

def test_user_registration(client):
    # Test POST /users endpoint - role_id removed from payload, defaults to 1
    response = client.post("/users", json={
        "first_name": "Badr",
        "last_name": "Ejjably",
        "email": "badr@ocp.ma",
        "password": "securepassword123",
        "department": "IT"
    })
    assert response.status_code == 200
    data = response.json()
    assert data["email"] == "badr@ocp.ma"
    assert "user_id" in data
    assert data["department"] == "IT"
    assert data["role_id"] is None # Defaults to None (Employee)

def test_user_registration_rejects_duplicate_email(client):
    # First registration succeeds
    first_res = client.post("/users", json={
        "first_name": "Badr",
        "last_name": "Ejjably",
        "email": "badr@ocp.ma",
        "password": "securepassword123",
        "department": "IT"
    })
    assert first_res.status_code == 200

    # Second registration with the same email must be rejected
    second_res = client.post("/users", json={
        "first_name": "Imposter",
        "last_name": "Account",
        "email": "badr@ocp.ma",
        "password": "differentpassword456",
        "department": "Finance"
    })
    assert second_res.status_code == 400
    assert second_res.json()["detail"] == "An account with this email already exists"

def test_user_registration_rejects_invalid_email_format(client):
    response = client.post("/users", json={
        "first_name": "Badr",
        "last_name": "Ejjably",
        "email": "not-an-email",
        "password": "securepassword123",
        "department": "IT"
    })
    assert response.status_code == 422

def test_user_login(client):
    # Register a test user
    client.post("/users", json={
        "first_name": "Badr",
        "last_name": "Ejjably",
        "email": "badr@ocp.ma",
        "password": "securepassword123",
        "department": "IT"
    })
    
    # Test POST /login with Form Data
    response = client.post("/login", data={
        "username": "badr@ocp.ma",
        "password": "securepassword123"
    })
    assert response.status_code == 200
    data = response.json()
    assert "access_token" in data
    assert data["token_type"] == "bearer"

def test_profile_retrieval(client):
    # Register user
    client.post("/users", json={
        "first_name": "Badr",
        "last_name": "Ejjably",
        "email": "badr@ocp.ma",
        "password": "securepassword123",
        "department": "IT"
    })
    
    # Log in
    login_res = client.post("/login", data={
        "username": "badr@ocp.ma",
        "password": "securepassword123"
    })
    token = login_res.json()["access_token"]
    
    # Test GET /users/me
    response = client.get("/users/me", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 200
    data = response.json()
    assert data["email"] == "badr@ocp.ma"
    assert data["role_id"] is None # Registered user is default employee (None)
    assert data["first_name"] == "Badr"

def test_security_locks(client):
    # Verify accessing protected queue without token fails with 401
    response = client.get("/tickets/queue")
    assert response.status_code == 401
    
    # Verify accessing with forged token fails with 401
    response_forged = client.get("/tickets/queue", headers={"Authorization": "Bearer fake_token_signature"})
    assert response_forged.status_code == 401

def test_ticket_creation_and_queue(client, db_session):
    # Register user
    client.post("/users", json={
        "first_name": "Badr",
        "last_name": "Ejjably",
        "email": "badr@ocp.ma",
        "password": "securepassword123",
        "department": "Production"
    })

    # Log in
    login_res = client.post("/login", data={
        "username": "badr@ocp.ma",
        "password": "securepassword123"
    })
    token = login_res.json()["access_token"]

    # Test POST /tickets (creates a ticket)
    ticket_res = client.post("/tickets", json={
        "title": "Machine overheating in Sector 3",
        "description": "Temperature readings exceed limits. Secondary cooling system unresponsive.",
        "impact": "Whole Company",
        "urgency": "Cannot Work"
    }, headers={"Authorization": f"Bearer {token}"})

    assert ticket_res.status_code == 200
    ticket_data = ticket_res.json()
    assert ticket_data["title"] == "Machine overheating in Sector 3"
    assert ticket_data["priority"] == "P1 - Critical" # Assert priority logic resolved
    assert ticket_data["status"] == "Open"

    # /tickets/queue is restricted to Technicians/Admins — promote the user before reading it
    db_user = db_session.query(User).filter(User.email == "badr@ocp.ma").first()
    db_user.role_id = 1
    db_session.commit()

    # Test GET /tickets/queue
    queue_res = client.get("/tickets/queue", headers={"Authorization": f"Bearer {token}"})
    assert queue_res.status_code == 200
    queue_data = queue_res.json()
    assert len(queue_data) == 1
    assert queue_data[0]["ticket_id"] == ticket_data["ticket_id"]

def test_ticket_assignment_and_status(client, db_session):
    # Register standard user and log in
    client.post("/users", json={
        "first_name": "Badr",
        "last_name": "Ejjably",
        "email": "badr@ocp.ma",
        "password": "securepassword123",
        "department": "Production"
    })
    login_res = client.post("/login", data={"username": "badr@ocp.ma", "password": "securepassword123"})
    token = login_res.json()["access_token"]

    # Create ticket
    ticket_res = client.post("/tickets", json={
        "title": "Mouse broke",
        "description": "Standard USB scroll wheel jammed.",
        "impact": "Just Me",
        "urgency": "Can Work but Impaired"
    }, headers={"Authorization": f"Bearer {token}"})
    ticket_id = ticket_res.json()["ticket_id"]

    # PATCH /tickets/{id} is restricted to Technicians/Admins — promote the user first
    db_user = db_session.query(User).filter(User.email == "badr@ocp.ma").first()
    db_user.role_id = 1
    db_session.commit()

    # Test PATCH /tickets/{id} - Assign and update status
    patch_res = client.patch(f"/tickets/{ticket_id}", json={
        "status": "In Progress",
        "assigned_technician_id": 1 # Assigning to User ID 1 (Badr)
    }, headers={"Authorization": f"Bearer {token}"})
    
    assert patch_res.status_code == 200
    patched_data = patch_res.json()
    assert patched_data["status"] == "In Progress"
    assert patched_data["assigned_technician_id"] == 1

def test_missing_ticket_404(client, db_session):
    # Register and log in
    client.post("/users", json={
        "first_name": "Badr",
        "last_name": "Ejjably",
        "email": "badr@ocp.ma",
        "password": "securepassword123",
        "department": "Production"
    })
    login_res = client.post("/login", data={"username": "badr@ocp.ma", "password": "securepassword123"})
    token = login_res.json()["access_token"]

    # PATCH /tickets/{id} is restricted to Technicians/Admins — promote the user first
    db_user = db_session.query(User).filter(User.email == "badr@ocp.ma").first()
    db_user.role_id = 1
    db_session.commit()

    # Update a ticket ID that does not exist
    response = client.patch("/tickets/9999", json={
        "status": "Resolved",
        "assigned_technician_id": 1
    }, headers={"Authorization": f"Bearer {token}"})
    
    assert response.status_code == 404
    assert response.json()["detail"] == "Ticket not found"

def test_role_elevation_workflow(client, db_session):
    # 1. Register standard user (defaults to role_id=1)
    client.post("/users", json={
        "first_name": "Standard",
        "last_name": "Employee",
        "email": "employee@ocp.ma",
        "password": "password123",
        "department": "Mining"
    })
    
    # 2. Register manager user (defaults to role_id=1 initially)
    client.post("/users", json={
        "first_name": "IT",
        "last_name": "Manager",
        "email": "manager@ocp.ma",
        "password": "password123",
        "department": "IT"
    })
    
    # Manually promote manager to role_id=2 in the database to act as IT Admin
    db_manager = db_session.query(User).filter(User.email == "manager@ocp.ma").first()
    db_manager.role_id = 2
    db_session.commit()
    
    # Log in as manager
    manager_login = client.post("/login", data={"username": "manager@ocp.ma", "password": "password123"})
    manager_token = manager_login.json()["access_token"]
    
    # Log in as standard employee
    emp_login = client.post("/login", data={"username": "employee@ocp.ma", "password": "password123"})
    emp_token = emp_login.json()["access_token"]
    emp_user = db_session.query(User).filter(User.email == "employee@ocp.ma").first()
    emp_id = emp_user.user_id
    
    # Standard employee tries to elevate themselves (must fail with 403)
    fail_res = client.patch(f"/users/{emp_id}/role?new_role_id=2", headers={"Authorization": f"Bearer {emp_token}"})
    assert fail_res.status_code == 403
    
    # IT Manager elevates standard employee to role_id=2 (must succeed with 200)
    success_res = client.patch(f"/users/{emp_id}/role?new_role_id=2", headers={"Authorization": f"Bearer {manager_token}"})
    assert success_res.status_code == 200
    assert success_res.json()["role_id"] == 2
    
    # IT Manager demotes employee back to employee status (new_role_id=0 must succeed and set role_id=None)
    demote_res = client.patch(f"/users/{emp_id}/role?new_role_id=0", headers={"Authorization": f"Bearer {manager_token}"})
    assert demote_res.status_code == 200
    assert demote_res.json()["role_id"] is None
    
    # Elevating to a nonexistent role ID (must fail with 400)
    invalid_res = client.patch(f"/users/{emp_id}/role?new_role_id=99", headers={"Authorization": f"Bearer {manager_token}"})
    assert invalid_res.status_code == 400

def test_ticket_screenshot_upload(client):
    # 1. Register and login a standard user
    client.post("/users", json={
        "first_name": "Badr",
        "last_name": "Ejjably",
        "email": "badr@ocp.ma",
        "password": "securepassword123",
        "department": "Production"
    })
    login_res = client.post("/login", data={"username": "badr@ocp.ma", "password": "securepassword123"})
    token = login_res.json()["access_token"]
    
    # 2. Create a ticket
    ticket_res = client.post("/tickets", json={
        "title": "Need a screenshot test",
        "description": "Just testing the screenshot file upload.",
        "impact": "Just Me",
        "urgency": "Can Work but Impaired"
    }, headers={"Authorization": f"Bearer {token}"})
    ticket_id = ticket_res.json()["ticket_id"]
    
    # 3. Try to upload a text file (should fail with 400 since only images are allowed)
    file_payload_invalid = {"file": ("test.txt", b"dummy content", "text/plain")}
    response_invalid = client.post(
        f"/tickets/{ticket_id}/screenshot",
        files=file_payload_invalid,
        headers={"Authorization": f"Bearer {token}"}
    )
    assert response_invalid.status_code == 400
    assert response_invalid.json()["detail"] == "Only image uploads are allowed"
    
    # 4. Upload a valid image file
    file_payload_valid = {"file": ("screenshot.png", b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR...", "image/png")}
    response_valid = client.post(
        f"/tickets/{ticket_id}/screenshot",
        files=file_payload_valid,
        headers={"Authorization": f"Bearer {token}"}
    )
    assert response_valid.status_code == 200
    data = response_valid.json()
    assert data["attachment_url"] is not None
    assert "uploads/" in data["attachment_url"]

    # 5. Try to upload a very large file (> 5MB)
    large_payload = {"file": ("large_screenshot.png", b"\x89PNG" + b"x" * (5 * 1024 * 1024 + 10), "image/png")}
    response_large = client.post(
        f"/tickets/{ticket_id}/screenshot",
        files=large_payload,
        headers={"Authorization": f"Bearer {token}"}
    )
    assert response_large.status_code == 400
    assert response_large.json()["detail"] == "File size exceeds the 5MB limit"

def test_nlp_priority_escalation_and_categorization(client, db_session):
    # Setup standard categories (handled by startup event normally, but db_session creates empty tables in tests)
    from app.models import Category
    db_session.add(Category(category_id=1, category_name="Network"))
    db_session.add(Category(category_id=2, category_name="Hardware"))
    db_session.add(Category(category_id=3, category_name="Software"))
    db_session.commit()

    # Register and login a standard user
    client.post("/users", json={
        "first_name": "Badr",
        "last_name": "Ejjably",
        "email": "badr@ocp.ma",
        "password": "securepassword123",
        "department": "Production"
    })
    login_res = client.post("/login", data={"username": "badr@ocp.ma", "password": "securepassword123"})
    token = login_res.json()["access_token"]
    
    # 1. Create a calm ticket (expected P3 - Medium based on Just Me + Cannot Work input)
    calm_res = client.post("/tickets", json={
        "title": "Need a reset",
        "description": "Please help reset my account password when you have a moment.",
        "impact": "Just Me",
        "urgency": "Cannot Work"
    }, headers={"Authorization": f"Bearer {token}"})
    
    assert calm_res.status_code == 200
    calm_data = calm_res.json()
    assert calm_data["priority"] == "P3 - Medium"
    assert calm_data["ai_escalated"] is False
    assert calm_data["category_id"] == 3  # "Software" category matched

    # 2. Create a panicked/angry ticket (should override P3 -> P2 - High)
    panicked_res = client.post("/tickets", json={
        "title": "EMERGENCY WITH MAIN ROUTER",
        "description": "THE NETWORK ROUTER IN THE WAREHOUSE IS TOTALLY DEAD!!! NO ONE CAN DO ANY WORK, THIS IS A COMPLETE DISASTER AND UTTER FAILURE!!! FIXED ASAP!!!",
        "impact": "Just Me",
        "urgency": "Cannot Work"
    }, headers={"Authorization": f"Bearer {token}"})

    assert panicked_res.status_code == 200
    panicked_data = panicked_res.json()
    assert panicked_data["priority"] == "P2 - High"  # Upgraded from base P3 to P2
    assert panicked_data["ai_escalated"] is True
    assert panicked_data["category_id"] == 1  # "Network" category matched

