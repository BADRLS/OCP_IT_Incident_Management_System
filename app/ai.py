import spacy
from nltk.sentiment.vader import SentimentIntensityAnalyzer

# Initialize VADER Sentiment analyzer
try:
    sia = SentimentIntensityAnalyzer()
except Exception:
    import nltk
    nltk.download('vader_lexicon', quiet=True)
    sia = SentimentIntensityAnalyzer()

# Initialize spaCy
try:
    nlp = spacy.load("en_core_web_sm")
except Exception:
    import subprocess
    subprocess.run(["python", "-m", "spacy", "download", "en_core_web_sm"])
    nlp = spacy.load("en_core_web_sm")

def analyze_ticket_urgency(description: str) -> float:
    """
    Runs VADER sentiment analysis on the ticket description.
    Returns the compound score representing how negative/angry/stressed the text is
    (ranges from -1.0 for extremely negative/panicked to +1.0 for highly positive/calm).
    """
    if not description:
        return 0.0
    return sia.polarity_scores(description)["compound"]

def classify_ticket_category(description: str) -> str:
    """
    Uses spaCy for lemmatization and checks against predefined keyword dictionaries
    to guess the category of the incident. Returns 'Network', 'Hardware', or 'Software'.
    """
    if not description:
        return "Software"
        
    doc = nlp(description.lower())
    network_keywords = {"network", "router", "wifi", "internet", "vpn", "connection", "offline", "dns", "ip", "switch", "bandwidth", "ethernet"}
    hardware_keywords = {"hardware", "printer", "mouse", "keyboard", "monitor", "screen", "computer", "laptop", "desktop", "server", "drive", "device", "usb", "scanner", "cartridge", "power", "plug"}
    software_keywords = {"software", "password", "login", "app", "application", "bug", "error", "excel", "outlook", "access", "account", "browser", "crash", "email", "portal", "system", "payroll"}

    matched_cats = {"Network": 0, "Hardware": 0, "Software": 0}
    for token in doc:
        lemma = token.lemma_
        if lemma in network_keywords:
            matched_cats["Network"] += 1
        if lemma in hardware_keywords:
            matched_cats["Hardware"] += 1
        if lemma in software_keywords:
            matched_cats["Software"] += 1
            
    max_cat = max(matched_cats, key=matched_cats.get)
    if matched_cats[max_cat] > 0:
        return max_cat
    return "Software"
