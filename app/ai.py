import os
import re
import spacy
from groq import Groq
from transformers import AutoTokenizer, AutoModelForSequenceClassification
from scipy.special import softmax

# [EN] Load Hugging Face model and tokenizer
# [FR] Charger le modèle et le tokenizer Hugging Face
MODEL = "cardiffnlp/twitter-roberta-base-sentiment-latest"
tokenizer = AutoTokenizer.from_pretrained(MODEL)
model = AutoModelForSequenceClassification.from_pretrained(MODEL)

# [EN] Load spaCy English model safely
# [FR] Charger le modèle anglais spaCy en toute sécurité
try:
    import en_core_web_sm
    nlp = en_core_web_sm.load()
except Exception:
    import subprocess
    subprocess.run(["python", "-m", "spacy", "download", "en_core_web_sm"])
    import en_core_web_sm
    nlp = en_core_web_sm.load()

def analyze_ticket_urgency(description: str) -> float:
    """
    # [EN] Analyzes the sentiment of the ticket description using Hugging Face RoBERTa.
    # [FR] Analyse le sentiment de la description du ticket à l'aide de Hugging Face RoBERTa.
    # [EN] Returns a continuous sentiment score: p_positive - p_negative (between -1.0 and 1.0).
    # [FR] Retourne un score de sentiment continu : p_positif - p_négatif (entre -1,0 et 1,0).
    """
    if not description:
        return 0.0
    encoded_text = tokenizer(description, return_tensors='pt')
    output = model(**encoded_text)
    scores = output.logits[0].detach().numpy()
    probs = softmax(scores)
    # [EN] cardiffnlp/twitter-roberta-base-sentiment-latest labels mapping:
    # [FR] mappage des étiquettes de cardiffnlp/twitter-roberta-base-sentiment-latest :
    # [EN] 0 -> negative, 1 -> neutral, 2 -> positive
    # [FR] 0 -> négatif, 1 -> neutre, 2 -> positif
    p_neg = probs[0]
    p_pos = probs[2]
    return float(p_pos - p_neg)

# [EN] Keywords that signal genuine urgency beyond routine "something is broken" negativity.
# [FR] Mots-clés signalant une urgence réelle au-delà de la négativité habituelle "quelque chose est cassé".
# [EN] Single words are matched via spaCy lemmatization; phrases are matched as substrings.
# [FR] Les mots simples sont associés via la lemmatisation spaCy ; les expressions via sous-chaînes.
_URGENCY_SINGLE_WORDS = {
    "urgent", "urgently", "asap", "immediately", "emergency", "critical",
    "deadline", "meeting", "presentation", "client", "customer",
    "everyone", "entire", "outage", "block", "production", "escalate",
}
_URGENCY_PHRASES = [
    "right away", "right now", "as soon as possible",
    "data loss", "losing data", "lost data",
    "nothing works", "completely broken", "cannot work at all", "can't work at all",
    "whole team", "all users", "totally down", "system down", "service down",
    "no access", "completely blocked",
]

def has_urgency_signals(title: str, description: str) -> bool:
    """
    # [EN] Returns True when the ticket contains explicit urgency signals that go beyond
    # [FR] Retourne Vrai lorsque le ticket contient des signaux d'urgence explicites qui dépassent
    # [EN] the routine negativity inherent in all support tickets. Checks both title and
    # [FR] la négativité habituelle inhérente à tous les tickets d'assistance. Vérifie le titre et
    # [EN] description so that a capitalised subject line like 'URGENT: ...' is caught.
    # [FR] la description afin de détecter les sujets en majuscules comme 'URGENT: ...'.
    """
    combined = (title + " " + description).lower()
    doc = nlp(combined)
    lemmas = {token.lemma_ for token in doc}
    if lemmas & _URGENCY_SINGLE_WORDS:
        return True
    for phrase in _URGENCY_PHRASES:
        if phrase in combined:
            return True
    return False

def generate_self_help_suggestions(title: str, description: str, category: str) -> list:
    """
    # [EN] Calls Groq (Llama 3.3 70B) to generate 3-5 actionable self-help steps the
    # [FR] Appelle Groq (Llama 3.3 70B) pour générer 3 à 5 étapes d'auto-assistance pratiques que
    # [EN] requester can try while waiting for IT support. Returns [] silently on any failure.
    # [FR] l'utilisateur peut essayer en attendant le support IT. Retourne [] silencieusement en cas d'échec.
    """
    api_key = os.getenv("GROQ_API_KEY")
    if not api_key:
        return []
    try:
        client = Groq(api_key=api_key)
        response = client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            max_tokens=512,
            messages=[
                {
                    "role": "user",
                    "content": (
                        "You are an IT support assistant at OCP, a large industrial company. "
                        "A user submitted an IT support ticket. Generate 3 to 5 concise,easy to understand and follow even for non IT people, "
                        "actionable self-help steps they can try while waiting for IT support.\n\n"
                        f"Category: {category}\n"
                        f"Issue title: {title}\n"
                        f"Description: {description}\n\n"
                        "Respond with ONLY a numbered list of steps. "
                        "Each step must be one clear, specific sentence. "
                        "No preamble, no closing remarks."
                    ),
                }
            ],
        )
        raw = response.choices[0].message.content.strip()
        steps = []
        for line in raw.splitlines():
            line = line.strip()
            if not line:
                continue
            cleaned = re.sub(r'^[\d]+[\.\)]\s*', '', line).lstrip('- ').strip()
            if cleaned:
                steps.append(cleaned)
        return steps
    except Exception as e:
        print(f"AI suggestion generation failed: {e}")
        return []


def classify_ticket_category(description: str) -> str:
    """
    # [EN] Uses spaCy for lemmatization and checks against predefined keyword dictionaries
    # [FR] Utilise spaCy pour la lemmatisation et vérifie par rapport aux dictionnaires de mots-clés
    # [EN] to guess the category of the incident. Returns 'Network', 'Hardware', or 'Software'.
    # [FR] pour deviner la catégorie de l'incident. Retourne 'Réseau', 'Matériel' ou 'Logiciel'.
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
