from app.main import calculate_priority
from app.schemas import ImpactEnum, UrgencyEnum

def test_priority_p1_critical():
    # Whole Company + Cannot Work -> P1 - Critical
    priority = calculate_priority(ImpactEnum.company, UrgencyEnum.cannot_work)
    assert priority == "P1 - Critical"

def test_priority_p2_high():
    # My Department + Cannot Work -> P2 - High
    p_dept_cannot = calculate_priority(ImpactEnum.department, UrgencyEnum.cannot_work)
    assert p_dept_cannot == "P2 - High"
    
    # Whole Company + Can Work but Impaired -> P2 - High
    p_comp_impaired = calculate_priority(ImpactEnum.company, UrgencyEnum.impaired)
    assert p_comp_impaired == "P2 - High"

def test_priority_p3_medium():
    # Just Me + Cannot Work -> P3 - Medium
    p_me_cannot = calculate_priority(ImpactEnum.just_me, UrgencyEnum.cannot_work)
    assert p_me_cannot == "P3 - Medium"
    
    # My Department + Can Work but Impaired -> P3 - Medium
    p_dept_impaired = calculate_priority(ImpactEnum.department, UrgencyEnum.impaired)
    assert p_dept_impaired == "P3 - Medium"

def test_priority_p4_low():
    # Just Me + Can Work but Impaired -> P4 - Low
    priority = calculate_priority(ImpactEnum.just_me, UrgencyEnum.impaired)
    assert priority == "P4 - Low"

def test_nlp_urgency():
    from app.ai import analyze_ticket_urgency
    # Calm text
    assert analyze_ticket_urgency("Need a new mouse when you have time.") >= 0.0
    # Angry/Panicked text
    assert analyze_ticket_urgency("THE MAIN SERVER IS ON FIRE WE ARE LOSING MILLIONS!!!") <= -0.4

def test_nlp_categorization():
    from app.ai import classify_ticket_category
    assert classify_ticket_category("Need a new mouse when you have time.") == "Hardware"
    assert classify_ticket_category("Could you reset my password?") == "Software"
    assert classify_ticket_category("The wifi is down.") == "Network"

