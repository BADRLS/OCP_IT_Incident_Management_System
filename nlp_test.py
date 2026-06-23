import spacy
import nltk
from nltk.sentiment.vader import SentimentIntensityAnalyzer

# Download lexicon if not already present (handled in install step, but safe check)
try:
    sia = SentimentIntensityAnalyzer()
except Exception:
    nltk.download('vader_lexicon')
    sia = SentimentIntensityAnalyzer()

# Load spaCy English model
try:
    nlp = spacy.load("en_core_web_sm")
except Exception:
    import subprocess
    subprocess.run(["python", "-m", "spacy", "download", "en_core_web_sm"])
    nlp = spacy.load("en_core_web_sm")

# Define fake IT tickets ranging from completely calm to highly panicked
test_tickets = [
    {
        "text": "Need a new mouse when you have time, the scroll wheel is getting a bit sticky.",
        "expected_cat": "Hardware"
    },
    {
        "text": "Could you please help reset my password for the company portal? I've forgotten it.",
        "expected_cat": "Software"
    },
    {
        "text": "The wifi connection in conference room B is dropping packages occasionally.",
        "expected_cat": "Network"
    },
    {
        "text": "The team needs another printer cartridge for the LaserJet on the second floor.",
        "expected_cat": "Hardware"
    },
    {
        "text": "My Excel program crashes when I try to run a pivot table, but normal use is fine.",
        "expected_cat": "Software"
    },
    {
        "text": "The department router seems to reboot on its own every few hours. It's becoming annoying.",
        "expected_cat": "Network"
    },
    {
        "text": "My monitor is flickering and giving me a headache. I can't work like this much longer!",
        "expected_cat": "Hardware"
    },
    {
        "text": "I cannot access the shared network drive to get the presentation files for the client meeting.",
        "expected_cat": "Network"
    },
    {
        "text": "THE MAIN SERVER IS ON FIRE WE ARE LOSING MILLIONS!!!",
        "expected_cat": "Hardware"
    },
    {
        "text": "THIS PASSWORD RESET IS NOT WORKING AND I HAVE BEEN TRYING FOR TWO HOURS! I AM EXTREMELY FRUSTRATED AND WILL COMPLAIN TO MANAGEMENT!!!",
        "expected_cat": "Software"
    },
    {
        "text": "Internet is completely down in the entire east wing, we cannot work at all, please fix this ASAP!",
        "expected_cat": "Network"
    },
    {
        "text": "HELP! The payroll application crashed right before submission, we are going to miss the deadline! Urgent!",
        "expected_cat": "Software"
    }
]

def classify_category(text: str) -> str:
    doc = nlp(text.lower())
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

def run_tests():
    print("=" * 80)
    print("NLP SANDBOX TRIAGE TESTING")
    print("=" * 80)
    print(f"{'No.':<4} | {'VADER Score':<12} | {'Guessed Cat':<12} | {'Expected Cat':<12} | {'Ticket Snippet'}")
    print("-" * 80)
    for idx, ticket in enumerate(test_tickets, 1):
        text = ticket["text"]
        vader_score = sia.polarity_scores(text)["compound"]
        guessed_cat = classify_category(text)
        snippet = text[:50] + ("..." if len(text) > 50 else "")
        print(f"{idx:<4} | {vader_score:<12.4f} | {guessed_cat:<12} | {ticket['expected_cat']:<12} | {snippet}")
    print("=" * 80)

if __name__ == "__main__":
    run_tests()
